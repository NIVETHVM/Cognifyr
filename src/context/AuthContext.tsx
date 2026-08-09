import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { api, Profile } from '../lib/api'

interface AuthState {
  profile: Profile | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: string | null }>
  signOut: () => void
}

const AuthContext = createContext<AuthState | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) { setLoading(false); return }
    api.me()
      .then((data) => setProfile(data.user))
      .catch(() => localStorage.removeItem('token'))
      .finally(() => setLoading(false))
  }, [])

  async function signIn(email: string, password: string) {
    try {
      const data = await api.login(email, password)
      localStorage.setItem('token', data.token)
      setProfile(data.user)
      return { error: null }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  async function signUp(email: string, password: string, fullName: string) {
    try {
      const data = await api.signup(fullName, email, password)
      localStorage.setItem('token', data.token)
      setProfile(data.user)
      return { error: null }
    } catch (e) {
      return { error: (e as Error).message }
    }
  }

  function signOut() {
    localStorage.removeItem('token')
    setProfile(null)
  }

  return (
    <AuthContext.Provider value={{ profile, loading, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
