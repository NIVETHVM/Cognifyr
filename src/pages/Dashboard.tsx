import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, Ticket } from '../lib/api'
import { useAuth } from '../context/AuthContext'

export default function Dashboard() {
  const { profile } = useAuth()
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const data = await api.listTickets({ pageSize: 50 })
      setTickets(data.tickets ?? [])
      setLoading(false)
    }
    load()
  }, [])

  if (loading) return <div className="empty-state">Loading dashboard…</div>

  const total = tickets.length
  const open = tickets.filter((t) => t.status === 'Open').length
  const inProgress = tickets.filter((t) => t.status === 'In Progress').length
  const resolved = tickets.filter((t) => t.status === 'Resolved').length
  const critical = tickets.filter((t) => t.priority === 'Critical').length

  const byCategory = groupCount(tickets, (t) => t.category)
  const byPriority = groupCount(tickets, (t) => t.priority)
  const recent = tickets.slice(0, 8)

  return (
    <div>
      <div className="flex-between" style={{ marginBottom: 20 }}>
        <h2 style={{ margin: 0 }}>Welcome back, {profile?.full_name?.split(' ')[0]}</h2>
        {profile?.role === 'customer' && <Link className="btn" to="/tickets/new">New ticket</Link>}
      </div>

      <div className="metric-grid">
        <Metric label="Total tickets" value={total} />
        <Metric label="Open" value={open} />
        <Metric label="In progress" value={inProgress} />
        <Metric label="Resolved" value={resolved} />
        <Metric label="Critical" value={critical} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 28 }}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>By category</h3>
          <Bars data={byCategory} />
        </div>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>By priority</h3>
          <Bars data={byPriority} />
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Recent activity</h3>
        {recent.length === 0 ? (
          <div className="empty-state">No tickets yet.</div>
        ) : (
          <table>
            <thead><tr><th>Title</th><th>Status</th><th>Priority</th><th>Created</th></tr></thead>
            <tbody>
              {recent.map((t) => (
                <tr key={t.id}>
                  <td><Link to={`/tickets/${t.id}`}>{t.title}</Link></td>
                  <td>{t.status}</td>
                  <td><span className={`badge ${t.priority}`}>{t.priority}</span></td>
                  <td>{new Date(t.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

function groupCount<T>(items: T[], keyFn: (i: T) => string) {
  const map: Record<string, number> = {}
  for (const i of items) { const k = keyFn(i); map[k] = (map[k] ?? 0) + 1 }
  return map
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="card metric-card">
      <div className="value">{value}</div>
      <div className="label">{label}</div>
    </div>
  )
}

function Bars({ data }: { data: Record<string, number> }) {
  const max = Math.max(1, ...Object.values(data))
  const entries = Object.entries(data)
  if (entries.length === 0) return <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>No data yet.</div>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {entries.map(([k, v]) => (
        <div key={k}>
          <div className="flex-between" style={{ fontSize: 12, marginBottom: 3 }}>
            <span>{k}</span><span style={{ color: 'var(--text-dim)' }}>{v}</span>
          </div>
          <div style={{ background: 'var(--surface-2)', borderRadius: 4, height: 6 }}>
            <div style={{ width: `${(v / max) * 100}%`, background: 'var(--accent)', height: 6, borderRadius: 4 }} />
          </div>
        </div>
      ))}
    </div>
  )
}
