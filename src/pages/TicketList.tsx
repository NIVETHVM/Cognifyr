import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, Ticket, TicketStatus, Priority, Category } from '../lib/api'
import { useAuth } from '../context/AuthContext'

const PAGE_SIZE = 10

export default function TicketList() {
  const { profile } = useAuth()
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<TicketStatus | ''>('')
  const [priority, setPriority] = useState<Priority | ''>('')
  const [category, setCategory] = useState<Category | ''>('')
  const [sort, setSort] = useState<'created_at' | 'priority'>('created_at')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      setLoading(true)
      const params: Record<string, string | number> = { page, pageSize: PAGE_SIZE, sort }
      if (search) params.search = search
      if (status) params.status = status
      if (priority) params.priority = priority
      if (category) params.category = category
      const data = await api.listTickets(params)
      setTickets(data.tickets ?? [])
      setCount(data.count ?? 0)
      setLoading(false)
    }
    load()
  }, [search, status, priority, category, sort, page])

  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE))

  return (
    <div>
      <div className="flex-between" style={{ marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>Tickets</h2>
        {profile?.role === 'customer' && <Link className="btn" to="/tickets/new">New ticket</Link>}
      </div>

      <div className="filters">
        <input placeholder="Search title…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0) }} />
        <select value={status} onChange={(e) => { setStatus(e.target.value as any); setPage(0) }}>
          <option value="">All statuses</option>
          {['Open', 'In Progress', 'Waiting for Customer', 'Resolved', 'Closed'].map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={priority} onChange={(e) => { setPriority(e.target.value as any); setPage(0) }}>
          <option value="">All priorities</option>
          {['Low', 'Medium', 'High', 'Critical'].map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={category} onChange={(e) => { setCategory(e.target.value as any); setPage(0) }}>
          <option value="">All categories</option>
          {['Billing', 'Technical', 'Account', 'Refund', 'Feature Request', 'Security', 'Other'].map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as any)}>
          <option value="created_at">Newest first</option>
          <option value="priority">By priority</option>
        </select>
      </div>

      <div className="card">
        {loading ? (
          <div className="empty-state">Loading…</div>
        ) : tickets.length === 0 ? (
          <div className="empty-state">No tickets match these filters.</div>
        ) : (
          <>
            <table>
              <thead><tr><th>Title</th><th>Status</th><th>Priority</th><th>Category</th><th>Created</th></tr></thead>
              <tbody>
                {tickets.map((t) => (
                  <tr key={t.id}>
                    <td><Link to={`/tickets/${t.id}`}>{t.title}</Link></td>
                    <td>{t.status}</td>
                    <td><span className={`badge ${t.priority}`}>{t.priority}</span></td>
                    <td>{t.category}</td>
                    <td>{new Date(t.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex-between" style={{ marginTop: 16 }}>
              <span style={{ fontSize: 13, color: 'var(--text-dim)' }}>Page {page + 1} of {totalPages}</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</button>
                <button className="btn secondary" disabled={page + 1 >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
