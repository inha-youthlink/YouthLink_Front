// 채팅 SSE 스트림 훅: 사용자 메시지 낙관적 추가, 토큰 draft, 완료 시 캐시 반영, 재시도와 중단
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../../api/client'
import { streamChat, StreamIncompleteError } from '../../../api/sse'
import type { ChatRequest, Message, PolicySummary } from '../../../api/types'
import { createUuid } from '../../../shared/lib/uuid'
import { refreshNewSessionTitle, sessionKeys } from '../../session/api/queries'

export type ChatStreamStatus = 'idle' | 'streaming' | 'error'

/** 받는 중인(또는 실패로 멈춘) assistant 답변. 완료되면 메시지 캐시로 옮기고 비운다 */
export interface ChatDraft {
  content: string
  policies: PolicySummary[] | null
}

const FALLBACK_ERROR = '답변을 받지 못했어요. 다시 시도해 주세요.'
/** 답변 하나의 최대 글자 수. 오작동하는 서버·프록시가 끝없이 보내도 탭이 멈추지 않게 한다(이벤트 하나 상한은 sse.ts) */
export const MAX_DRAFT_CHARS = 200_000

function errorMessage(error: unknown): string {
  return error instanceof ApiError || error instanceof StreamIncompleteError ? error.message : FALLBACK_ERROR
}

// 토큰마다 렌더링하지 않고 화면 갱신 주기에 맞춰 묶는다(rAF가 없는 환경은 타이머로 대신한다)
function scheduleFrame(callback: () => void): void {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(callback)
  else setTimeout(callback, 16)
}

export function useChatStream(sessionId: string) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<ChatStreamStatus>('idle')
  const [draft, setDraft] = useState<ChatDraft | null>(null)
  const [error, setError] = useState<string | null>(null)

  // 스트림 루프가 최신 값을 동기로 읽고 쓰도록 state와 별도로 둔다
  const draftRef = useRef<ChatDraft | null>(null)
  const isFrameScheduled = useRef(false)
  const controllerRef = useRef<AbortController | null>(null)
  const lastRequestRef = useRef<ChatRequest | null>(null)

  // 언마운트(세션 전환 포함, ChatPage가 key로 다시 마운트)하면 스트림을 끊는다
  useEffect(() => () => controllerRef.current?.abort(), [])

  const appendMessage = useCallback(
    (message: Message) => {
      queryClient.setQueryData<Message[]>(sessionKeys.messages(sessionId), (old = []) =>
        // 완료된 답변을 재전송받은 경우(멱등 재시도) 같은 id가 이미 있을 수 있다
        old.some((m) => m.id === message.id) ? old : [...old, message],
      )
    },
    [queryClient, sessionId],
  )

  const run = useCallback(
    async (request: ChatRequest, userMessage?: Message) => {
      const controller = new AbortController()
      controllerRef.current = controller
      lastRequestRef.current = request
      draftRef.current = { content: '', policies: null }
      setDraft(draftRef.current)
      setError(null)
      setStatus('streaming')

      const flush = () => {
        isFrameScheduled.current = false
        setDraft(draftRef.current && { ...draftRef.current })
      }
      const updateDraft = (next: ChatDraft) => {
        draftRef.current = next
        if (isFrameScheduled.current) return
        isFrameScheduled.current = true
        scheduleFrame(flush)
      }

      try {
        // 진행 중인 이력 조회가 끝나면서 방금 붙인 메시지를 덮어쓰지 않게 먼저 멈춘다
        await queryClient.cancelQueries({ queryKey: sessionKeys.messages(sessionId) })
        if (userMessage) appendMessage(userMessage)

        for await (const event of streamChat(sessionId, request, { signal: controller.signal })) {
          const current = draftRef.current ?? { content: '', policies: null }
          if (event.type === 'token') {
            const content = current.content + event.text
            if (content.length > MAX_DRAFT_CHARS) {
              throw new ApiError(200, 'STREAM_TOO_LARGE', '답변이 너무 길어 받지 못했습니다.')
            }
            updateDraft({ ...current, content })
          } else if (event.type === 'policies') {
            updateDraft({ ...current, policies: event.policies })
          } else if (event.type === 'done') {
            // 서버 저장이 늦을 수 있어 바로 invalidate하지 않고 받은 내용을 그대로 붙인다
            appendMessage({
              id: event.messageId,
              clientMessageId: null,
              role: 'assistant',
              content: current.content,
              policies: current.policies,
              createdAt: new Date().toISOString(),
            })
            // 첫 질문이면 서버가 제목을 질문으로 바꿨으므로 상단 제목과 사이드바 목록을 맞춘다
            refreshNewSessionTitle(queryClient, sessionId)
            draftRef.current = null
            // 보내기 버튼이 다시 보이는 즉시 보낼 수 있게, 스트림 정리(finally)를 기다리지 않고 비운다
            controllerRef.current = null
            setDraft(null)
            setStatus('idle')
          } else {
            // 서버 message는 텍스트로만 보여 준다(마크다운·HTML로 렌더링하지 않음)
            controllerRef.current = null
            setDraft({ ...current })
            setError(event.message)
            setStatus('error')
          }
        }
      } catch (caught) {
        if (controller.signal.aborted) {
          // 사용자가 멈췄거나 화면을 떠났다. 서버는 사용자 메시지만 저장하므로 이력을 서버 기준으로 맞춘다
          draftRef.current = null
          setDraft(null)
          setStatus('idle')
          void queryClient.invalidateQueries({ queryKey: sessionKeys.messages(sessionId) })
          return
        }
        setDraft(draftRef.current && { ...draftRef.current })
        setError(errorMessage(caught))
        setStatus('error')
      } finally {
        if (controllerRef.current === controller) controllerRef.current = null
      }
    },
    [appendMessage, queryClient, sessionId],
  )

  /** 보낼 수 있으면 true. 빈 문자열이거나 답변을 받는 중이면 무시하고 false */
  const send = useCallback(
    (content: string): boolean => {
      const text = content.trim()
      if (!text || controllerRef.current) return false
      // 이력을 아직 받지 못했으면 보내지 않는다. 보내기 직전의 cancelQueries가 첫 조회를 취소해 기존 이력이 캐시에서 사라진다
      if (queryClient.getQueryState(sessionKeys.messages(sessionId))?.status !== 'success') return false
      const request: ChatRequest = { clientMessageId: createUuid(), content: text }
      void run(request, {
        id: `local-${request.clientMessageId}`,
        clientMessageId: request.clientMessageId,
        role: 'user',
        content: text,
        policies: null,
        createdAt: new Date().toISOString(),
      })
      return true
    },
    [queryClient, run, sessionId],
  )

  /** 마지막 요청을 같은 clientMessageId와 본문으로 다시 보낸다. 사용자 말풍선은 다시 붙이지 않는다 */
  const retry = useCallback(() => {
    const request = lastRequestRef.current
    if (!request || controllerRef.current) return
    void run(request)
  }, [run])

  const stop = useCallback(() => {
    controllerRef.current?.abort()
  }, [])

  return { status, draft, error, send, retry, stop }
}
