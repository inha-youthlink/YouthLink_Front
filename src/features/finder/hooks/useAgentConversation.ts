// 추천 에이전트 대화 훅: 서버 대화 조회, 답하기 SSE(사용자 말풍선 먼저 그리기·진행 문구·카드 교체), 끊기면 저장 확인 뒤 다시 보내기, 새로 시작
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../../api/client'
import { getAgent, resetAgent } from '../../../api/endpoints/agent'
import { streamAgent, StreamIncompleteError } from '../../../api/sse'
import type { AgentCard, AgentMessage, AgentState } from '../../../api/types'
import { createUuid } from '../../../shared/lib/uuid'

export const agentKeys = {
  state: (sessionId: string) => ['agent', sessionId] as const,
}

export type AgentStatus = 'idle' | 'sending' | 'error'

/** 보낸 뒤 아직 서버 대화(캐시)에 들어가지 않은 것. 사용자 메시지는 응답에 오지 않아 화면에서 먼저 만든다 */
interface PendingTurn {
  user: AgentMessage
  reply: AgentMessage | null
  cards: AgentCard[] | null
}

const FALLBACK_ERROR = '답변을 받지 못했어요. 다시 보내 주세요.'
const CHECKING_TEXT = '답변이 저장됐는지 확인하는 중…'

function errorMessage(error: unknown): string {
  return error instanceof ApiError || error instanceof StreamIncompleteError ? error.message : FALLBACK_ERROR
}

/** 저장됐는지 모를 때: 다시 받은 대화가 늘었고 끝이 방금 보낸 말과 그 답이면 저장된 것이다(서버는 둘을 함께 저장한다) */
function isSaved(state: AgentState, baseCount: number, content: string): boolean {
  const user = state.messages.at(-2)
  const reply = state.messages.at(-1)
  return (
    state.messages.length >= baseCount + 2 &&
    user?.role === 'user' &&
    user.content === content &&
    reply?.role === 'assistant'
  )
}

