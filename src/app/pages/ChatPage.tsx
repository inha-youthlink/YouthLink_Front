// /chat/:sessionId 화면: 세션과 메시지를 조회하고, 없는 세션이면 처음 화면으로 보낸다
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import type { Message, PolicySummary } from '../../api/types'
import { useChatStream } from '../../features/chat/hooks/useChatStream'
import { ChatInput } from '../../features/chat/ui/ChatInput'
import { MessageList } from '../../features/chat/ui/MessageList'
import { QuickActions } from '../../features/chat/ui/QuickActions'
import { latestChatPolicies, pickLiveSource, type LastActivity } from '../../features/finder/model/liveSource'
import type { FinderAnswer } from '../../features/finder/model/questions'
import { AgentLauncherButton } from '../../features/finder/ui/AgentLauncherButton'
import { RecommendAgentPanel } from '../../features/finder/ui/RecommendAgentPanel'
import { useMessages, useSession } from '../../features/session/api/queries'
import { ChatHeader } from '../../features/session/ui/ChatHeader'
import { Skeleton } from '../../shared/ui/Skeleton'
import { showToast } from '../../shared/ui/toastStore'

// 대화 영역(MessageList)과 같은 폭·여백에 자리표시를 둔다
const CONTENT_SKELETON_CLASS = 'mx-auto w-full max-w-3xl px-4 py-6 md:px-8'

// 서버 ID 형식이 정해지지 않아 허용 문자만 검사한다. '..' 같은 값이 API 경로(/sessions/{id})를 바꾸지 못하게 한다
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

/** 이 너비부터 추천 에이전트를 채팅 옆 오른쪽 절반에 둔다(Tailwind md) */
const WIDE_SCREEN_QUERY = '(min-width: 768px)'

function isNotFound(error: Error | null): boolean {
  return error instanceof ApiError && error.status === 404
}

function hasFocusInputFlag(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'focusInput' in state && state.focusInput === true
}

/** 신청 가이드 대상: 정책을 참조한 마지막 답변의 정책들(계획 Step 6) */
/** 이 채팅방 답변에 나온 정책 전부. 최근 답변 것부터, 같은 정책은 한 번만 */
function roomPolicies(messages: Message[] | undefined): PolicySummary[] {
  const byId = new Map<string, PolicySummary>()
  for (const message of (messages ?? []).toReversed()) {
    if (message.role !== 'assistant') continue
    for (const policy of message.policies ?? []) {
      if (!byId.has(policy.id)) byId.set(policy.id, policy)
    }
  }
  return [...byId.values()]
}

export function ChatPage() {
  const { sessionId = '' } = useParams()
  if (!SESSION_ID_PATTERN.test(sessionId)) return <SessionNotFound />
  // 세션을 바꾸면 하위 상태(Step 4의 스트리밍 draft 등)가 이전 세션에서 넘어오지 않도록 새로 마운트한다
  return <ChatView key={sessionId} sessionId={sessionId} />
}

