import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Layout() {
  const { profile, signOut } = useAuth()
  return (
    <div className="app-shell">
      <div className="sidebar">
        <h1>SupportDesk</h1>
        <NavLink to="/" end>Dashboard</NavLink>
        <NavLink to="/tickets">Tickets</NavLink>
        {profile?.role === 'admin' && <NavLink to="/admin/rules">AI Rules</NavLink>}
        <div style={{ marginTop: 'auto', paddingTop: 20 }}>
          <div style={{ fontSize: 13, color: 'var(--text-dim)', padding: '0 8px' }}>
            {profile?.full_name} <br /> <span style={{ textTransform: 'capitalize' }}>{profile?.role}</span>
          </div>
          <a href="#" onClick={(e) => { e.preventDefault(); signOut() }} style={{ display: 'block', marginTop: 8 }}>Sign out</a>
        </div>
      </div>
      <div className="main"><Outlet /></div>
    </div>
  )
}
