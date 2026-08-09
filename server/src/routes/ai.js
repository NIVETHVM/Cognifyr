import { Router } from 'express'
import { query } from '../db.js'
import { requireAuth, requireRole } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth)

async function logActivity(actorId, ticketId, action, details = {}) {
  await query('insert into activity_logs (actor_id, ticket_id, action, details) values ($1,$2,$3,$4)', [actorId, ticketId, action, details])
}

// ---------- RUN AI ANALYSIS (staff only) ----------
router.post('/tickets/:id/analyze', requireRole('agent', 'admin'), async (req, res) => {
  const ticketId = req.params.id
  try {
    const ticketRes = await query(
      `select t.*, u.customer_type from tickets t join users u on u.id = t.customer_id where t.id = $1`,
      [ticketId]
    )
    const ticket = ticketRes.rows[0]
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' })

    const rulesRes = await query('select * from admin_ai_rules where is_active = true')
    const rulesText = rulesRes.rows
      .map((r) => `- [${r.rule_type}] If: "${r.condition}" -> priority should be ${r.resulting_priority} (weight ${r.weight})`)
      .join('\n') || 'No active admin rules defined.'

    const systemPrompt = `You are an AI support-ticket triage assistant for a company's helpdesk.
You must classify tickets using BOTH the ticket content AND the company's admin-defined
prioritization rules below. Admin rules take precedence over your own judgment of severity —
if a rule matches, follow it and cite the rule in your reasoning.

ADMIN-DEFINED PRIORITIZATION RULES:
${rulesText}

Respond with ONLY valid JSON (no markdown fences, no preamble) matching exactly this shape:
{
  "priority": "Low" | "Medium" | "High" | "Critical",
  "category": "Billing" | "Technical" | "Account" | "Refund" | "Feature Request" | "Security" | "Other",
  "confidence": number between 0 and 1,
  "summary": "1-2 sentence summary of the issue",
  "suggested_reply": "a draft reply an agent could send to the customer",
  "next_action": "a short concrete next step for the agent",
  "reasoning": "explain why this priority/category was chosen, explicitly referencing any admin rule that applied, or ticket content if no rule applied"
}`

    const userPrompt = `TICKET
Title: ${ticket.title}
Description: ${ticket.description}
Customer type: ${ticket.customer_type ?? 'unknown'}
Product/module affected: ${ticket.product_module ?? 'not specified'}`

    // 'gemini-flash-latest' always points at Google's current stable Flash model,
    // so this keeps working as they release new versions without code changes.
    const GEMINI_MODEL = 'gemini-flash-latest'
    const aiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': process.env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
          },
        }),
      }
    )

    if (!aiResponse.ok) {
      const errText = await aiResponse.text()
      return res.status(502).json({ error: `AI API error: ${errText}` })
    }

    const aiData = await aiResponse.json()
    const rawText = aiData.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}'
    const cleaned = rawText.replace(/```json|```/g, '').trim()
    const parsed = JSON.parse(cleaned)

    const insertRes = await query(
      `insert into ai_recommendations
       (ticket_id, suggested_priority, suggested_category, summary, suggested_reply, next_action, reasoning, confidence, status)
       values ($1,$2,$3,$4,$5,$6,$7,$8,'pending') returning *`,
      [ticketId, parsed.priority, parsed.category, parsed.summary, parsed.suggested_reply, parsed.next_action, parsed.reasoning, parsed.confidence]
    )

    await logActivity(req.user.id, ticketId, 'ai_recommendation_created', { recommendation_id: insertRes.rows[0].id })
    res.status(201).json({ recommendation: insertRes.rows[0] })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ---------- LIST RECOMMENDATIONS FOR A TICKET (staff only) ----------
router.get('/tickets/:id/recommendations', requireRole('agent', 'admin'), async (req, res) => {
  const result = await query(
    'select * from ai_recommendations where ticket_id = $1 order by created_at desc',
    [req.params.id]
  )
  res.json({ recommendations: result.rows })
})

// ---------- ACCEPT ----------
router.post('/recommendations/:id/accept', requireRole('agent', 'admin'), async (req, res) => {
  const recRes = await query('select * from ai_recommendations where id = $1', [req.params.id])
  const rec = recRes.rows[0]
  if (!rec) return res.status(404).json({ error: 'Recommendation not found' })

  await query('update ai_recommendations set status = $1, reviewed_by = $2 where id = $3', ['accepted', req.user.id, rec.id])
  await query('update tickets set priority = $1, category = $2, updated_at = now() where id = $3', [rec.suggested_priority, rec.suggested_category, rec.ticket_id])
  await logActivity(req.user.id, rec.ticket_id, 'ai_recommendation_accepted', { rec_id: rec.id })
  res.json({ ok: true })
})

// ---------- REJECT ----------
router.post('/recommendations/:id/reject', requireRole('agent', 'admin'), async (req, res) => {
  const recRes = await query('select * from ai_recommendations where id = $1', [req.params.id])
  const rec = recRes.rows[0]
  if (!rec) return res.status(404).json({ error: 'Recommendation not found' })

  await query('update ai_recommendations set status = $1, reviewed_by = $2 where id = $3', ['rejected', req.user.id, rec.id])
  await logActivity(req.user.id, rec.ticket_id, 'ai_recommendation_rejected', { rec_id: rec.id })
  res.json({ ok: true })
})

// ---------- OVERRIDE ----------
router.post('/recommendations/:id/override', requireRole('agent', 'admin'), async (req, res) => {
  const { priority, category } = req.body
  if (!priority || !category) return res.status(400).json({ error: 'priority and category are required' })

  const recRes = await query('select * from ai_recommendations where id = $1', [req.params.id])
  const rec = recRes.rows[0]
  if (!rec) return res.status(404).json({ error: 'Recommendation not found' })

  await query('update ai_recommendations set status = $1, reviewed_by = $2 where id = $3', ['overridden', req.user.id, rec.id])
  await query('update tickets set priority = $1, category = $2, updated_at = now() where id = $3', [priority, category, rec.ticket_id])
  await logActivity(req.user.id, rec.ticket_id, 'ai_recommendation_overridden', { rec_id: rec.id, applied_priority: priority, applied_category: category })
  res.json({ ok: true })
})

export default router
