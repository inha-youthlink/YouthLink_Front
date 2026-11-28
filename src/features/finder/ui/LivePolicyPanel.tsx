// 추천 에이전트 창 안 오른쪽 열: 에이전트가 지금 보여 줄 카드(최대 5개)를 추천 이유와 함께 세로로 보여 주고, cards를 받을 때마다 통째로 바꾼다
import { memo, useState } from 'react'
import { useParams } from 'react-router'
import type { AgentCard } from '../../../api/types'
import { policyDday } from '../../../shared/lib/dday'
import { Skeleton } from '../../../shared/ui/Skeleton'
import { Spinner } from '../../../shared/ui/Spinner'
import { useUiStore } from '../../../shared/ui/uiStore'
import { ddayClass, policyTags } from '../../policy/model/labels'
import { AskInChatButton, COMPACT_BUTTON_CLASS } from '../../policy/ui/AskInChatButton'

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

/** 카드 내용(정책과 이유)이 같으면 배열이 새로 와도 같은 값이다 */
function cardsSignature(cards: AgentCard[]): string {
  return cards.map((card) => `${card.policy.id}:${card.reason ?? ''}`).join('|')
}

/** 처음 불러온 뒤 카드 내용이 바뀔 때마다 1씩 오른다(0이면 아직 바뀐 적 없음). 목록 key로 써서 반짝임을 다시 튼다 */
function useChangeCount(signature: string, isReady: boolean): number {
  const [seen, setSeen] = useState<string | null>(isReady ? signature : null)
  const [count, setCount] = useState(0)
  // 렌더 중 이전 값과 비교해 상태를 맞추는 React 권장 방식(effect를 쓰면 한 번 깜빡이며 늦게 반짝인다)
  if (isReady && signature !== seen) {
    setSeen(signature)
    if (seen !== null) setCount((c) => c + 1)
  }
  return count
}

// 진행 문구가 바뀔 때마다 대화가 다시 그려져도, 카드 배열이 같으면 목록을 다시 그리지 않는다
export const LivePolicyPanel = memo(function LivePolicyPanel({ cards, isPending, isError, isSearching }: LivePolicyPanelProps) {
  const openPolicyDetail = useUiStore((state) => state.openPolicyDetail)
  const isReady = !isPending && !isError
  const changeCount = useChangeCount(cardsSignature(cards), isReady)

  return (
    // 창이 512px(@lg) 이상일 때만 대화 옆에 둔다. 더 좁으면 대화 안 카드가 대신한다
    // 따로 제목을 두지 않고 배지("대화로 좁힌 추천 · 5건")가 제목 역할을 한다
    <aside
      aria-label="추천 정책"
      className="hidden w-68 shrink-0 flex-col border-l border-brand-100 bg-slate-50/80 @lg:flex"
    >
      <div className="border-b border-brand-100 px-3 py-3">
        {/* 카드가 바뀌면 화면 읽기 프로그램에도 알린다. 불러오는 동안에도 높이를 지켜 목록이 들썩이지 않게 한다 */}
        <p role="status" className="flex min-h-7 items-center text-sm">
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
          // 카드가 바뀌면 목록을 새로 그려 반짝임을 처음부터 다시 보인다
          <AgentCardList
            key={changeCount}
            cards={cards}
            label="추천 정책 목록"
            onOpenDetail={openPolicyDetail}
            highlight={changeCount > 0}
          />
        )}
      </div>
    </aside>
  )
})

/** 배경 없이 글씨만. 대화로 좁힌 추천은 브랜드색 굵은 글씨로, 프로필 기준 시작 카드는 차분한 회색으로 */
function CaptionBadge({ cards }: { cards: AgentCard[] }) {
  const isNarrowed = cards.some((card) => card.reason !== null)
  const tone = isNarrowed ? 'text-brand-700' : 'text-slate-600'
  return (
    <span className={`font-semibold ${tone}`}>
      {`${cardsCaption(cards)} · ${cards.length}건`}
    </span>
  )
}

interface AgentCardListProps {
  cards: AgentCard[]
  label: string
  onOpenDetail: (policyId: string) => void
  className?: string
  /** 새로 바뀐 카드면 배경을 잠깐 반짝인다(동작 줄이기 설정이면 생략) */
  highlight?: boolean
}

/** 에이전트가 정한 추천 순이지만 순위 번호는 붙이지 않는다(계약 §4.8) */
export function AgentCardList({ cards, label, onOpenDetail, className = '', highlight = false }: AgentCardListProps) {
  if (cards.length === 0) return <p className="text-sm text-slate-500">지금 맞는 정책이 없어요.</p>
  return (
    <ol aria-label={label} className={`grid gap-2 ${className}`}>
      {cards.map((card) => (
        <li key={card.policy.id}>
          <AgentCardItem card={card} onOpenDetail={onOpenDetail} highlight={highlight} />
        </li>
      ))}
    </ol>
  )
}

interface AgentCardItemProps {
  card: AgentCard
  onOpenDetail: (policyId: string) => void
  highlight: boolean
}

/** 좁은 열(272px)에 맞춘 간단한 카드: 제목·분류·D-day·추천 이유·상세보기·채팅에서 물어보기. 스크랩과 기간은 상세에서 본다 */
function AgentCardItem({ card, onOpenDetail, highlight }: AgentCardItemProps) {
  const { sessionId } = useParams()
  const { policy, reason } = card
  const dday = policyDday(policy)
  return (
    <article
      aria-label={policy.title}
      className={`rounded-2xl border border-brand-100 bg-white p-3 shadow-sm ${highlight ? 'motion-safe:animate-card-flash' : ''}`}
    >
      <h4 className="line-clamp-2 text-sm font-semibold break-keep text-slate-900">{policy.title}</h4>
      <p className="mt-1 text-xs text-brand-600">
        {policyTags(policy).join(' · ')}
        {dday.label && <span className={`ml-1.5 whitespace-nowrap ${ddayClass(dday)}`}>{dday.label}</span>}
      </p>
      {/* 서버 문장은 텍스트로만 보여 준다 */}
      {reason && <p className="mt-1.5 text-xs leading-relaxed break-keep text-slate-600">{reason}</p>}
      {/* 두 버튼은 같은 알약 모양·높이로 한 줄에 둔다. 지정 실패 문구는 그 아래 줄로 내려간다 */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => onOpenDetail(policy.id)} className={COMPACT_BUTTON_CLASS}>
          상세보기
        </button>
        {/* 에이전트 창은 채팅방 안에만 있다. 누르면 이 정책을 현재 정책으로 정하고 에이전트를 닫은 뒤 입력창으로 보낸다 */}
        {sessionId && <AskInChatButton sessionId={sessionId} policyId={policy.id} title={policy.title} compact />}
      </div>
    </article>
  )
}
