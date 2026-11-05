// 채팅 SSE mock 핸들러: policies를 먼저 보내고 토큰을 30ms 간격으로 흘린 뒤 done으로 끝낸다(계약 §5.2)
import { http, HttpResponse } from 'msw'
import type { ChatRequest, ChatSession, Message, PolicySummary } from '../../api/types'
import { createUuid } from '../../shared/lib/uuid'
import { compareByAvailability } from '../../features/policy/model/policyOrder'
import { isClosed, kstNow, lookupSession, matchesRegion, policies, store, toSummary } from '../fixtures'
import { api, errorResponse, readClientId, sessionNotFound, sleep } from '../utils'

const TOKEN_INTERVAL_MS = 30
const FAIL_AFTER_TOKENS = 3
/** 개수를 말하지 않은 질문의 카드 수(계약 §5.3 "보통 3개 안팎") */
const DEFAULT_CARD_COUNT = 3

/** 본문에 __fail을 넣으면 실패 시나리오를 재현한다: error 이벤트 / done 없는 EOF */
type MockChatRequest = ChatRequest & { __fail?: 'error' | 'eof' }

const encoder = new TextEncoder()

// 멱등 키(sessionId:clientMessageId)별 생성 중 여부와 완료된 답변
const inProgress = new Set<string>()
const answers = new Map<string, Message>()

function frame(event: string, data: unknown): Uint8Array {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

const TITLE_MAX_CHARS = 30

/** 계약 §3.1: 첫 질문의 공백을 정리해 30자까지, 넘으면 "…" */
function titleFromQuestion(content: string): string {
  const normalized = content.trim().replace(/\s+/g, ' ')
  return normalized.length > TITLE_MAX_CHARS ? `${normalized.slice(0, TITLE_MAX_CHARS)}…` : normalized
}

/** 세션의 첫 질문이면 제목을 질문으로 바꾼다. mock 저장소에 없는 세션(실서버가 만든 세션)은 건드리지 않는다 */
function titleSessionOnFirstQuestion(sessionId: string, history: Message[], content: string) {
  const entry = store.sessions.get(sessionId)
  if (!entry || history.some((m) => m.role === 'user')) return
  store.sessions.set(sessionId, { ...entry, session: { ...entry.session, title: titleFromQuestion(content) } })
}

function pickPolicies(session: ChatSession | undefined): PolicySummary[] {
  // 분야는 세션이 아니라 질문마다 서버가 판단한다(계약 §4.1). mock은 분야로 거르지 않는다
  return policies
    .map(toSummary)
    .filter((p) => !isClosed(p))
    .filter((p) => !session || matchesRegion(p.id, session.profile.region))
    .sort(compareByAvailability)
    .slice(0, DEFAULT_CARD_COUNT)
}

function buildAnswer(question: string, found: PolicySummary[]): string {
  const quoted = question.length > 30 ? `${question.slice(0, 30)}…` : question
  if (found.length === 0) {
    return `"${quoted}"에 맞는 정책을 찾지 못했어요. 조건을 바꿔 다시 물어봐 주세요.\n\n_(mock 응답)_`
  }
  // 번호는 카드 배지(배열 위치 + 1)와 같다(계약 §5.3)
  const lines = found.map(
    (p, index) => `${index + 1}. **${p.title}**: ${p.applyEnd ? `${p.applyEnd}까지 신청` : '기간 정보는 카드에서 확인해 주세요'}`,
  )
  return [
    `"${quoted}"에 대해 신청할 수 있는 정책을 찾아봤어요.`,
    '',
    ...lines,
    '',
    '자세한 내용은 아래 카드에서 확인해 주세요. _(mock 응답)_',
  ].join('\n')
}

export const chatHandlers = [
  http.post(api('/sessions/:sessionId/chat'), async ({ request, params }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    const sessionId = String(params.sessionId)
    const found = lookupSession(clientId, sessionId)
    if (found.kind === 'foreign') return sessionNotFound()

    const body = (await request.json().catch(() => null)) as MockChatRequest | null
    if (!body?.clientMessageId || !body.content?.trim()) {
      return errorResponse(400, 'VALIDATION_FAILED', '메시지를 입력해 주세요.')
    }

    // 멱등 처리(계약 §5.3): 키는 sessionId + clientMessageId
    const key = `${sessionId}:${body.clientMessageId}`
    const history = store.messages.get(sessionId) ?? []
    store.messages.set(sessionId, history)
    const existing = history.find((m) => m.clientMessageId === body.clientMessageId)

    if (existing && existing.content !== body.content) {
      return errorResponse(409, 'IDEMPOTENCY_CONFLICT', '같은 메시지 ID로 다른 내용을 보낼 수 없습니다.')
    }
    if (inProgress.has(key)) {
      return errorResponse(409, 'STREAM_IN_PROGRESS', '이전 질문에 대한 답변을 만드는 중입니다.')
    }
    const answered = answers.get(key)
    if (answered) return sseResponse(replay(answered))

    if (!existing) {
      titleSessionOnFirstQuestion(sessionId, history, body.content)
      history.push({
        id: `mock-msg-${createUuid().slice(0, 8)}`,
        clientMessageId: body.clientMessageId,
        role: 'user',
        content: body.content,
        policies: null,
        createdAt: kstNow(),
      })
    }

    const referenced = pickPolicies(found.kind === 'owned' ? found.session : undefined)
    const tokens = buildAnswer(body.content, referenced).match(/\S+\s*/g) ?? []
    let cancelled = false
    inProgress.add(key)

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          // 카드는 첫 token 바로 앞에 온다. 카드 없는 답변은 policies를 보내지 않는다(계약 §5.2)
          await sleep(TOKEN_INTERVAL_MS)
          if (cancelled) return
          if (referenced.length > 0) controller.enqueue(frame('policies', referenced))
          for (const [index, token] of tokens.entries()) {
            await sleep(TOKEN_INTERVAL_MS)
            if (cancelled) return
            if (body.__fail && index === FAIL_AFTER_TOKENS) {
              if (body.__fail === 'error') {
                controller.enqueue(frame('error', { code: 'RAG_UPSTREAM_ERROR', message: '답변 생성 중 오류가 발생했습니다. (mock)' }))
              }
              controller.close()
              return
            }
            controller.enqueue(frame('token', token))
          }

          const answer: Message = {
            id: `mock-msg-${createUuid().slice(0, 8)}`,
            clientMessageId: null,
            role: 'assistant',
            content: tokens.join(''),
            // 질문은 null, 카드 없는 답변은 [](계약 §3.1)
            policies: referenced,
            createdAt: kstNow(),
          }
          history.push(answer)
          answers.set(key, answer)
          controller.enqueue(frame('done', { messageId: answer.id }))
          controller.close()
        } finally {
          inProgress.delete(key)
        }
      },
      cancel() {
        // 연결이 끊기면 미완성 답변은 저장하지 않는다(계약 §5.3)
        cancelled = true
        inProgress.delete(key)
      },
    })

    return sseResponse(stream)
  }),
]

/** 완료된 답변은 다시 만들지 않고 policies(있으면) → token 1개 → 기존 messageId의 done으로 보낸다(계약 §5.4) */
function replay(answer: Message): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      if (answer.policies && answer.policies.length > 0) controller.enqueue(frame('policies', answer.policies))
      controller.enqueue(frame('token', answer.content))
      controller.enqueue(frame('done', { messageId: answer.id }))
      controller.close()
    },
  })
}

function sseResponse(stream: ReadableStream<Uint8Array>) {
  return new HttpResponse(stream, {
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache' },
  })
}
