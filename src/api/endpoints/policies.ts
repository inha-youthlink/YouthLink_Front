// 정책 검색과 상세 조회 API
import { apiFetch } from '../client'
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
  return apiFetch(`/policies/${encodeURIComponent(policyId)}`)
}
