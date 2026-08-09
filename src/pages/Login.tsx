import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Login() {
  const { signIn, signUp } = useAuth()
  const nav = useNavigate()
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const result = mode === 'in' ? await signIn(email, password) : await signUp(email, password, fullName)
    setLoading(false)
    if (result.error) setError(result.error)
    else nav('/')
  }

  return (
    <div className="center-screen">
      <form className="card auth-card" onSubmit={submit}>
        <h2 style={{ marginTop: 0 }}>{mode === 'in' ? 'Sign in' : 'Create account'}</h2>
        {mode === 'up' && (
          <>
            <label>Full name</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </>
        )}
        <label>Email</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <label>Password</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
        {error && <div className="error-text">{error}</div>}
        <button className="btn" style={{ width: '100%', marginTop: 20 }} disabled={loading}>
          {loading ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Sign up'}
        </button>
        <p style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-dim)', marginTop: 16 }}>
          {mode === 'in' ? "Don't have an account? " : 'Already have an account? '}
          <a href="#" onClick={(e) => { e.preventDefault(); setMode(mode === 'in' ? 'up' : 'in') }} style={{ color: 'var(--accent)' }}>
            {mode === 'in' ? 'Sign up' : 'Sign in'}
          </a>
        </p>
        <p style={{ fontSize: 12, color: 'var(--text-dim)', textAlign: 'center' }}>
          New accounts default to the "customer" role. Ask an admin to promote agents/admins via the Users table.
        </p>
      </form>
    </div>
  )
}
