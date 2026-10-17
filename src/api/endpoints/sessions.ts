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

export function listMessages(sessionId: string): Promise<Message[]> {
  return apiFetch(`/sessions/${encodeURIComponent(sessionId)}/messages`)
}
