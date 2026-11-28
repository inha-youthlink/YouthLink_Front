// 정책 추천 에이전트 창: 채팅 화면 오른쪽 절반(md 미만은 전체)에 열려 서버 대화를 이어 보여 주고, 창 안 오른쪽 열에 에이전트 카드를 보여 준다
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ApiError } from '../../../api/client'
import type { AgentCard, AgentMessage } from '../../../api/types'
import { CloseIcon } from '../../../shared/ui/icons'
import { Skeleton } from '../../../shared/ui/Skeleton'
import { Spinner } from '../../../shared/ui/Spinner'
import { useUiStore } from '../../../shared/ui/uiStore'
import { UserBubble } from '../../chat/ui/MessageList'
import { useAgentConversation } from '../hooks/useAgentConversation'
import { useTypewriter } from '../hooks/useTypewriter'
import { AgentOptions } from './AgentOptions'
import { BotBubble, BUBBLE_INDENT_CLASS } from './BotBubble'
import { AgentCardList, LivePolicyPanel } from './LivePolicyPanel'

/** 채팅이 이해하지 못한 질문에 서버가 이 이름으로 안내한다(계약 §0) */
export const AGENT_NAME = '정책 추천 에이전트'

function displayError(error: unknown, fallback: string): string {
  // 네트워크 오류(TypeError)의 영문 메시지는 보여 주지 않는다
  return error instanceof ApiError ? error.message : fallback
}

interface RecommendAgentPanelProps {
  sessionId: string
  /** 닫아도 대화는 서버에 남아 다시 열면 이어서 보여 준다 */
  onClose: () => void
}

export function RecommendAgentPanel({ sessionId, onClose }: RecommendAgentPanelProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLElement>(null)
  const agent = useAgentConversation(sessionId)

  // 로고 버튼은 열리면 사라지므로 창으로 포커스를 옮긴다. 모달이 아니라 가두지는 않는다
  useEffect(() => {
    panelRef.current?.focus()
  }, [])

  return (
    // @container: 창 너비(화면에 따라 256~600px쯤)에 맞춰 대화 | 목록 나란히 또는 대화만으로 바꾼다
    <section
      ref={panelRef}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="@container absolute inset-0 z-30 flex flex-col bg-white outline-none md:static md:z-auto md:w-1/2 md:shrink-0 md:border-l md:border-brand-100 md:bg-white/70 md:backdrop-blur"
    >
      <div className="flex items-center gap-3 border-b border-brand-100 px-4 py-3">
        <img src="/apple-touch-icon.png" alt="" className="size-9 rounded-full bg-white ring-1 ring-brand-200" />
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-sm font-semibold text-slate-900">
            {AGENT_NAME}
          </h2>
          <p className="truncate text-xs text-slate-500">먼저 여쭤보고 맞는 정책을 찾아 드려요</p>
        </div>
        <button
          type="button"
          onClick={() => agent.reset()}
          // 답을 만드는 중이면 서버가 409로 거절하므로 미리 막는다
          disabled={agent.status === 'sending' || agent.isResetting || !agent.query.isSuccess}
          className="shrink-0 rounded-full border border-brand-200 bg-white px-3 py-1 text-xs text-brand-800 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          새로 시작
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label={`${AGENT_NAME} 닫기`}
          className="rounded-xl p-1 text-slate-500 hover:bg-brand-50 hover:text-brand-700"
        >
          <CloseIcon />
        </button>
      </div>
      <div className="flex min-h-0 flex-1">
        <AgentConversation agent={agent} />
        <LivePolicyPanel
          cards={agent.cards}
          isPending={agent.query.isPending}
          isError={agent.query.isError}
          isSearching={agent.status === 'sending' && !agent.hasNewCards}
        />
      </div>
    </section>
  )
}

