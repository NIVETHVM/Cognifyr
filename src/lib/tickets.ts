import { api, Ticket, TicketStatus, Priority, Category } from './api'

const VALID_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  'Open': ['In Progress', 'Waiting for Customer', 'Closed'],
  'In Progress': ['Waiting for Customer', 'Resolved', 'Closed'],
  'Waiting for Customer': ['In Progress', 'Resolved', 'Closed'],
  'Resolved': ['Closed', 'Open'],
  'Closed': ['Open'],
}

export function canTransition(from: TicketStatus, to: TicketStatus) {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false
}

export async function transitionTicket(ticket: Ticket, newStatus: TicketStatus) {
  if (!canTransition(ticket.status, newStatus)) {
    throw new Error(`Cannot move ticket from ${ticket.status} to ${newStatus}`)
  }
  await api.updateTicket(ticket.id, { status: newStatus })
}

export async function assignTicket(ticketId: string, agentId: string) {
  await api.updateTicket(ticketId, { assigned_agent_id: agentId || null })
}

export async function runAIAnalysis(ticketId: string) {
  const data = await api.runAIAnalysis(ticketId)
  return data.recommendation
}

export async function acceptRecommendation(recId: string) {
  await api.acceptRecommendation(recId)
}

export async function rejectRecommendation(recId: string) {
  await api.rejectRecommendation(recId)
}

export async function overrideRecommendation(recId: string, priority: Priority, category: Category) {
  await api.overrideRecommendation(recId, priority, category)
}
