// 채팅 화면 오른쪽 목록: 도우미 답·채팅 답변·프로필 중 지금 기준에 맞는 정책을 세로로 보여 주고, 기준이 바뀔 때마다 갱신한다(xl 이상)
import { useQuery } from '@tanstack/react-query'
import { memo, useId } from 'react'
import { ApiError } from '../../../api/client'
import { listRecommendations } from '../../../api/endpoints/summary'
import type { PolicySummary } from '../../../api/types'
import { Skeleton } from '../../../shared/ui/Skeleton'
import { useUiStore } from '../../../shared/ui/uiStore'
import { usePolicySearch } from '../../policy/api/queries'
import { PolicyCard } from '../../policy/ui/PolicyCard'
import type { LiveSource } from '../model/liveSource'
import { answerPath } from '../model/questions'

interface LiveView {
  caption: string
  policies: PolicySummary[] | undefined
  isPending: boolean
  isFetching: boolean
  error: Error | null
}

// 답변을 받는 동안 채팅 화면이 프레임마다 다시 그려져도, 기준(source)이 같으면 카드 목록을 다시 그리지 않는다
export const LivePolicyPanel = memo(function LivePolicyPanel({
  sessionId,
  source,
}: {
  sessionId: string
  source: LiveSource
}) {
  const openPolicyDetail = useUiStore((state) => state.openPolicyDetail)
  const titleId = useId()
  const search = usePolicySearch(source.kind === 'finder' ? source.params : null)
  const recommendations = useQuery({
    queryKey: ['recommendations', sessionId],
    queryFn: () => listRecommendations(sessionId),
    enabled: source.kind === 'profile',
  })

  const view: LiveView =
    source.kind === 'chat'
      ? {
          caption: '최근 채팅 답변에 나온 정책',
          policies: source.policies,
          isPending: false,
          isFetching: false,
          error: null,
        }
      : source.kind === 'finder'
        ? {
            caption: `도우미 조건: ${answerPath(source.answers)}`,
            policies: search.data?.items,
            isPending: search.isPending,
            isFetching: search.isFetching,
            error: search.error,
          }
        : {
            caption: '프로필에 맞춘 추천',
            policies: recommendations.data,
            isPending: recommendations.isPending,
            isFetching: recommendations.isFetching,
            error: recommendations.error,
          }

  return (
    <aside
      aria-labelledby={titleId}
      className="hidden w-80 shrink-0 flex-col border-l border-brand-100 bg-white/50 backdrop-blur xl:flex"
    >
      <div className="border-b border-brand-100 px-4 py-3">
        <h2 id={titleId} className="text-sm font-semibold text-slate-900">
          지금 맞는 정책
        </h2>
        {/* 기준이나 건수가 바뀌면 화면 읽기 프로그램에도 알린다 */}
        <p role="status" className="mt-0.5 truncate text-xs text-brand-700">
          {view.caption}
          {view.policies && ` · ${view.policies.length}건`}
        </p>
      </div>
      <div
        aria-busy={view.isFetching || undefined}
        // 기준이 바뀌어 다시 받는 동안 이전 목록임을 알 수 있게 흐리게 둔다
        className={`min-h-0 flex-1 overflow-y-auto p-3 transition-opacity ${view.isFetching ? 'opacity-60' : ''}`}
      >
        <LiveList view={view} isChat={source.kind === 'chat'} onOpenDetail={openPolicyDetail} />
      </div>
    </aside>
  )
})

interface LiveListProps {
  view: LiveView
  isChat: boolean
  onOpenDetail: (policyId: string) => void
}

function LiveList({ view, isChat, onOpenDetail }: LiveListProps) {
  if (view.isPending) return <Skeleton lines={3} label="정책을 불러오는 중…" />
  if (view.error) {
    return (
      <p role="alert" className="text-sm text-red-600">
        {/* 네트워크 오류(TypeError)의 영문 메시지는 보여 주지 않는다 */}
        {view.error instanceof ApiError ? view.error.message : '정책을 불러오지 못했어요.'}
      </p>
    )
  }
  if (!view.policies?.length) return <p className="text-sm text-slate-500">지금 기준에 맞는 정책이 없어요.</p>
  return (
    <ol aria-label="지금 맞는 정책 목록" className="grid gap-2">
      {view.policies.map((policy, index) => (
        <li key={policy.id}>
          {/* 검색·추천 결과는 신청 가능 순이라 순위가 아니다. 번호는 답변 본문 번호와 같은 채팅 카드에만 붙인다 */}
          <PolicyCard policy={policy} onOpenDetail={onOpenDetail} badgeNumber={isChat ? index + 1 : undefined} />
        </li>
      ))}
    </ol>
  )
}
