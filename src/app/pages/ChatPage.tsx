// /chat/:sessionId 화면: 세션과 메시지를 조회하고, 없는 세션이면 처음 화면으로 보낸다
import { useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { useMessages, useSession } from '../../features/session/api/queries'
import { ChatHeader } from '../../features/session/ui/ChatHeader'
import { showToast } from '../../shared/ui/toastStore'

// 서버 ID 형식이 정해지지 않아 허용 문자만 검사한다. '..' 같은 값이 API 경로(/sessions/{id})를 바꾸지 못하게 한다
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

function isNotFound(error: Error | null): boolean {
  return error instanceof ApiError && error.status === 404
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

  if (isNotFound(session.error) || isNotFound(messages.error)) return <SessionNotFound />
  if (session.isPending) return <p className="m-auto text-sm text-slate-400">불러오는 중…</p>
  if (session.isError) return <LoadError onRetry={() => session.refetch()} />

  return (
    <>
      <ChatHeader session={session.data} />
      {/* 메시지 목록과 입력창은 Step 4에서 붙인다 */}
      <section aria-label="대화" className="flex flex-1 items-center justify-center p-6">
        {messages.isError ? (
          <LoadError onRetry={() => messages.refetch()} />
        ) : (
          <p className="text-sm text-slate-500">궁금한 정책을 물어보세요.</p>
        )}
      </section>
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
      <button type="button" onClick={onRetry} className="mt-2 text-blue-600 underline">
        다시 시도
      </button>
    </div>
  )
}