function AgentConversation({ agent }: { agent: ReturnType<typeof useAgentConversation> }) {
  const { query, messages, cards, status, progress, error } = agent
  const openPolicyDetail = useUiStore((state) => state.openPolicyDetail)
  // 열자마자 칩으로 포커스를 옮기지 않는다. 사용자가 창 안에서 보낸 뒤부터 새 질문으로 옮긴다
  const [hasInteracted, setHasInteracted] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const lastMessage = messages.at(-1)
  const lastAssistantId = messages.findLast((m) => m.role === 'assistant')?.id
  const isBusy = status === 'sending' || agent.isResetting

  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [])

  // 보내거나 답을 받을 때마다 새 말풍선이 보이게 맨 아래로 내린다
  useLayoutEffect(scrollToBottom, [scrollToBottom, messages.length, progress, status])

  function answer(content: string) {
    if (!agent.send(content)) return
    setHasInteracted(true)
    // 누른 칩이 사라져 포커스가 빠지지 않게 대화 영역으로 옮긴다
    scrollRef.current?.focus()
  }

  return (
    <div ref={scrollRef} tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-5 outline-none">
      {query.isPending ? (
        <Skeleton lines={3} label="대화를 불러오는 중…" />
      ) : query.isError ? (
        <div role="alert" className="space-y-2">
          <BotBubble>{displayError(query.error, '대화를 불러오지 못했어요.')}</BotBubble>
          <button
            type="button"
            onClick={() => query.refetch()}
            className={`${BUBBLE_INDENT_CLASS} text-sm text-brand-700 underline`}
          >
            다시 시도
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div role="log" aria-label="에이전트 대화" className="flex flex-col gap-4">
            {messages.map((message) =>
              message.role === 'user' ? (
                <UserBubble key={message.id} content={message.content} />
              ) : (
                <AgentTurn
                  key={message.id}
                  message={message}
                  // 좁은 창에서는 오른쪽 목록 대신 마지막 답 아래에 카드를 둔다
                  cards={message.id === lastAssistantId ? cards : null}
                  animate={message.id === agent.freshReplyId}
                  onTyped={scrollToBottom}
                  // 칩은 마지막 답이고 답을 기다리지 않을 때만
                  showOptions={message === lastMessage && status === 'idle'}
                  autoFocus={hasInteracted}
                  disabled={isBusy}
                  onAnswer={answer}
                  onOpenDetail={openPolicyDetail}
                />
              ),
            )}
          </div>
          {/* 라이브 영역은 미리 두어야 첫 진행 문구도 읽힌다 */}
          <div role="status">
            {status === 'sending' && (
              <BotBubble>
                <span className="inline-flex items-center gap-2">
                  <Spinner className="text-brand-600" />
                  {progress ?? '답변을 준비하는 중…'}
                </span>
              </BotBubble>
            )}
          </div>
          {status === 'error' && error && (
            <div role="alert" className="space-y-2">
              {/* 서버 메시지는 텍스트로만 보여 준다 */}
              <BotBubble>{error}</BotBubble>
              <button
                type="button"
                onClick={agent.retry}
                className={`${BUBBLE_INDENT_CLASS} text-sm font-medium text-brand-700 underline`}
              >
                다시 보내기
              </button>
            </div>
          )}
          {agent.resetError && (
            <p role="alert" className={`${BUBBLE_INDENT_CLASS} text-sm text-red-600`}>
              {displayError(agent.resetError, '새로 시작하지 못했어요. 다시 눌러 주세요.')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

interface AgentTurnProps {
  message: AgentMessage
  cards: AgentCard[] | null
  /** 이 창에서 방금 받은 답이면 타자 효과로 보인다 */
  animate: boolean
  showOptions: boolean
  autoFocus: boolean
  disabled: boolean
  onAnswer: (content: string) => void
  onOpenDetail: (policyId: string) => void
  onTyped: () => void
}

/** 에이전트 답 하나: 안내 문장 말풍선과 질문 말풍선을 따로 그린다(마크다운 아님).
 * 방금 받은 답은 한 글자씩 보이고, 다 나온 뒤에 카드·질문·칩을 붙인다 */
function AgentTurn({
  message,
  cards,
  animate,
  showOptions,
  autoFocus,
  disabled,
  onAnswer,
  onOpenDetail,
  onTyped,
}: AgentTurnProps) {
  const typed = useTypewriter(message.content, animate)
  const { isDone } = typed

  // 다 나오면 붙는 질문·칩이 보이게 대화를 내린다
  useEffect(() => {
    if (isDone) onTyped()
  }, [isDone, onTyped])

  if (!isDone) {
    return (
      <BotBubble>
        {/* 화면 읽기 프로그램은 한 글자씩이 아니라 문장 전체를 한 번 읽는다 */}
        <span className="sr-only">{message.content}</span>
        <span aria-hidden="true">{typed.shown}</span>
      </BotBubble>
    )
  }

  return (
    <>
      <BotBubble>{message.content}</BotBubble>
      {cards && cards.length > 0 && (
        <AgentCardList
          cards={cards}
          label="추천 정책"
          onOpenDetail={onOpenDetail}
          className={`@lg:hidden ${BUBBLE_INDENT_CLASS}`}
        />
      )}
      {showOptions ? (
        <AgentOptions
          question={message.question}
          options={message.options}
          onAnswer={onAnswer}
          autoFocus={autoFocus}
          disabled={disabled}
        />
      ) : (
        message.question && <BotBubble>{message.question}</BotBubble>
      )}
    </>
  )
}
