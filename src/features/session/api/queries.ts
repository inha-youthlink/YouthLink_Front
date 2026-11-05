// 세션·메시지 서버 상태를 다루는 TanStack Query 키와 훅
import { useMutation, useQuery, useQueryClient, type Query, type QueryClient } from '@tanstack/react-query'
import { getClientId } from '../../../api/clientId'
import { createSession, getSession, listMessages, listSessions } from '../../../api/endpoints/sessions'
import type { ChatSession, Message } from '../../../api/types'

/** 첫 질문 전 세션 제목(계약 §4.1). 첫 질문을 받으면 서버가 질문으로 바꾼다 */
export const NEW_SESSION_TITLE = '새 대화'

/**
 * 답변을 받은 뒤 제목이 아직 "새 대화"면 목록과 단건을 다시 받아 서버가 정한 제목으로 맞춘다.
 * 이미 제목이 정해진 대화는 다시 받지 않는다(답변마다 요청이 늘지 않게)
 */
export function refreshNewSessionTitle(queryClient: QueryClient, sessionId: string) {
  const session = queryClient.getQueryData<ChatSession>(sessionKeys.detail(sessionId))
  if (session?.title !== NEW_SESSION_TITLE) return
  void queryClient.invalidateQueries({ queryKey: sessionKeys.detail(sessionId) })
  void queryClient.invalidateQueries({ queryKey: sessionKeys.list })
}

export const sessionKeys = {
  list: ['sessions'] as const,
  detail: (sessionId: string) => ['session', sessionId] as const,
  messages: (sessionId: string) => ['messages', sessionId] as const,
}

const SESSION_SCOPED_ROOTS: ReadonlySet<unknown> = new Set(['session', 'messages'])

/** 특정 세션에 묶인 쿼리인지. ID를 초기화하면 이 쿼리들은 다시 조회하지 않고 버린다 */
export function isSessionScoped(query: Query): boolean {
  return SESSION_SCOPED_ROOTS.has(query.queryKey[0])
}

export function useSessions() {
  return useQuery({ queryKey: sessionKeys.list, queryFn: listSessions })
}

export function useSession(sessionId: string) {
  return useQuery({ queryKey: sessionKeys.detail(sessionId), queryFn: () => getSession(sessionId) })
}

export function useMessages(sessionId: string) {
  return useQuery({
    queryKey: sessionKeys.messages(sessionId),
    queryFn: () => listMessages(sessionId),
    // 스트리밍 중 받은 답변을 캐시에 직접 붙이므로(Step 4) 자동 재조회로 덮어쓰지 않는다
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
}

export function useCreateSession() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: createSession,
    onMutate: () => ({ clientId: getClientId() }),
    onSuccess: (session, _request, context) => {
      // 요청 중에 익명 ID를 초기화했다면 이전 ID의 세션을 캐시에 다시 넣지 않는다
      if (context?.clientId !== getClientId()) return
      // 이동한 채팅 화면이 로딩 없이 바로 그려지도록 단건과 빈 메시지 목록을 넣어 둔다
      queryClient.setQueryData(sessionKeys.detail(session.id), session)
      queryClient.setQueryData<Message[]>(sessionKeys.messages(session.id), [])
      return queryClient.invalidateQueries({ queryKey: sessionKeys.list })
    },
  })
}
