import { Router } from 'express'
import { query } from '../db.js'
import { requireAuth, requireRole } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth)

const VALID_TRANSITIONS = {
  'Open': ['In Progress', 'Waiting for Customer', 'Closed'],
  'In Progress': ['Waiting for Customer', 'Resolved', 'Closed'],
  'Waiting for Customer': ['In Progress', 'Resolved', 'Closed'],
  'Resolved': ['Closed', 'Open'],
  'Closed': ['Open'],
}

async function logActivity(actorId, ticketId, action, details = {}) {
  await query(
    'insert into activity_logs (actor_id, ticket_id, action, details) values ($1,$2,$3,$4)',
    [actorId, ticketId, action, details]
  )
}

async function getTicketOr404(id, res) {
  const result = await query('select * from tickets where id = $1', [id])
  if (!result.rows[0]) { res.status(404).json({ error: 'Ticket not found' }); return null }
  return result.rows[0]
}

function assertOwnershipOrStaff(ticket, user, res) {
  const isStaff = user.role === 'agent' || user.role === 'admin'
  if (!isStaff && ticket.customer_id !== user.id) {
    res.status(403).json({ error: 'You do not have access to this ticket' })
    return false
  }
  return true
}

// ---------- LIST (filter, search, sort, pagination) ----------
router.get('/', async (req, res) => {
  const { status, priority, category, search, sort = 'created_at', page = 0, pageSize = 10 } = req.query
  const isStaff = req.user.role === 'agent' || req.user.role === 'admin'

  const conditions = []
  const params = []
  let i = 1

  if (!isStaff) { conditions.push(`customer_id = $${i++}`); params.push(req.user.id) }
  if (status) { conditions.push(`status = $${i++}`); params.push(status) }
  if (priority) { conditions.push(`priority = $${i++}`); params.push(priority) }
  if (category) { conditions.push(`category = $${i++}`); params.push(category) }
  if (search) { conditions.push(`title ilike $${i++}`); params.push(`%${search}%`) }

  const where = conditions.length ? `where ${conditions.join(' and ')}` : ''
  const sortCol = sort === 'priority' ? 'priority' : 'created_at'
  const limit = Math.min(Number(pageSize) || 10, 50)
  const offset = Number(page) * limit

  try {
    const countRes = await query(`select count(*) from tickets ${where}`, params)
    const dataRes = await query(
      `select * from tickets ${where} order by ${sortCol} desc limit $${i++} offset $${i++}`,
      [...params, limit, offset]
    )
    res.json({ tickets: dataRes.rows, count: Number(countRes.rows[0].count) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ---------- METRICS (dashboard) ----------
router.get('/metrics', async (req, res) => {
  const isStaff = req.user.role === 'agent' || req.user.role === 'admin'
  const scope = isStaff ? '' : 'where customer_id = $1'
  const params = isStaff ? [] : [req.user.id]
  try {
    const totals = await query(
      `select status, priority, category, count(*) from tickets ${scope} group by status, priority, category`,
      params
    )
    res.json({ rows: totals.rows })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ---------- CREATE ----------
router.post('/', async (req, res) => {
  const { title, description, product_module } = req.body
  if (!title || !description) return res.status(400).json({ error: 'title and description are required' })
  try {
    const result = await query(
      `insert into tickets (customer_id, title, description, product_module)
       values ($1,$2,$3,$4) returning *`,
      [req.user.id, title, description, product_module || null]
    )
    await logActivity(req.user.id, result.rows[0].id, 'ticket_created', {})
    res.status(201).json({ ticket: result.rows[0] })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ---------- GET ONE ----------
router.get('/:id', async (req, res) => {
  const ticket = await getTicketOr404(req.params.id, res)
  if (!ticket) return
  if (!assertOwnershipOrStaff(ticket, req.user, res)) return
  res.json({ ticket })
})

// ---------- UPDATE (status/assign/priority/category — staff only for most fields) ----------
router.patch('/:id', async (req, res) => {
  const ticket = await getTicketOr404(req.params.id, res)
  if (!ticket) return
  if (!assertOwnershipOrStaff(ticket, req.user, res)) return

  const isStaff = req.user.role === 'agent' || req.user.role === 'admin'
  const { status, priority, category, assigned_agent_id } = req.body

  if (status) {
    if (!VALID_TRANSITIONS[ticket.status]?.includes(status)) {
      return res.status(400).json({ error: `Cannot move ticket from ${ticket.status} to ${status}` })
    }
  }
  if ((priority || category || assigned_agent_id !== undefined) && !isStaff) {
    return res.status(403).json({ error: 'Only staff can change priority, category, or assignment' })
  }

  const fields = []
  const params = []
  let i = 1
  if (status) { fields.push(`status = $${i++}`); params.push(status) }
  if (priority) { fields.push(`priority = $${i++}`); params.push(priority) }
  if (category) { fields.push(`category = $${i++}`); params.push(category) }
  if (assigned_agent_id !== undefined) { fields.push(`assigned_agent_id = $${i++}`); params.push(assigned_agent_id || null) }
  fields.push(`updated_at = now()`)

  if (fields.length === 1) return res.status(400).json({ error: 'No valid fields to update' })

  params.push(req.params.id)
  const result = await query(`update tickets set ${fields.join(', ')} where id = $${i} returning *`, params)

  if (status) await logActivity(req.user.id, ticket.id, 'status_changed', { from: ticket.status, to: status })
  if (assigned_agent_id !== undefined) {
    await query(
      'insert into ticket_assignments (ticket_id, agent_id, assigned_by) values ($1,$2,$3)',
      [ticket.id, assigned_agent_id, req.user.id]
    )
    await logActivity(req.user.id, ticket.id, 'assigned', { agent_id: assigned_agent_id })
  }

  res.json({ ticket: result.rows[0] })
})

// ---------- MESSAGES ----------
router.get('/:id/messages', async (req, res) => {
  const ticket = await getTicketOr404(req.params.id, res)
  if (!ticket) return
  if (!assertOwnershipOrStaff(ticket, req.user, res)) return

  const isStaff = req.user.role === 'agent' || req.user.role === 'admin'
  const sql = isStaff
    ? 'select * from ticket_messages where ticket_id = $1 order by created_at'
    : 'select * from ticket_messages where ticket_id = $1 and is_internal_note = false order by created_at'
  const result = await query(sql, [req.params.id])
  res.json({ messages: result.rows })
})

router.post('/:id/messages', async (req, res) => {
  const ticket = await getTicketOr404(req.params.id, res)
  if (!ticket) return
  if (!assertOwnershipOrStaff(ticket, req.user, res)) return

  const { message, is_internal_note } = req.body
  if (!message?.trim()) return res.status(400).json({ error: 'message is required' })

  const isStaff = req.user.role === 'agent' || req.user.role === 'admin'
  const internal = isStaff && !!is_internal_note

  const result = await query(
    `insert into ticket_messages (ticket_id, sender_id, message, is_internal_note)
     values ($1,$2,$3,$4) returning *`,
    [req.params.id, req.user.id, message, internal]
  )
  res.status(201).json({ message: result.rows[0] })
})

// ---------- ACTIVITY LOG for a ticket ----------
router.get('/:id/activity', async (req, res) => {
  const ticket = await getTicketOr404(req.params.id, res)
  if (!ticket) return
  if (!assertOwnershipOrStaff(ticket, req.user, res)) return
  const result = await query('select * from activity_logs where ticket_id = $1 order by created_at desc', [req.params.id])
  res.json({ logs: result.rows })
})

export default router
