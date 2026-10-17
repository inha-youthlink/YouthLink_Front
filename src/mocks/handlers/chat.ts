// 채팅 SSE mock 핸들러: 토큰을 30ms 간격으로 흘리고 policies → done으로 끝낸다
import { http, HttpResponse } from 'msw'
import type { ChatRequest, ChatSession, Message, PolicySummary } from '../../api/types'
import { createUuid } from '../../shared/lib/uuid'
import { byAvailability, isClosed, kstNow, lookupSession, policies, store, toSummary } from '../fixtures'
import { api, errorResponse, readClientId, sessionNotFound, sleep } from '../utils'

const TOKEN_INTERVAL_MS = 30
const FAIL_AFTER_TOKENS = 3

/** 본문에 __fail을 넣으면 실패 시나리오를 재현한다: error 이벤트 / done 없는 EOF */
type MockChatRequest = ChatRequest & { __fail?: 'error' | 'eof' }

const encoder = new TextEncoder()

// 멱등 키(sessionId:clientMessageId)별 생성 중 여부와 완료된 답변
const inProgress = new Set<string>()
const answers = new Map<string, Message>()

function frame(event: string, data: unknown): Uint8Array {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

function pickPolicies(session: ChatSession | undefined): PolicySummary[] {
  return policies
    .map(toSummary)
    .filter((p) => !isClosed(p))
    .filter((p) => !session || p.category === session.category)
    .filter((p) => !session || p.region === 'NATIONWIDE' || p.region === session.profile.region)
    .sort(byAvailability)
    .slice(0, 2)
}

function buildAnswer(question: string, found: PolicySummary[]): string {
  const quoted = question.length > 30 ? `${question.slice(0, 30)}…` : question
  if (found.length === 0) {
    return `"${quoted}"에 맞는 정책을 찾지 못했어요. 조건을 바꿔 다시 물어봐 주세요.\n\n_(mock 응답)_`
  }
  const lines = found.map((p) => `- **${p.title}**: ${p.applyEnd ? `${p.applyEnd}까지 신청` : '상시 모집'}`)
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
            policies: referenced.length > 0 ? referenced : null,
            createdAt: kstNow(),
          }
          history.push(answer)
          answers.set(key, answer)
          if (referenced.length > 0) controller.enqueue(frame('policies', referenced))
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

/** 완료된 답변은 다시 만들지 않고 token 1개 + policies + 기존 messageId의 done으로 보낸다 */
function replay(answer: Message): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(frame('token', answer.content))
      if (answer.policies) controller.enqueue(frame('policies', answer.policies))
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
