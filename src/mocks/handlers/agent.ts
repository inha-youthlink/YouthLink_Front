// 추천 에이전트(계약 §4.8)와 채팅에서 이야기할 정책 지정(§4.9) mock 핸들러. 분야 → 세부 → 질문 없는 마무리 순으로 답한다
import { http, HttpResponse } from 'msw'
import type { AgentCard, AgentMessage, AgentState, Category, ChatSession, PolicySummary } from '../../api/types'
import { compareByAvailability } from '../../features/policy/model/policyOrder'
import { regionName } from '../../features/region/model/regionName'
import { CATEGORY_LABEL, EMPLOYMENT_STATUS_LABEL } from '../../features/session/model/options'
import { createUuid } from '../../shared/lib/uuid'
import { findPolicy, isClosed, kstNow, lookupSession, matchesRegion, policies, toSummary } from '../fixtures'
import { regions } from '../regions'
import { api, errorResponse, readClientId, sessionNotFound, sleep } from '../utils'

/** progress 하나마다 기다리는 시간. 실서버는 3~6초지만 테스트가 느려지지 않게 줄였다 */
const STEP_MS = 150
const MAX_CARDS = 5
const CONTENT_MAX_LENGTH = 1000
/** 이 글자가 들어 있으면 실패를 재현한다: error 이벤트 / done 없는 EOF */
export const AGENT_FAIL_ERROR = '__fail_error'
export const AGENT_FAIL_EOF = '__fail_eof'

const FIRST_QUESTION = '어떤 도움이 필요하세요?'
const CATEGORY_OPTIONS: Category[] = ['JOB', 'HOUSING', 'EDUCATION', 'WELFARE', 'PARTICIPATION']
const DETAIL_OPTIONS: Record<Category, string[]> = {
  JOB: ['취업 지원', '인턴·일경험', '창업'],
  HOUSING: ['월세 지원', '전세·보증금 대출', '청년 주택 입주'],
  EDUCATION: ['장학금', '자격증·어학', '교육비 지원'],
  WELFARE: ['저축·자산 형성', '마음 건강', '문화·여가'],
  PARTICIPATION: ['정책 참여 활동', '청년 공간', '대외활동'],
}

const encoder = new TextEncoder()

// 세션별 저장된 대화(시작 메시지 제외)와 마지막으로 보낸 카드. 카드가 null이면 아직 시작 카드
const conversations = new Map<string, { messages: AgentMessage[]; cards: AgentCard[] | null }>()
const inProgress = new Set<string>()
/** 세션별 현재 정책(§4.9). 화면에는 보이지 않아 테스트에서 확인하려고 내보낸다 */
export const currentPolicies = new Map<string, string>()

