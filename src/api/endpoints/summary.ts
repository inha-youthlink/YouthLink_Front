// 대화 요약 API
import { apiFetch } from '../client'
import type { SummaryResult } from '../types'

export function createSummary(sessionId: string): Promise<SummaryResult> {
  return apiFetch(`/sessions/${encodeURIComponent(sessionId)}/summary`, { method: 'POST' })
}
