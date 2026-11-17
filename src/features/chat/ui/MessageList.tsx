// 대화 내용: 둥근 사용자·답변 말풍선(챗봇 아바타), 받는 중인 답변, 참조 정책 카드, 오류와 재시도. 맨 아래에 있으면 자동 스크롤
import { memo, useLayoutEffect, useRef } from 'react'
import Markdown, { type Components } from 'react-markdown'
import type { Message, PolicySummary } from '../../../api/types'
import { useUiStore } from '../../../shared/ui/uiStore'
import { PolicyCard } from '../../policy/ui/PolicyCard'
import type { ChatDraft, ChatStreamStatus } from '../hooks/useChatStream'

/** 바닥에서 이 정도 안쪽이면 '맨 아래를 보고 있다'고 보고 새 내용에 맞춰 내린다 */
const BOTTOM_THRESHOLD_PX = 80

// 답변 마크다운의 링크는 새 탭으로 연다. HTML은 렌더링하지 않는다(rehype-raw 금지, context-notes 보안 원칙)
const markdownComponents: Components = {
  a: ({ node: _node, ...props }) => (
    <a {...props} target="_blank" rel="noopener noreferrer" className="text-brand-700 underline" />
  ),
}

/** 답변 아바타용 챗봇 아이콘(말풍선 속 반짝임) */
function BotIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12Z" strokeLinejoin="round" />
      <circle cx="9" cy="12" r="1" fill="currentColor" />
      <circle cx="15" cy="12" r="1" fill="currentColor" />
    </svg>
  )
}

export function Avatar() {
  return (
    <div aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-brand-100 to-brand-200 text-brand-700 shadow-sm">
      <BotIcon />
    </div>
  )
}

const MARKDOWN_CLASS =
  'text-sm leading-relaxed text-slate-800 [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1.5 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5'

interface MessageListProps {
  messages: Message[]
  draft: ChatDraft | null
  status: ChatStreamStatus
  error: string | null
  onRetry: () => void
}

export function MessageList({ messages, draft, status, error, onRetry }: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const isAtBottom = useRef(true)
  const lastMessage = messages[messages.length - 1]

  function handleScroll() {
    const el = scrollRef.current
    if (!el) return
    isAtBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < BOTTOM_THRESHOLD_PX
  }

  // 방금 보낸 질문은 위로 올려 둔 상태여도 보이도록 맨 아래로 내린다
  useLayoutEffect(() => {
    if (lastMessage?.role === 'user') isAtBottom.current = true
  }, [lastMessage])

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el && isAtBottom.current) el.scrollTop = el.scrollHeight
  }, [messages, draft, status])

  const isEmpty = messages.length === 0 && !draft

  return (
    <div ref={scrollRef} onScroll={handleScroll} className="min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-8">
      {isEmpty && (
        <div className="mt-16 flex flex-col items-center gap-3">
          <div aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-brand-100 text-brand-700">
            <BotIcon />
          </div>
          <p className="text-center text-sm text-slate-500">궁금한 정책을 물어보세요.</p>
        </div>
      )}
      {/* 라이브 영역은 내용보다 먼저 DOM에 있어야 첫 질문·답변도 읽힌다. 받는 동안에는 토큰 조각마다 읽지 않게 busy로 둔다 */}
      <div
        role="log"
        aria-label="대화 내용"
        aria-busy={status === 'streaming' || undefined}
        className="mx-auto flex max-w-3xl flex-col gap-6"
      >
        {messages.map((message) =>
          message.role === 'user' ? (
            <UserBubble key={message.id} content={message.content} />
          ) : (
            <AssistantMessage key={message.id} content={message.content} policies={message.policies} />
          ),
        )}
        {draft && (
          <AssistantMessage
            content={draft.content}
            policies={draft.policies}
            isStreaming={status === 'streaming'}
          />
        )}
        {status === 'error' && error && (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {/* 서버 메시지는 텍스트로만 보여 준다 */}
            <p>{error}</p>
            <button type="button" onClick={onRetry} className="mt-1 font-medium underline">
              다시 시도
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export function UserBubble({ content }: { content: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] rounded-[1.75rem] rounded-br-lg bg-linear-to-br from-brand-600 to-brand-700 px-5 py-3 text-sm break-words whitespace-pre-wrap text-white shadow-sm shadow-brand-200">
        {content}
      </p>
    </div>
  )
}

interface AssistantMessageProps {
  content: string
  policies: PolicySummary[] | null
  isStreaming?: boolean
}

// 받는 중에는 draft가 프레임마다 바뀌어 목록 전체가 다시 렌더링되므로, 이전 답변의 마크다운은 다시 파싱하지 않게 memo한다
const AssistantMessage = memo(function AssistantMessage({
  content,
  policies,
  isStreaming = false,
}: AssistantMessageProps) {
  const openPolicyDetail = useUiStore((state) => state.openPolicyDetail)
  return (
    <div className="flex max-w-full items-start gap-3">
      <Avatar />
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-sm font-semibold text-slate-900">YouthLink</p>
        <div className="rounded-[1.75rem] rounded-tl-lg border border-brand-100 bg-white px-5 py-4 shadow-sm shadow-brand-100">
          {content ? (
            <div className={MARKDOWN_CLASS}>
              {/* 이미지는 렌더링하지 않는다. 답변에 심긴 이미지 URL은 클릭 없이 요청되어 대화·프로필을 밖으로 보낼 수 있다 */}
              <Markdown components={markdownComponents} disallowedElements={['img']} unwrapDisallowed>
                {content}
              </Markdown>
            </div>
          ) : (
            isStreaming && <p className="text-sm text-slate-400">답변을 준비하고 있어요…</p>
          )}
        </div>
        {/* 카드 순서 = 본문이 소개한 순서라 번호 목록으로 둔다. 번호는 답변마다 1부터(계약 §5.3) */}
        {policies && policies.length > 0 && (
          <ol aria-label="참조 정책" className="mt-3 grid max-w-xl gap-2">
            {policies.map((policy, index) => (
              <li key={policy.id}>
                <PolicyCard policy={policy} onOpenDetail={openPolicyDetail} badgeNumber={index + 1} />
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
})
