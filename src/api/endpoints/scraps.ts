// 정책 스크랩 목록·추가·삭제 API
import { apiFetch } from '../client'
import type { Scrap } from '../types'

export function listScraps(): Promise<Scrap[]> {
  return apiFetch('/scraps')
}

export function addScrap(policyId: string): Promise<Scrap> {
  return apiFetch('/scraps', { method: 'POST', json: { policyId } })
}

export function removeScrap(policyId: string): Promise<void> {
  return apiFetch(`/scraps/${encodeURIComponent(policyId)}`, { method: 'DELETE' })
}
