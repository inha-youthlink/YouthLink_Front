// 추천 에이전트 창 안 오른쪽 열: 에이전트가 지금 보여 줄 카드(최대 5개)를 추천 이유와 함께 세로로 보여 주고, cards를 받을 때마다 통째로 바꾼다
import { memo, useId } from 'react'
import type { AgentCard } from '../../../api/types'
import { policyDday } from '../../../shared/lib/dday'
import { Skeleton } from '../../../shared/ui/Skeleton'
import { Spinner } from '../../../shared/ui/Spinner'
import { useUiStore } from '../../../shared/ui/uiStore'
import { ddayClass, policyTags } from '../../policy/model/labels'

interface LivePolicyPanelProps {
  cards: AgentCard[]
  isPending: boolean
  isError: boolean
  /** 에이전트가 답을 만드는 중(카드가 곧 바뀔 수 있음) */
  isSearching: boolean
}

/** 시작 카드는 이유가 모두 null이라 에이전트가 고른 카드와 구분된다(계약 §0) */
function cardsCaption(cards: AgentCard[]): string {
  return cards.some((card) => card.reason !== null) ? '대화로 좁힌 추천' : '프로필에 맞춘 추천'
}

// 진행 문구가 바뀔 때마다 대화가 다시 그려져도, 카드 배열이 같으면 목록을 다시 그리지 않는다
export const LivePolicyPanel = memo(function LivePolicyPanel({ cards, isPending, isError, isSearching }: LivePolicyPanelProps) {
  const openPolicyDetail = useUiStore((state) => state.openPolicyDetail)
  const titleId = useId()
  const isReady = !isPending && !isError

  return (
    // 창이 512px(@lg) 이상일 때만 대화 옆에 둔다. 더 좁으면 대화 안 카드가 대신한다
    <aside
      aria-labelledby={titleId}
      className="hidden w-60 shrink-0 flex-col border-l border-brand-100 bg-brand-50/50 @lg:flex"
    >
      <div className="border-b border-brand-100 px-3 py-3">
        <h3 id={titleId} className="text-sm font-semibold text-slate-900">
          지금 맞는 정책
        </h3>
        {/* 카드가 바뀌면 화면 읽기 프로그램에도 알린다 */}
        <p role="status" className="mt-1.5 text-xs">
          {isSearching ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-brand-700">
              <Spinner />
              맞는 정책을 찾는 중…
            </span>
          ) : (
            isReady && <CaptionBadge cards={cards} />
          )}
        </p>
      </div>
      {/* 찾는 동안 이전 카드는 흐리게 두었다가 새 카드로 바꾼다 */}
      <div
        className={`min-h-0 flex-1 overflow-y-auto p-2.5 transition-opacity ${isSearching ? 'opacity-50' : ''}`}
      >
        {isPending ? (
          <Skeleton lines={3} label="정책을 불러오는 중…" />
        ) : isError ? (
          <p className="text-sm text-slate-500">정책을 불러오지 못했어요.</p>
        ) : (
          <AgentCardList cards={cards} label="지금 맞는 정책 목록" onOpenDetail={openPolicyDetail} />
        )}
      </div>
    </aside>
  )
})

/** 대화로 좁힌 추천은 진한 배지로 눈에 띄게, 프로필 기준 시작 카드는 옅은 배지로 */
function CaptionBadge({ cards }: { cards: AgentCard[] }) {
  const isNarrowed = cards.some((card) => card.reason !== null)
  const tone = isNarrowed ? 'bg-brand-600 text-white shadow-sm' : 'bg-brand-100 text-brand-800'
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 font-semibold ${tone}`}>
      {`${cardsCaption(cards)} · ${cards.length}건`}
    </span>
  )
}

interface AgentCardListProps {
  cards: AgentCard[]
  label: string
  onOpenDetail: (policyId: string) => void
  className?: string
}

/** 에이전트가 정한 추천 순이지만 순위 번호는 붙이지 않는다(계약 §4.8) */
export function AgentCardList({ cards, label, onOpenDetail, className = '' }: AgentCardListProps) {
  if (cards.length === 0) return <p className="text-sm text-slate-500">지금 맞는 정책이 없어요.</p>
  return (
    <ol aria-label={label} className={`grid gap-2 ${className}`}>
      {cards.map((card) => (
        <li key={card.policy.id}>
          <AgentCardItem card={card} onOpenDetail={onOpenDetail} />
        </li>
      ))}
    </ol>
  )
}

/** 좁은 열(240px)에 맞춘 간단한 카드: 제목·분류·D-day·추천 이유·상세보기. 스크랩과 기간은 상세에서 본다 */
function AgentCardItem({ card, onOpenDetail }: { card: AgentCard; onOpenDetail: (policyId: string) => void }) {
  const { policy, reason } = card
  const dday = policyDday(policy)
  return (
    <article aria-label={policy.title} className="rounded-2xl border border-brand-100 bg-white p-3 shadow-sm">
      <h4 className="line-clamp-2 text-sm font-semibold break-keep text-slate-900">{policy.title}</h4>
      <p className="mt-1 text-xs text-brand-600">
        {policyTags(policy).join(' · ')}
        {dday.label && <span className={`ml-1.5 whitespace-nowrap ${ddayClass(dday)}`}>{dday.label}</span>}
      </p>
      {/* 서버 문장은 텍스트로만 보여 준다 */}
      {reason && <p className="mt-1.5 text-xs leading-relaxed break-keep text-slate-600">{reason}</p>}
      <button
        type="button"
        onClick={() => onOpenDetail(policy.id)}
        className="mt-1.5 text-xs text-brand-600 underline hover:text-brand-800"
      >
        상세보기
      </button>
    </article>
  )
}
