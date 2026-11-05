// 스크랩 서버 상태: 목록 조회와 토글(낙관적 업데이트, 실패 시 그 정책만 되돌림)
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '../../../api/client'
import { addScrap, listScraps, removeScrap } from '../../../api/endpoints/scraps'
import type { PolicySummary, Scrap } from '../../../api/types'
import { getDday } from '../../../shared/lib/dday'
import { showToast } from '../../../shared/ui/toastStore'

export const scrapKeys = {
  list: ['scraps'] as const,
}

const scrapListOptions = queryOptions({ queryKey: scrapKeys.list, queryFn: listScraps })

const SCRAP_MUTATION_KEY = ['scrap-toggle'] as const

/** 진행 중(마감 임박 순) → 상시 → 마감. 계약 §4.5 '마감 임박 순'을 mock과 같은 규칙으로 맞춘다 */
function byDeadline(a: Scrap, b: Scrap): number {
  const rank = ({ policy }: Scrap) => (getDday(policy.applyEnd).isClosed ? 2 : policy.applyEnd === null ? 1 : 0)
  return rank(a) - rank(b) || (a.policy.applyEnd ?? '').localeCompare(b.policy.applyEnd ?? '')
}

/** 상세(PolicyDetail)를 넘겨도 목록 캐시에는 Scrap.policy 모양만 넣는다 */
function toSummary({
  id,
  title,
  category,
  regionLabel,
  applyStart,
  applyEnd,
  status,
  organization,
  sourceUrl,
}: PolicySummary): PolicySummary {
  return { id, title, category, regionLabel, applyStart, applyEnd, status, organization, sourceUrl }
}

function withScrap(scraps: Scrap[], policy: PolicySummary, isScrapped: boolean): Scrap[] {
  const others = scraps.filter((scrap) => scrap.policy.id !== policy.id)
  if (!isScrapped) return others
  return [...others, { policy: toSummary(policy), createdAt: new Date().toISOString() }].sort(byDeadline)
}

export function useScraps() {
  return useQuery(scrapListOptions)
}

/** 스크랩 여부. 목록을 아직 못 받았으면 data가 undefined다 */
export function useIsScrapped(policyId: string) {
  return useQuery({ ...scrapListOptions, select: (scraps) => scraps.some((scrap) => scrap.policy.id === policyId) })
}

export function useToggleScrap(policy: PolicySummary) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: SCRAP_MUTATION_KEY,
    // 같은 정책을 연달아 누르면 POST·DELETE가 서버에 뒤바뀐 순서로 닿을 수 있어 정책별로 차례대로 보낸다
    scope: { id: `scrap:${policy.id}` },
    /** isScrapped: 누르기 전 상태. true면 해제한다 */
    mutationFn: async (isScrapped: boolean) => {
      if (isScrapped) await removeScrap(policy.id)
      else await addScrap(policy.id)
    },
    onMutate: async (isScrapped) => {
      // 진행 중인 목록 조회가 끝나면서 방금 바꾼 상태를 덮어쓰지 않게 먼저 멈춘다
      await queryClient.cancelQueries({ queryKey: scrapKeys.list })
      queryClient.setQueryData<Scrap[]>(scrapKeys.list, (old) => old && withScrap(old, policy, !isScrapped))
    },
    onError: (error, isScrapped) => {
      // 목록 전체를 이전 스냅샷으로 돌리면 그사이 다른 정책에 한 변경까지 지우므로 이 정책만 되돌린다
      queryClient.setQueryData<Scrap[]>(scrapKeys.list, (old) => old && withScrap(old, policy, isScrapped))
      const reason = error instanceof ApiError ? ` ${error.message}` : ''
      showToast(`${isScrapped ? '스크랩을 해제하지 못했어요.' : '스크랩하지 못했어요.'}${reason}`)
    },
    onSettled: () => {
      // 연달아 누른 경우 마지막 요청이 끝났을 때만 서버 기준으로 맞춘다(중간에 다시 받으면 깜빡인다)
      if (queryClient.isMutating({ mutationKey: SCRAP_MUTATION_KEY }) > 1) return
      return queryClient.invalidateQueries({ queryKey: scrapKeys.list })
    },
  })
}
