// 도우미의 결과: 답으로 만든 조건(세션 프로필 + 분야·검색어)으로 정책을 찾아 카드로 보여 주고, 다시 고르기와 채팅으로 넘기기를 둔다
import { useEffect, useRef } from 'react'
import { ApiError } from '../../../api/client'
import { useUiStore } from '../../../shared/ui/uiStore'
import { usePolicySearch } from '../../policy/api/queries'
import { PolicyCard } from '../../policy/ui/PolicyCard'
import { answerPath, toSearchParams, type FinderAnswer } from '../model/questions'
import { BotBubble, BUBBLE_INDENT_CLASS } from './BotBubble'

const SECONDARY_CLASS =
  'rounded-full border border-brand-200 bg-white px-3.5 py-1.5 text-sm text-brand-800 hover:bg-brand-50'
const PRIMARY_CLASS = 'rounded-full bg-brand-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-brand-700'

interface FinderResultsProps {
  answers: readonly FinderAnswer[]
  sessionId: string
  onBack: () => void
  /** 직접 적은 답으로 0건일 때. 같은 질문으로 돌아가 입력칸을 연다 */
  onRetype: () => void
  onReset: () => void
  onAskInChat: () => void
}

export function FinderResults({ answers, sessionId, onBack, onRetype, onReset, onAskInChat }: FinderResultsProps) {
  const openPolicyDetail = useUiStore((state) => state.openPolicyDetail)
  const search = usePolicySearch(toSearchParams(answers, sessionId))
  const containerRef = useRef<HTMLDivElement>(null)
  const isFreeText = answers.at(-1)?.isFreeText === true
  const items = search.data?.items ?? []
  const isEmpty = search.isSuccess && items.length === 0

  // 누른 칩이 사라져 포커스가 빠지지 않게 결과로 옮긴다(화면도 결과까지 내려간다)
  useEffect(() => {
    containerRef.current?.focus()
  }, [])

  // 결과는 답한 뒤에 늦게 와서 내용이 길어진다. 받은 뒤 아래 버튼 줄까지 보이게 내린다(jsdom에는 scrollIntoView가 없다)
  const actionsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!search.isPending) actionsRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [search.isPending])

  return (
    <div ref={containerRef} tabIndex={-1} className="space-y-3 outline-none">
      {search.isPending && <BotBubble>조건에 맞는 정책을 찾고 있어요…</BotBubble>}
      {search.isError && (
        <div role="alert" className="space-y-2">
          <BotBubble>
            {/* 네트워크 오류(TypeError)의 영문 메시지는 보여 주지 않는다 */}
            {search.error instanceof ApiError ? search.error.message : '정책을 찾지 못했어요. 다시 시도해 주세요.'}
          </BotBubble>
          <button
            type="button"
            onClick={() => search.refetch()}
            className={`${BUBBLE_INDENT_CLASS} text-sm text-brand-700 underline`}
          >
            다시 시도
          </button>
        </div>
      )}
      {search.isSuccess && (
        <BotBubble>{resultText(answerPath(answers), items.length, search.data.totalElements, isFreeText)}</BotBubble>
      )}
      {items.length > 0 && (
        <p className={`hidden text-xs text-brand-700 @lg:block ${BUBBLE_INDENT_CLASS}`}>
          오른쪽 목록에서 볼 수 있어요.
        </p>
      )}
      {/* 에이전트 창이 512px(@lg) 이상이면 오른쪽 목록이 같은 결과를 보여 주므로 여기서는 숨긴다 */}
      {items.length > 0 && (
        <ol aria-label="찾은 정책" className={`grid gap-2 @lg:hidden ${BUBBLE_INDENT_CLASS}`}>
          {items.map((policy) => (
            <li key={policy.id}>
              <PolicyCard policy={policy} onOpenDetail={openPolicyDetail} />
            </li>
          ))}
        </ol>
      )}
      {!search.isPending && (
        <div ref={actionsRef} className={`flex flex-wrap gap-2 ${BUBBLE_INDENT_CLASS}`}>
          {isEmpty && isFreeText ? (
            <button type="button" onClick={onRetype} className={SECONDARY_CLASS}>
              다르게 적기
            </button>
          ) : (
            <button type="button" onClick={onBack} className={SECONDARY_CLASS}>
              ← 이전 질문
            </button>
          )}
          <button type="button" onClick={onReset} className={SECONDARY_CLASS}>
            처음부터
          </button>
          <button type="button" onClick={onAskInChat} className={PRIMARY_CLASS}>
            채팅에서 자세히 물어보기
          </button>
        </div>
      )}
    </div>
  )
}

// 페이지 이동은 없어 첫 페이지만 보여 준다
function resultText(path: string, shown: number, total: number, isFreeText: boolean): string {
  if (shown === 0) {
    const hint = isFreeText ? '짧은 낱말로 다르게 적어 보거나' : '다른 선택지를 골라 보거나'
    return `‘${path}’ 조건으로는 정책을 찾지 못했어요.\n${hint}, 채팅에서 물어보면 더 자세히 찾아 드릴게요.`
  }
  if (total > shown) return `‘${path}’ 조건으로 정책 ${total}건을 찾았어요. 그중 ${shown}건을 보여 드려요.`
  return `‘${path}’ 조건으로 정책 ${total}건을 찾았어요.`
}
