import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'

export default function NewTicket() {
  const nav = useNavigate()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [productModule, setProductModule] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const data = await api.createTicket({ title, description, product_module: productModule || undefined })
      nav(`/tickets/${data.ticket.id}`)
    } catch (e) {
      setError((e as Error).message)
    }
    setLoading(false)
  }

  return (
    <div>
      <h2>New support ticket</h2>
      <form className="card" style={{ maxWidth: 560 }} onSubmit={submit}>
        <label>Title</label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="Short summary of the issue" />
        <label>Description</label>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} required rows={6} placeholder="Describe what's happening in detail…" />
        <label>Product / module affected (optional)</label>
        <input value={productModule} onChange={(e) => setProductModule(e.target.value)} placeholder="e.g. Billing dashboard, mobile app" />
        {error && <div className="error-text">{error}</div>}
        <button className="btn" style={{ marginTop: 20 }} disabled={loading}>{loading ? 'Submitting…' : 'Submit ticket'}</button>
      </form>
    </div>
  )
}
