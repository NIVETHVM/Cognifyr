import { useEffect, useState } from 'react'
import { api, AdminAIRule, Priority } from '../lib/api'
import { useAuth } from '../context/AuthContext'

const RULE_TYPES = ['business_impact', 'customer_type', 'urgent_keyword', 'sla', 'product_module', 'sentiment', 'revenue_impact', 'security_compliance']
const PRIORITIES: Priority[] = ['Low', 'Medium', 'High', 'Critical']

export default function AdminRules() {
  const { profile } = useAuth()
  const [rules, setRules] = useState<AdminAIRule[]>([])
  const [ruleType, setRuleType] = useState(RULE_TYPES[0])
  const [condition, setCondition] = useState('')
  const [priority, setPriority] = useState<Priority>('Critical')
  const [weight, setWeight] = useState(1)

  async function load() {
    const data = await api.listRules()
    setRules(data.rules ?? [])
  }
  useEffect(() => { if (profile?.role === 'admin') load() }, [profile])

  async function addRule(e: React.FormEvent) {
    e.preventDefault()
    await api.addRule({ rule_type: ruleType, condition, resulting_priority: priority, weight })
    setCondition('')
    load()
  }

  async function toggleActive(rule: AdminAIRule) {
    await api.toggleRule(rule.id, !rule.is_active)
    load()
  }

  async function remove(id: string) {
    await api.deleteRule(id)
    load()
  }

  if (profile?.role !== 'admin') return <div className="empty-state">Admins only.</div>

  return (
    <div>
      <h2>AI prioritization rules</h2>
      <p style={{ color: 'var(--text-dim)', maxWidth: 600 }}>
        These rules are injected into every AI ticket analysis. When a rule's condition matches a ticket,
        the AI is instructed to apply the resulting priority and explain why in its reasoning.
      </p>

      <form className="card" style={{ maxWidth: 500, marginBottom: 24 }} onSubmit={addRule}>
        <label>Rule type</label>
        <select value={ruleType} onChange={(e) => setRuleType(e.target.value)}>
          {RULE_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
        </select>
        <label>Condition (plain English)</label>
        <input value={condition} onChange={(e) => setCondition(e.target.value)} required
          placeholder='e.g. "mentions unauthorized login attempts"' />
        <label>Resulting priority</label>
        <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
          {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
        </select>
        <label>Weight (higher = takes precedence over conflicting rules)</label>
        <input type="number" min={1} max={10} value={weight} onChange={(e) => setWeight(Number(e.target.value))} />
        <button className="btn" style={{ marginTop: 16 }}>Add rule</button>
      </form>

      <div className="card">
        <table>
          <thead><tr><th>Type</th><th>Condition</th><th>Priority</th><th>Weight</th><th>Active</th><th></th></tr></thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.id}>
                <td>{r.rule_type.replace(/_/g, ' ')}</td>
                <td>{r.condition}</td>
                <td><span className={`badge ${r.resulting_priority}`}>{r.resulting_priority}</span></td>
                <td>{r.weight}</td>
                <td>
                  <button className="btn ghost" onClick={() => toggleActive(r)}>{r.is_active ? 'Active' : 'Inactive'}</button>
                </td>
                <td><button className="btn danger" onClick={() => remove(r.id)}>Delete</button></td>
              </tr>
            ))}
            {rules.length === 0 && <tr><td colSpan={6} className="empty-state">No rules defined yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
