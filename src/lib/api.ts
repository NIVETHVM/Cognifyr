const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000'

export type Role = 'customer' | 'agent' | 'admin'
export type CustomerType = 'free' | 'paid' | 'vip' | 'enterprise'
export type TicketStatus = 'Open' | 'In Progress' | 'Waiting for Customer' | 'Resolved' | 'Closed'
export type Priority = 'Low' | 'Medium' | 'High' | 'Critical'
export type Category = 'Billing' | 'Technical' | 'Account' | 'Refund' | 'Feature Request' | 'Security' | 'Other'

export interface Profile {
  id: string
  full_name: string
  email: string
  role: Role
  customer_type: CustomerType
}

export interface Ticket {
  id: string
  customer_id: string
  title: string
  description: string
  status: TicketStatus
  priority: Priority
  category: Category
  product_module: string | null
  assigned_agent_id: string | null
  sla_due_at: string | null
  created_at: string
  updated_at: string
}

export interface TicketMessage {
  id: string
  ticket_id: string
  sender_id: string
  message: string
  is_internal_note: boolean
  created_at: string
}

export interface AIRecommendation {
  id: string
  ticket_id: string
  suggested_priority: Priority
  suggested_category: Category
  summary: string
  suggested_reply: string
  next_action: string
  reasoning: string
  confidence: number
  status: 'pending' | 'accepted' | 'rejected' | 'overridden'
  created_at: string
}

export interface AdminAIRule {
  id: string
  rule_type: string
  condition: string
  resulting_priority: Priority
  weight: number
  is_active: boolean
}

function getToken() {
  return localStorage.getItem('token')
}

async function request(path: string, options: RequestInit = {}) {
  const token = getToken()
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })
  const isJson = res.headers.get('content-type')?.includes('application/json')
  const data = isJson ? await res.json() : null
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`)
  return data
}

export const api = {
  // Auth
  signup: (full_name: string, email: string, password: string) =>
    request('/api/auth/signup', { method: 'POST', body: JSON.stringify({ full_name, email, password }) }),
  login: (email: string, password: string) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: () => request('/api/auth/me'),

  // Tickets
  listTickets: (params: Record<string, string | number> = {}) => {
    const qs = new URLSearchParams(params as any).toString()
    return request(`/api/tickets${qs ? `?${qs}` : ''}`)
  },
  metrics: () => request('/api/tickets/metrics'),
  getTicket: (id: string) => request(`/api/tickets/${id}`),
  createTicket: (body: { title: string; description: string; product_module?: string }) =>
    request('/api/tickets', { method: 'POST', body: JSON.stringify(body) }),
  updateTicket: (id: string, body: Partial<{ status: TicketStatus; priority: Priority; category: Category; assigned_agent_id: string | null }>) =>
    request(`/api/tickets/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),

  // Messages
  listMessages: (ticketId: string) => request(`/api/tickets/${ticketId}/messages`),
  sendMessage: (ticketId: string, message: string, is_internal_note = false) =>
    request(`/api/tickets/${ticketId}/messages`, { method: 'POST', body: JSON.stringify({ message, is_internal_note }) }),

  // AI
  runAIAnalysis: (ticketId: string) => request(`/api/ai/tickets/${ticketId}/analyze`, { method: 'POST' }),
  listRecommendations: (ticketId: string) => request(`/api/ai/tickets/${ticketId}/recommendations`),
  acceptRecommendation: (id: string) => request(`/api/ai/recommendations/${id}/accept`, { method: 'POST' }),
  rejectRecommendation: (id: string) => request(`/api/ai/recommendations/${id}/reject`, { method: 'POST' }),
  overrideRecommendation: (id: string, priority: Priority, category: Category) =>
    request(`/api/ai/recommendations/${id}/override`, { method: 'POST', body: JSON.stringify({ priority, category }) }),

  // Admin rules
  listRules: () => request('/api/admin/rules'),
  addRule: (body: { rule_type: string; condition: string; resulting_priority: Priority; weight: number }) =>
    request('/api/admin/rules', { method: 'POST', body: JSON.stringify(body) }),
  toggleRule: (id: string, is_active: boolean) =>
    request(`/api/admin/rules/${id}`, { method: 'PATCH', body: JSON.stringify({ is_active }) }),
  deleteRule: (id: string) => request(`/api/admin/rules/${id}`, { method: 'DELETE' }),

  // Users
  listAgents: () => request('/api/users/agents'),
}
