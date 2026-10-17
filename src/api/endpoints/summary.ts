// 대화 요약과 세션 기준 추천 정책 API
import { apiFetch } from '../client'
import type { PolicySummary, SummaryResult } from '../types'

export function createSummary(sessionId: string): Promise<SummaryResult> {
  return apiFetch(`/sessions/${encodeURIComponent(sessionId)}/summary`, { method: 'POST' })
}

export function listRecommendations(sessionId: string): Promise<PolicySummary[]> {
  return apiFetch(`/sessions/${encodeURIComponent(sessionId)}/recommendations`)
}