export function useAgentConversation(sessionId: string) {
  const queryClient = useQueryClient()
  // 열 때마다 GET으로 이어 받는다. 답을 받는 중에 창 포커스로 다시 받아 대화가 겹치지 않게 자동 재조회는 끈다
  const query = useQuery({
    queryKey: agentKeys.state(sessionId),
    queryFn: () => getAgent(sessionId),
    refetchOnWindowFocus: false,
  })
  const [status, setStatus] = useState<AgentStatus>('idle')
  const [pending, setPending] = useState<PendingTurn | null>(null)
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // 이 창에서 방금 받은 답. 화면은 이 답만 타자 효과로 보이고, 다시 열어 불러온 지난 답은 바로 보인다
  const [freshReplyId, setFreshReplyId] = useState<string | null>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const lastUserRef = useRef<AgentMessage | null>(null)

  // 창을 닫거나 화면을 떠나면 받던 답을 끊는다. 서버는 끊기면 저장하지 않는다
  useEffect(() => () => controllerRef.current?.abort(), [])

  const finish = useCallback(() => {
    setPending(null)
    setProgress(null)
    setError(null)
    setStatus('idle')
  }, [])

  const run = useCallback(
    async (user: AgentMessage) => {
      const queryKey = agentKeys.state(sessionId)
      const controller = new AbortController()
      controllerRef.current = controller
      lastUserRef.current = user
      const baseCount = queryClient.getQueryData<AgentState>(queryKey)?.messages.length ?? 0
      let turn: PendingTurn = { user, reply: null, cards: null }
      setPending(turn)
      setProgress(null)
      setError(null)
      setStatus('sending')

      const fail = (message: string) => {
        controllerRef.current = null
        setProgress(null)
        setError(message)
        setStatus('error')
      }

      try {
        // 진행 중인 조회가 끝나면서 보낸 말과 겹치지 않게 먼저 멈춘다
        await queryClient.cancelQueries({ queryKey })
        for await (const event of streamAgent(sessionId, user.content, { signal: controller.signal })) {
          if (event.type === 'progress') {
            setProgress(event.text)
          } else if (event.type === 'cards') {
            turn = { ...turn, cards: event.cards }
            setPending(turn)
          } else if (event.type === 'message') {
            turn = { ...turn, reply: event.message }
            setPending(turn)
            setFreshReplyId(event.message.id)
          } else if (event.type === 'done') {
            const { reply, cards } = turn
            if (reply) {
              // 다시 열었을 때 GET 전에도 대화가 보이게 서버가 저장한 모양대로 캐시에 붙인다
              queryClient.setQueryData<AgentState>(queryKey, (old) =>
                !old || old.messages.some((m) => m.id === reply.id)
                  ? old
                  : { messages: [...old.messages, user, reply], cards: cards ?? old.cards },
              )
            } else {
              void queryClient.invalidateQueries({ queryKey })
            }
            controllerRef.current = null
            finish()
          } else {
            // 생성 중 실패: 서버는 아무것도 저장하지 않았다. 카드는 그대로 두고 같은 말로 다시 보내게 한다
            fail(event.message)
          }
        }
      } catch (caught) {
        if (controller.signal.aborted) {
          void queryClient.invalidateQueries({ queryKey })
          return
        }
        // 스트림 시작 전 JSON 오류(400·409·429 등)는 저장되지 않았다
        if (caught instanceof ApiError && caught.status !== 200) {
          fail(caught.message)
          return
        }
        // 끝(done·error) 없이 끊기면 저장됐는지 알 수 없어, 다시 받아 확인한 뒤에만 다시 보내기를 둔다(중복 저장 방지)
        setProgress(CHECKING_TEXT)
        const refreshed = await queryClient
          .fetchQuery({ queryKey, queryFn: () => getAgent(sessionId), staleTime: 0 })
          .catch(() => null)
        if (refreshed && isSaved(refreshed, baseCount, user.content)) {
          controllerRef.current = null
          finish()
          return
        }
        fail(errorMessage(caught))
      } finally {
        if (controllerRef.current === controller) controllerRef.current = null
      }
    },
    [finish, queryClient, sessionId],
  )

  /** 보낼 수 있으면 true. 빈 말이거나, 대화를 아직 받지 못했거나, 답을 받는 중이면 false */
  const send = useCallback(
    (content: string): boolean => {
      const text = content.trim()
      if (!text || controllerRef.current) return false
      if (queryClient.getQueryState(agentKeys.state(sessionId))?.status !== 'success') return false
      void run({
        id: `local-${createUuid()}`,
        role: 'user',
        content: text,
        question: null,
        options: [],
        createdAt: new Date().toISOString(),
      })
      return true
    },
    [queryClient, run, sessionId],
  )

  /** 실패한 말을 그대로 다시 보낸다. 사용자 말풍선은 이미 있어 다시 붙이지 않는다 */
  const retry = useCallback(() => {
    const user = lastUserRef.current
    if (!user || controllerRef.current) return
    void run(user)
  }, [run])

  const reset = useMutation({
    mutationFn: () => resetAgent(sessionId),
    onSuccess: () => {
      lastUserRef.current = null
      finish()
      return queryClient.invalidateQueries({ queryKey: agentKeys.state(sessionId) })
    },
  })

  const messages: AgentMessage[] = query.data
    ? [...query.data.messages, ...(pending ? [pending.user] : []), ...(pending?.reply ? [pending.reply] : [])]
    : []
  const cards: AgentCard[] = pending?.cards ?? query.data?.cards ?? []

  return {
    query,
    messages,
    cards,
    status,
    progress,
    error,
    freshReplyId,
    /** 답을 받는 중에 새 카드가 먼저 도착했는지(그러면 목록은 더 기다리지 않는다) */
    hasNewCards: pending?.cards != null,
    send,
    retry,
    reset: reset.mutate,
    isResetting: reset.isPending,
    resetError: reset.error,
  }
}
