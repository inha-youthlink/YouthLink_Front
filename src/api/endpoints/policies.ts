// 정책 검색과 상세 조회 API
import { ApiError, apiFetch } from '../client'
import type { Page, PolicyDetail, PolicySearchParams, PolicySummary } from '../types'

export function searchPolicies(params: PolicySearchParams = {}): Promise<Page<PolicySummary>> {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    // 빈 값은 '전체'를 뜻하므로 파라미터를 생략한다
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  const qs = query.toString()
  return apiFetch(qs ? `/policies?${qs}` : '/policies')
}

export function getPolicy(policyId: string): Promise<PolicyDetail> {
  // encodeURIComponent는 '.'·'..'를 그대로 두어 fetch가 경로를 /api/로 정규화한다. 서버 값이라도 막아 둔다
  if (!policyId || policyId === '.' || policyId === '..') {
    return Promise.reject(new ApiError(404, 'POLICY_NOT_FOUND', '정책을 찾을 수 없습니다.'))
  }
  return apiFetch(`/policies/${encodeURIComponent(policyId)}`)
}
