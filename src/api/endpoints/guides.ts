// 맞춤 신청 가이드 PDF 생성 API
import { apiFetch } from '../client'
import type { GuideResult } from '../types'

export function createGuide(sessionId: string, policyId: string): Promise<GuideResult> {
  return apiFetch(`/sessions/${encodeURIComponent(sessionId)}/guides`, {
    method: 'POST',
    json: { policyId },
  })
}