function frame(event: string, data: unknown): Uint8Array {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

function startMessage(session: ChatSession | undefined): AgentMessage {
  const profile = session?.profile
  const conditions = profile
    ? [regionName(regions, profile.region), `만 ${profile.age}세`, EMPLOYMENT_STATUS_LABEL[profile.employmentStatus]]
        .filter(Boolean)
        .join(' · ')
    : '이 대화의 프로필'
  return {
    id: 'start',
    role: 'assistant',
    content: `안녕하세요! 이 대화의 프로필(${conditions})에 맞는 정책을 찾아 드릴게요.\n몇 가지만 여쭤볼게요.`,
    question: FIRST_QUESTION,
    options: CATEGORY_OPTIONS.map((category) => CATEGORY_LABEL[category]),
    createdAt: null,
  }
}

function profilePolicies(session: ChatSession | undefined): PolicySummary[] {
  return policies
    .map(toSummary)
    .filter((p) => !isClosed(p))
    .filter((p) => !session || matchesRegion(p.id, session.profile.region))
    .sort(compareByAvailability)
}

function categoryOf(label: string): Category | undefined {
  return CATEGORY_OPTIONS.find((category) => CATEGORY_LABEL[category] === label)
}

function toCards(found: PolicySummary[], reason: (policy: PolicySummary) => string | null): AgentCard[] {
  return found.slice(0, MAX_CARDS).map((policy) => ({ policy, reason: reason(policy) }))
}

interface Reply {
  progress: string[]
  cards: AgentCard[] | null
  message: Pick<AgentMessage, 'content' | 'question' | 'options'>
}

/** 첫 답은 분야, 그다음은 세부, 그 뒤는 질문 없이 마무리한다 */
function buildReply(session: ChatSession | undefined, saved: AgentMessage[], content: string): Reply {
  const turn = saved.filter((m) => m.role === 'user').length
  const firstAnswer = turn === 0 ? content : (saved.find((m) => m.role === 'user')?.content ?? content)
  const category = categoryOf(firstAnswer)
  const pool = profilePolicies(session).filter((p) => !category || p.category === category)

  if (turn === 0) {
    const label = category ? CATEGORY_LABEL[category] : content
    return {
      progress: [`${label} 정책 찾는 중…`],
      cards: pool.length ? toCards(pool, (p) => `${label} 분야이고 지금 프로필로 신청할 수 있어요. (${p.regionLabel ?? '지역 정보 없음'})`) : null,
      message: {
        content: pool.length
          ? `${label} 쪽으로 ${Math.min(pool.length, MAX_CARDS)}개를 골라 봤어요.`
          : `${label}에 맞는 정책은 아직 찾지 못했어요.`,
        question: `${label} 중에서 어떤 게 궁금하세요?`,
        options: category ? DETAIL_OPTIONS[category] : [],
      },
    }
  }

  return {
    progress: [`'${content}' 조건으로 찾는 중…`, '추천 이유 정리하는 중…'],
    cards: pool.length ? toCards(pool, () => `'${content}'와 가장 가까운 정책이에요.`) : null,
    message: {
      content: `'${content}' 기준으로 오른쪽 카드를 다시 골랐어요.\n더 보고 싶으면 "더 보여줘"라고 말해 주세요.`,
      question: null,
      options: [],
    },
  }
}

function sseResponse(stream: ReadableStream<Uint8Array>) {
  return new HttpResponse(stream, {
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache' },
  })
}

/** 다른 사용자의 세션이면 404 응답을, 아니면 세션(mock 저장소에 없으면 undefined)을 돌려준다 */
function ownedSession(request: Request, sessionId: string): { session?: ChatSession } | Response {
  const clientId = readClientId(request)
  if (clientId instanceof Response) return clientId
  const found = lookupSession(clientId, sessionId)
  if (found.kind === 'foreign') return sessionNotFound()
  return { session: found.kind === 'owned' ? found.session : undefined }
}

function inProgressResponse() {
  return errorResponse(409, 'STREAM_IN_PROGRESS', '추천 에이전트가 답변을 만드는 중입니다.')
}

function agentStream(sessionId: string, content: string, reply: Reply) {
  const saved = conversations.get(sessionId) ?? { messages: [], cards: null }
  let cancelled = false
  inProgress.add(sessionId)

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for (const text of reply.progress) {
          await sleep(STEP_MS)
          if (cancelled) return
          controller.enqueue(frame('progress', { text }))
        }
        if (content.includes(AGENT_FAIL_ERROR)) {
          controller.enqueue(frame('error', { code: 'RAG_UPSTREAM_ERROR', message: '추천을 만들지 못했어요. (mock)' }))
          controller.close()
          return
        }
        if (content.includes(AGENT_FAIL_EOF)) {
          controller.close()
          return
        }
        await sleep(STEP_MS)
        if (cancelled) return

        // 답변이 다 만들어진 뒤 사용자 메시지·답변·카드를 함께 저장하고 보낸다(계약 §4.8)
        const now = kstNow()
        const user: AgentMessage = { id: `mock-agent-${createUuid().slice(0, 8)}`, role: 'user', content, question: null, options: [], createdAt: now }
        const answer: AgentMessage = { id: `mock-agent-${createUuid().slice(0, 8)}`, role: 'assistant', createdAt: now, ...reply.message }
        conversations.set(sessionId, { messages: [...saved.messages, user, answer], cards: reply.cards ?? saved.cards })
        if (reply.cards) controller.enqueue(frame('cards', reply.cards))
        controller.enqueue(frame('message', answer))
        controller.enqueue(frame('done', { messageId: answer.id }))
        controller.close()
      } finally {
        inProgress.delete(sessionId)
      }
    },
    cancel() {
      // 연결이 끊기면 생성을 멈추고 저장하지 않는다
      cancelled = true
      inProgress.delete(sessionId)
    },
  })
}

export const agentHandlers = [
  http.get(api('/sessions/:sessionId/agent'), ({ request, params }) => {
    const sessionId = String(params.sessionId)
    const owned = ownedSession(request, sessionId)
    if (owned instanceof Response) return owned

    const saved = conversations.get(sessionId)
    const state: AgentState = {
      messages: [startMessage(owned.session), ...(saved?.messages ?? [])],
      cards: saved?.cards ?? toCards(profilePolicies(owned.session), () => null),
    }
    return HttpResponse.json(state)
  }),

  http.delete(api('/sessions/:sessionId/agent'), ({ request, params }) => {
    const sessionId = String(params.sessionId)
    const owned = ownedSession(request, sessionId)
    if (owned instanceof Response) return owned
    if (inProgress.has(sessionId)) return inProgressResponse()
    conversations.delete(sessionId)
    return new HttpResponse(null, { status: 204 })
  }),

  http.post(api('/sessions/:sessionId/agent/messages'), async ({ request, params }) => {
    const sessionId = String(params.sessionId)
    const owned = ownedSession(request, sessionId)
    if (owned instanceof Response) return owned

    const body = (await request.json().catch(() => null)) as { content?: unknown } | null
    const content = typeof body?.content === 'string' ? body.content.trim() : ''
    if (!content || content.length > CONTENT_MAX_LENGTH) {
      return errorResponse(400, 'VALIDATION_FAILED', '입력값을 확인해 주세요.', [
        { field: 'content', reason: '1~1,000자로 입력해 주세요.' },
      ])
    }
    if (inProgress.has(sessionId)) return inProgressResponse()

    const saved = conversations.get(sessionId)?.messages ?? []
    return sseResponse(agentStream(sessionId, content, buildReply(owned.session, saved, content)))
  }),

  http.put(api('/sessions/:sessionId/current-policy'), async ({ request, params }) => {
    const sessionId = String(params.sessionId)
    const owned = ownedSession(request, sessionId)
    if (owned instanceof Response) return owned

    const body = (await request.json().catch(() => null)) as { policyId?: unknown } | null
    if (typeof body?.policyId !== 'string' || !body.policyId) {
      return errorResponse(400, 'VALIDATION_FAILED', '입력값을 확인해 주세요.', [
        { field: 'policyId', reason: '정책 ID를 확인해 주세요.' },
      ])
    }
    if (!findPolicy(body.policyId)) return errorResponse(404, 'POLICY_NOT_FOUND', '정책을 찾을 수 없습니다.')
    currentPolicies.set(sessionId, body.policyId)
    return new HttpResponse(null, { status: 204 })
  }),
]
