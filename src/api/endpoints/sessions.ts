// 채팅 세션과 메시지 이력 API
import { apiFetch } from '../client'
import type { ChatSession, CreateSessionRequest, Message } from '../types'

export function createSession(body: CreateSessionRequest): Promise<ChatSession> {
  return apiFetch('/sessions', { method: 'POST', json: body })
}

export function listSessions(): Promise<ChatSession[]> {
  return apiFetch('/sessions')
}

export function getSession(sessionId: string): Promise<ChatSession> {
  return apiFetch(`/sessions/${encodeURIComponent(sessionId)}`)
}

/** 세션과 메시지를 모두 지운다(계약 4.1, v1.2). 되돌릴 수 없다 */
export function deleteSession(sessionId: string): Promise<void> {
  return apiFetch(`/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' })
}

export function listMessages(sessionId: string): Promise<Message[]> {
  return apiFetch(`/sessions/${encodeURIComponent(sessionId)}/messages`)
}
