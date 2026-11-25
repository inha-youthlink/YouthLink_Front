// fetch 응답 스트림을 SSE 이벤트로 파싱하고 채팅·추천 에이전트 스트림 이벤트로 변환한다
import { ApiError, apiRequest } from './client'
import type { AgentCard, AgentMessage, AgentStreamEvent, ChatRequest, ChatStreamEvent, PolicySummary } from './types'

export interface SSEMessage {
  event: string
  data: string
}

/** done이나 error 없이 연결이 닫혔을 때 던진다 */
export class StreamIncompleteError extends Error {
  constructor() {
    super('답변을 끝까지 받지 못했습니다. 다시 시도해 주세요.')
    this.name = 'StreamIncompleteError'
  }
}

/** 이벤트 하나(또는 개행 없는 한 줄)의 최대 크기. 오작동하는 서버·프록시로 탭이 멈추지 않게 한다 */
export const MAX_SSE_EVENT_BYTES = 1024 * 1024

function tooLarge(): ApiError {
  return new ApiError(200, 'STREAM_TOO_LARGE', '답변 데이터가 너무 커서 받지 못했습니다.')
}

export async function* parseSSE(body: ReadableStream<Uint8Array>): AsyncGenerator<SSEMessage> {
  const reader = body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  let event = ''
  let data: string[] = []
  let dataSize = 0

  // 한 줄을 처리하고, 빈 줄로 이벤트가 끝나면 그 이벤트를 돌려준다
  const handleLine = (line: string): SSEMessage | null => {
    if (line === '') {
      const message = data.length > 0 ? { event: event || 'message', data: data.join('\n') } : null
      event = ''
      data = []
      dataSize = 0
      return message
    }
    if (line.startsWith(':')) return null

    const colon = line.indexOf(':')
    const field = colon === -1 ? line : line.slice(0, colon)
    let value = colon === -1 ? '' : line.slice(colon + 1)
    if (value.startsWith(' ')) value = value.slice(1)

    if (field === 'event') event = value
    else if (field === 'data') {
      dataSize += value.length
      if (dataSize > MAX_SSE_EVENT_BYTES) throw tooLarge()
      data.push(value)
    }
    return null
  }

  try {
    while (true) {
      const { done, value } = await reader.read()
      // stream 옵션으로 청크 경계에서 잘린 한글 멀티바이트를 다음 청크까지 보류한다
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true })

      // 청크 끝의 \r은 다음 청크의 \n과 한 쌍일 수 있어 보류한다
      const holdCR = !done && buffer.endsWith('\r')
      const text = holdCR ? buffer.slice(0, -1) : buffer
      const lines = text.replace(/\r\n?/g, '\n').split('\n')
      const rest = done ? '' : lines.pop()!
      buffer = holdCR ? `${rest}\r` : rest
      if (buffer.length > MAX_SSE_EVENT_BYTES) throw tooLarge()

      for (const line of lines) {
        const message = handleLine(line)
        if (message) yield message
      }

      if (done) {
        // 마지막 빈 줄 없이 끝난 이벤트도 내보낸다
        const message = handleLine('')
        if (message) yield message
        return
      }
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}

function invalidData(): ApiError {
  return new ApiError(200, 'INVALID_STREAM_DATA', '답변 데이터를 해석하지 못했습니다.')
}

