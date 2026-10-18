// 정책 검색·상세 서버 상태를 다루는 TanStack Query 키와 훅
import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query'
import { getPolicy, searchPolicies } from '../../../api/endpoints/policies'
import type { PolicySearchParams } from '../../../api/types'

export const policyKeys = {
  search: (params: PolicySearchParams) => ['policies', params] as const,
  detail: (policyId: string) => ['policy', policyId] as const,
}

/** params가 null이면 아직 검색하지 않은 상태라 조회하지 않는다(skipToken) */
export function usePolicySearch(params: PolicySearchParams | null) {
  return useQuery({
    queryKey: policyKeys.search(params ?? {}),
    queryFn: params ? () => searchPolicies(params) : skipToken,
    // 조건을 바꿔 다시 검색하는 동안 이전 결과를 비우지 않는다
    placeholderData: keepPreviousData,
  })
}

export function usePolicy(policyId: string) {
  return useQuery({ queryKey: policyKeys.detail(policyId), queryFn: () => getPolicy(policyId) })
}