function ChatView({ sessionId }: { sessionId: string }) {
  const session = useSession(sessionId)
  const messages = useMessages(sessionId)
  const chat = useChatStream(sessionId)
  const location = useLocation()
  const navigate = useNavigate()
  // 새 채팅 모달에서 막 만든 대화로 왔을 때만 입력창에 포커스를 준다(NewChatModal의 navigate state).
  // 처음 마운트할 때 한 번만 읽고 기록에서 지워, 뒤로·앞으로 이동이나 새로고침 때 다시 잡지 않게 한다
  const [shouldFocusInput] = useState(() => hasFocusInputFlag(location.state))
  const [isAgentOpen, setIsAgentOpen] = useState(false)
  // 에이전트를 닫으면 사라졌던 로고 버튼으로 포커스를 되돌린다(처음 화면에 들어올 때는 옮기지 않음)
  const [shouldFocusLauncher, setShouldFocusLauncher] = useState(false)
  // 에이전트 답은 창 안 목록의 기준이 되므로 창이 아니라 여기서 갖는다
  const [finderAnswers, setFinderAnswers] = useState<FinderAnswer[]>([])
  const [lastActivity, setLastActivity] = useState<LastActivity>('chat')
  // 답변을 받는 동안 이 화면은 프레임마다 다시 그려진다. 카드 배열은 바뀌기 전까지 같은 참조라
  // 기준이 실제로 바뀔 때만 새 객체를 만들어 오른쪽 목록(memo)이 다시 그려지지 않게 한다
  const chatPolicies = latestChatPolicies(messages.data, chat.draft?.policies)
  const liveSource = useMemo(
    () => pickLiveSource({ lastActivity, finderAnswers, chatPolicies, sessionId }),
    [lastActivity, finderAnswers, chatPolicies, sessionId],
  )
  useEffect(() => {
    if (hasFocusInputFlag(location.state)) navigate(location.pathname, { replace: true, state: null })
  }, [location, navigate])

  if (isNotFound(session.error) || isNotFound(messages.error)) return <SessionNotFound />
  if (session.isPending) return <Skeleton label="대화를 불러오는 중…" className={CONTENT_SKELETON_CLASS} />
  if (session.isError) return <LoadError onRetry={() => session.refetch()} />

  function sendChat(text: string): boolean {
    const isSent = chat.send(text)
    if (isSent) setLastActivity('chat')
    return isSent
  }

  function changeFinderAnswers(next: FinderAnswer[]) {
    setFinderAnswers(next)
    setLastActivity('finder')
  }

  function closeAgent() {
    setIsAgentOpen(false)
    setFinderAnswers([])
    setShouldFocusLauncher(true)
  }

  // md 미만은 에이전트가 채팅을 덮으므로, 채팅으로 넘기면 답변이 보이게 닫는다
  function askFromAgent(text: string): boolean {
    const isSent = sendChat(text)
    if (isSent && !window.matchMedia?.(WIDE_SCREEN_QUERY).matches) closeAgent()
    return isSent
  }

  return (
    <>
      <ChatHeader session={session.data} />
      {/* 왼쪽은 채팅, 에이전트를 열면 오른쪽 절반(md 미만은 채팅 위 전체)에 추천 에이전트 */}
      <div className="relative flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          {messages.isPending ? (
            <Skeleton lines={4} label="대화를 불러오는 중…" className={`flex-1 ${CONTENT_SKELETON_CLASS}`} />
          ) : messages.isError ? (
            <LoadError onRetry={() => messages.refetch()} />
          ) : (
            <MessageList
              messages={messages.data}
              draft={chat.draft}
              status={chat.status}
              error={chat.error}
              onRetry={chat.retry}
            />
          )}
          {/* 로고 버튼은 이 영역 바로 위 오른쪽에 떠서 입력창과 오른쪽 끝을 맞춘다 */}
          <div className="relative mx-auto w-full max-w-3xl space-y-2 px-4 pt-2 pb-4 md:px-8">
            {!isAgentOpen && (
              <AgentLauncherButton onClick={() => setIsAgentOpen(true)} autoFocus={shouldFocusLauncher} />
            )}
            <QuickActions
              sessionId={sessionId}
              hasMessages={Boolean(messages.data?.length)}
              guidePolicies={roomPolicies(messages.data)}
            />
            <ChatInput status={chat.status} onSend={sendChat} onStop={chat.stop} autoFocus={shouldFocusInput} />
          </div>
        </div>
        {isAgentOpen && (
          <RecommendAgentPanel
            session={session.data}
            answers={finderAnswers}
            onAnswersChange={changeFinderAnswers}
            liveSource={liveSource}
            onClose={closeAgent}
            onAskInChat={askFromAgent}
          />
        )}
      </div>
    </>
  )
}

function SessionNotFound() {
  const navigate = useNavigate()
  // StrictMode(개발)는 effect를 두 번 실행하므로 토스트가 겹치지 않게 한 번만 처리한다
  const handled = useRef(false)

  useEffect(() => {
    if (handled.current) return
    handled.current = true
    showToast('대화를 찾을 수 없어 처음 화면으로 이동했어요.')
    navigate('/', { replace: true })
  }, [navigate])

  return null
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="m-auto text-center text-sm text-slate-600">
      <p>대화를 불러오지 못했어요.</p>
      <button type="button" onClick={onRetry} className="mt-2 text-brand-700 underline">
        다시 시도
      </button>
    </div>
  )
}
