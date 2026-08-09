import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, Ticket, TicketMessage, AIRecommendation, TicketStatus, Priority, Category, Profile } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { transitionTicket, assignTicket, runAIAnalysis, acceptRecommendation, overrideRecommendation, rejectRecommendation } from '../lib/tickets'

const STATUSES: TicketStatus[] = ['Open', 'In Progress', 'Waiting for Customer', 'Resolved', 'Closed']
const PRIORITIES: Priority[] = ['Low', 'Medium', 'High', 'Critical']
const CATEGORIES: Category[] = ['Billing', 'Technical', 'Account', 'Refund', 'Feature Request', 'Security', 'Other']

export default function TicketDetail() {
  const { id } = useParams()
  const { profile } = useAuth()
  const isStaff = profile?.role === 'agent' || profile?.role === 'admin'

  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [messages, setMessages] = useState<TicketMessage[]>([])
  const [recs, setRecs] = useState<AIRecommendation[]>([])
  const [agents, setAgents] = useState<Profile[]>([])
  const [reply, setReply] = useState('')
  const [isInternal, setIsInternal] = useState(false)
  const [aiLoading, setAiLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function loadAll() {
    if (!id) return
    const t = await api.getTicket(id)
    setTicket(t.ticket)
    const m = await api.listMessages(id)
    setMessages(m.messages ?? [])
    if (isStaff) {
      const r = await api.listRecommendations(id)
      setRecs(r.recommendations ?? [])
      const a = await api.listAgents()
      setAgents(a.agents ?? [])
    }
  }

  useEffect(() => { loadAll() }, [id, isStaff])

  if (!ticket || !profile) return <div className="empty-state">Loading ticket…</div>

  const latestRec = recs[0]

  async function sendMessage(e: React.FormEvent) {
    e.preventDefault()
    if (!reply.trim() || !ticket) return
    await api.sendMessage(ticket.id, reply, isInternal)
    setReply('')
    setIsInternal(false)
    loadAll()
  }

  async function changeStatus(newStatus: TicketStatus) {
    if (!ticket) return
    try {
      await transitionTicket(ticket, newStatus)
      loadAll()
    } catch (e) { setError((e as Error).message) }
  }

  async function handleAssign(agentId: string) {
    if (!ticket) return
    try {
      await assignTicket(ticket.id, agentId)
      loadAll()
    } catch (e) { setError((e as Error).message) }
  }

  async function handleRunAI() {
    if (!ticket) return
    setAiLoading(true)
    setError(null)
    try {
      await runAIAnalysis(ticket.id)
      await loadAll()
    } catch (e) { setError((e as Error).message) }
    setAiLoading(false)
  }

  async function handleAccept() {
    if (!latestRec) return
    await acceptRecommendation(latestRec.id)
    loadAll()
  }

  async function handleReject() {
    if (!latestRec) return
    await rejectRecommendation(latestRec.id)
    loadAll()
  }

  async function handleOverride(priority: Priority, category: Category) {
    if (!latestRec) return
    await overrideRecommendation(latestRec.id, priority, category)
    loadAll()
  }

  return (
    <div>
      <div className="flex-between" style={{ alignItems: 'flex-start' }}>
        <div>
          <h2 style={{ marginBottom: 4 }}>{ticket.title}</h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <span className={`badge ${ticket.priority}`}>{ticket.priority}</span>
            <span style={{ color: 'var(--text-dim)', fontSize: 13 }}>{ticket.category} · {ticket.status}</span>
          </div>
        </div>
        {isStaff && (
          <button className="btn" onClick={handleRunAI} disabled={aiLoading}>
            {aiLoading ? 'Analyzing…' : 'Run AI analysis'}
          </button>
        )}
      </div>

      {error && <div className="error-text">{error}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: isStaff ? '2fr 1fr' : '1fr', gap: 20, marginTop: 20 }}>
        <div>
          <div className="card">
            <p style={{ color: 'var(--text-dim)' }}>{ticket.description}</p>
          </div>

          <div className="msg-thread">
            {messages.map((m) => (
              <div key={m.id} className={`msg-bubble ${m.is_internal_note ? 'internal' : ''}`}>
                <div className="msg-meta">{m.is_internal_note ? 'Internal note' : 'Message'} · {new Date(m.created_at).toLocaleString()}</div>
                {m.message}
              </div>
            ))}
            {messages.length === 0 && <div className="empty-state">No messages yet.</div>}
          </div>

          <form className="card" onSubmit={sendMessage}>
            <label>{isStaff ? 'Reply or add an internal note' : 'Reply to support'}</label>
            <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={3} placeholder="Type your message…" />
            {isStaff && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                <input type="checkbox" style={{ width: 'auto' }} checked={isInternal} onChange={(e) => setIsInternal(e.target.checked)} />
                Internal note (not visible to customer)
              </label>
            )}
            <button className="btn" style={{ marginTop: 12 }}>Send</button>
          </form>
        </div>

        {isStaff && (
          <div>
            <div className="card" style={{ marginBottom: 16 }}>
              <h3 style={{ marginTop: 0 }}>Manage</h3>
              <label>Status</label>
              <select value={ticket.status} onChange={(e) => changeStatus(e.target.value as TicketStatus)}>
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
              <label>Assign agent</label>
              <select value={ticket.assigned_agent_id ?? ''} onChange={(e) => handleAssign(e.target.value)}>
                <option value="">Unassigned</option>
                {agents.map((a) => <option key={a.id} value={a.id}>{a.full_name}</option>)}
              </select>
            </div>

            <div className="ai-panel">
              <h3>AI recommendation</h3>
              {!latestRec ? (
                <p style={{ fontSize: 13, color: 'var(--text-dim)' }}>No AI analysis yet. Click "Run AI analysis" above.</p>
              ) : (
                <>
                  <p style={{ fontSize: 13 }}><strong>Priority:</strong> {latestRec.suggested_priority} &nbsp; <strong>Category:</strong> {latestRec.suggested_category}</p>
                  <p style={{ fontSize: 13 }}><strong>Summary:</strong> {latestRec.summary}</p>
                  <p style={{ fontSize: 13 }}><strong>Suggested reply:</strong> {latestRec.suggested_reply}</p>
                  <p style={{ fontSize: 13 }}><strong>Next action:</strong> {latestRec.next_action}</p>
                  <p style={{ fontSize: 13, color: 'var(--text-dim)' }}><strong>Reasoning:</strong> {latestRec.reasoning}</p>
                  <p style={{ fontSize: 12, color: 'var(--text-dim)' }}>Confidence: {Math.round((latestRec.confidence ?? 0) * 100)}% · Status: {latestRec.status}</p>

                  {latestRec.status === 'pending' && (
                    <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                      <button className="btn" onClick={handleAccept}>Accept</button>
                      <button className="btn ghost" onClick={handleReject}>Reject</button>
                      <OverrideControl onOverride={handleOverride} />
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function OverrideControl({ onOverride }: { onOverride: (p: Priority, c: Category) => void }) {
  const [open, setOpen] = useState(false)
  const [priority, setPriority] = useState<Priority>('Medium')
  const [category, setCategory] = useState<Category>('Other')
  if (!open) return <button className="btn secondary" onClick={() => setOpen(true)}>Override</button>
  return (
    <div className="card" style={{ width: '100%', marginTop: 8 }}>
      <label>Priority</label>
      <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
        {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
      </select>
      <label>Category</label>
      <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
        {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
      </select>
      <button className="btn" style={{ marginTop: 12 }} onClick={() => onOverride(priority, category)}>Apply override</button>
    </div>
  )
}
