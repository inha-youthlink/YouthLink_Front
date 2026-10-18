// 정책 스크랩 목록·추가·삭제 API
import { ApiError, apiFetch } from '../client'
import type { Scrap } from '../types'

export function listScraps(): Promise<Scrap[]> {
  return apiFetch('/scraps')
}

export function addScrap(policyId: string): Promise<Scrap> {
  return apiFetch('/scraps', { method: 'POST', json: { policyId } })
}

export function removeScrap(policyId: string): Promise<void> {
  // encodeURIComponent는 '.'·'..'를 그대로 두어 fetch가 경로를 /api/로 정규화한다(getPolicy와 같은 규칙)
  if (!policyId || policyId === '.' || policyId === '..') {
    return Promise.reject(new ApiError(400, 'INVALID_POLICY_ID', '정책 정보가 올바르지 않습니다.'))
  }
  return apiFetch(`/scraps/${encodeURIComponent(policyId)}`, { method: 'DELETE' })
}