/** JSON을 해석하고 형태가 기대와 다르면 INVALID_STREAM_DATA를 던진다 */
function parseData<T>(data: string, isValid: (value: unknown) => value is T): T {
  let parsed: unknown
  try {
    parsed = JSON.parse(data)
  } catch {
    throw invalidData()
  }
  if (!isValid(parsed)) throw invalidData()
  return parsed
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

const isNullableString = (value: unknown): boolean => value === null || typeof value === 'string'

// 원소 형태가 어긋나면 카드 렌더링 중 TypeError로 채팅 화면 전체가 깨지므로 필드 타입까지 확인한다.
// category·status는 모르는 코드여도 받는다(화면이 코드 그대로 표시하거나 D-day를 생략)
const isPolicySummary = (value: unknown): value is PolicySummary =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  typeof value.title === 'string' &&
  isNullableString(value.category) &&
  isNullableString(value.regionLabel) &&
  isNullableString(value.applyStart) &&
  isNullableString(value.applyEnd) &&
  typeof value.status === 'string' &&
  isNullableString(value.organization) &&
  isNullableString(value.sourceUrl)

const isPolicyList = (value: unknown): value is PolicySummary[] =>
  Array.isArray(value) && value.every(isPolicySummary)

const isDone = (value: unknown): value is { messageId: string } =>
  isRecord(value) && typeof value.messageId === 'string'

const isStreamError = (value: unknown): value is { code: string; message: string } =>
  isRecord(value) && typeof value.code === 'string' && typeof value.message === 'string'

function parseToken(data: string): string {
  // 백엔드가 JSON 문자열로 직렬화하지 않았을 때를 대비해 원문으로 폴백한다
  try {
    const parsed: unknown = JSON.parse(data)
    return typeof parsed === 'string' ? parsed : data
  } catch {
    return data
  }
}

/** POST로 SSE 스트림을 연다. 스트림 시작 전 오류(JSON)는 apiRequest가 ApiError로 던진다 */
async function openEventStream(path: string, json: unknown, signal?: AbortSignal): Promise<ReadableStream<Uint8Array>> {
  const res = await apiRequest(path, { method: 'POST', json, headers: { Accept: 'text/event-stream' }, signal })
  if (!res.body || !res.headers.get('content-type')?.includes('text/event-stream')) {
    await res.body?.cancel().catch(() => {})
    throw new ApiError(res.status, 'UNEXPECTED_RESPONSE', '서버 응답 형식이 올바르지 않습니다.')
  }
  return res.body
}

export async function* streamChat(
  sessionId: string,
  request: ChatRequest,
  { signal }: { signal?: AbortSignal } = {},
): AsyncGenerator<ChatStreamEvent> {
  const body = await openEventStream(`/sessions/${encodeURIComponent(sessionId)}/chat`, request, signal)

  for await (const { event, data } of parseSSE(body)) {
    switch (event) {
      case 'token':
        yield { type: 'token', text: parseToken(data) }
        break
      case 'policies':
        yield { type: 'policies', policies: parseData(data, isPolicyList) }
        break
      case 'done':
        yield { type: 'done', messageId: parseData(data, isDone).messageId }
        return
      case 'error': {
        const { code, message } = parseData(data, isStreamError)
        yield { type: 'error', code, message }
        return
      }
      // 그 밖의 이벤트(검증용 echo/tick 등)는 무시한다
    }
  }

  throw new StreamIncompleteError()
}

const isAgentCard = (value: unknown): value is AgentCard =>
  isRecord(value) && isPolicySummary(value.policy) && isNullableString(value.reason)

const isAgentCards = (value: unknown): value is AgentCard[] => Array.isArray(value) && value.every(isAgentCard)

const isAgentMessage = (value: unknown): value is AgentMessage =>
  isRecord(value) &&
  typeof value.id === 'string' &&
  (value.role === 'user' || value.role === 'assistant') &&
  typeof value.content === 'string' &&
  isNullableString(value.question) &&
  Array.isArray(value.options) &&
  value.options.every((option) => typeof option === 'string') &&
  isNullableString(value.createdAt)

const isProgress = (value: unknown): value is { text: string } => isRecord(value) && typeof value.text === 'string'

/** 추천 에이전트 답하기(계약 §4.8): progress* → cards? → message → done, 또는 error */
export async function* streamAgent(
  sessionId: string,
  content: string,
  { signal }: { signal?: AbortSignal } = {},
): AsyncGenerator<AgentStreamEvent> {
  const body = await openEventStream(`/sessions/${encodeURIComponent(sessionId)}/agent/messages`, { content }, signal)

  for await (const { event, data } of parseSSE(body)) {
    switch (event) {
      case 'progress':
        yield { type: 'progress', text: parseData(data, isProgress).text }
        break
      case 'cards':
        yield { type: 'cards', cards: parseData(data, isAgentCards) }
        break
      case 'message':
        yield { type: 'message', message: parseData(data, isAgentMessage) }
        break
      case 'done':
        yield { type: 'done', messageId: parseData(data, isDone).messageId }
        return
      case 'error': {
        const { code, message } = parseData(data, isStreamError)
        yield { type: 'error', code, message }
        return
      }
    }
  }

  throw new StreamIncompleteError()
}
