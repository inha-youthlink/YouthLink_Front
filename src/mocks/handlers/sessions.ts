// 세션 생성·목록·단건·메시지 이력 mock 핸들러
import { http, HttpResponse } from 'msw'
import type { ChatSession, CreateSessionRequest, Profile } from '../../api/types'
import { createUuid } from '../../shared/lib/uuid'
import { CATEGORY_LABEL, kstNow, lookupSession, store } from '../fixtures'
import { api, errorResponse, readClientId, sessionNotFound } from '../utils'

const PROFILE_FIELDS: Array<keyof Profile> = [
  'region',
  'maritalStatus',
  'age',
  'annualIncome',
  'education',
  'major',
  'employmentStatus',
  'specialField',
]

function isComplete(body: Partial<CreateSessionRequest> | null): body is CreateSessionRequest {
  // 요청 본문은 런타임 JSON이라 타입과 달리 null이나 빈 문자열이 올 수 있다
  const profile = body?.profile as Record<string, unknown> | undefined
  if (!body?.category || !profile) return false
  return PROFILE_FIELDS.every((field) => profile[field] !== undefined && profile[field] !== null && profile[field] !== '')
}

export const sessionHandlers = [
  http.post(api('/sessions'), async ({ request }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    const body = (await request.json().catch(() => null)) as Partial<CreateSessionRequest> | null
    if (!isComplete(body)) return errorResponse(400, 'VALIDATION_FAILED', '입력값을 확인해 주세요.')

    const session: ChatSession = {
      id: `mock-session-${createUuid().slice(0, 8)}`,
      title: `${body.profile.age}세 ${CATEGORY_LABEL[body.category]} 정책 상담`,
      category: body.category,
      profile: body.profile,
      createdAt: kstNow(),
    }
    store.sessions.set(session.id, { owner: clientId, session })
    store.messages.set(session.id, [])
    return HttpResponse.json(session, { status: 201 })
  }),

  http.get(api('/sessions'), ({ request }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    const sessions = [...store.sessions.values()]
      .filter((entry) => entry.owner === clientId)
      .map((entry) => entry.session)
      .reverse()
    return HttpResponse.json(sessions)
  }),

  http.get(api('/sessions/:sessionId'), ({ request, params }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    const found = lookupSession(clientId, String(params.sessionId))
    return found.kind === 'owned' ? HttpResponse.json(found.session) : sessionNotFound()
  }),

  http.get(api('/sessions/:sessionId/messages'), ({ request, params }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    const sessionId = String(params.sessionId)
    if (lookupSession(clientId, sessionId).kind !== 'owned') return sessionNotFound()
    return HttpResponse.json(store.messages.get(sessionId) ?? [])
  }),
]
