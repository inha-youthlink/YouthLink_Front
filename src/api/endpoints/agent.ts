// 추천 에이전트(계약 §4.8)와 채팅에서 이야기할 정책 지정(§4.9) API. 답하기 SSE는 api/sse.ts
import { apiFetch } from '../client'
import type { AgentState } from '../types'

const sessionPath = (sessionId: string) => `/sessions/${encodeURIComponent(sessionId)}`

/** 처음이면 시작 상태, 대화한 적이 있으면 시작 메시지 + 저장된 대화 */
export function getAgent(sessionId: string): Promise<AgentState> {
  return apiFetch(`${sessionPath(sessionId)}/agent`)
}

/** 에이전트 대화와 카드를 모두 지운다. 답변을 만드는 중이면 409 */
export function resetAgent(sessionId: string): Promise<void> {
  return apiFetch(`${sessionPath(sessionId)}/agent`, { method: 'DELETE' })
}

/** 다음 채팅 질문부터 이 정책을 "이 정책"의 기준으로 삼는다 */
export function setCurrentPolicy(sessionId: string, policyId: string): Promise<void> {
  return apiFetch(`${sessionPath(sessionId)}/current-policy`, { method: 'PUT', json: { policyId } })
}
