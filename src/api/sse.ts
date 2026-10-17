// fetch 응답 스트림을 SSE 이벤트로 파싱하고 채팅 스트림 이벤트로 변환한다
import { ApiError, apiRequest } from './client'
import type { ChatRequest, ChatStreamEvent, PolicySummary } from './types'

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

export async function* parseSSE(body: ReadableStream<Uint8Array>): AsyncGenerator<SSEMessage> {
  const reader = body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  let event = ''
  let data: string[] = []

  // 한 줄을 처리하고, 빈 줄로 이벤트가 끝나면 그 이벤트를 돌려준다
  const handleLine = (line: string): SSEMessage | null => {
    if (line === '') {
      const message = data.length > 0 ? { event: event || 'message', data: data.join('\n') } : null
      event = ''
      data = []
      return message
    }
    if (line.startsWith(':')) return null

    const colon = line.indexOf(':')
    const field = colon === -1 ? line : line.slice(0, colon)
    let value = colon === -1 ? '' : line.slice(colon + 1)
    if (value.startsWith(' ')) value = value.slice(1)

    if (field === 'event') event = value
    else if (field === 'data') data.push(value)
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

function parseData<T>(data: string): T {
  try {
    return JSON.parse(data) as T
  } catch {
    throw new ApiError(200, 'INVALID_STREAM_DATA', '답변 데이터를 해석하지 못했습니다.')
  }
}

function parseToken(data: string): string {
  // 백엔드가 JSON 문자열로 직렬화하지 않았을 때를 대비해 원문으로 폴백한다
  try {
    const parsed: unknown = JSON.parse(data)
    return typeof parsed === 'string' ? parsed : data
  } catch {
    return data
  }
}

export async function* streamChat(
  sessionId: string,
  request: ChatRequest,
  { signal }: { signal?: AbortSignal } = {},
): AsyncGenerator<ChatStreamEvent> {
  const res = await apiRequest(`/sessions/${encodeURIComponent(sessionId)}/chat`, {
    method: 'POST',
    json: request,
    headers: { Accept: 'text/event-stream' },
    signal,
  })

  if (!res.body || !res.headers.get('content-type')?.includes('text/event-stream')) {
    await res.body?.cancel().catch(() => {})
    throw new ApiError(res.status, 'UNEXPECTED_RESPONSE', '서버 응답 형식이 올바르지 않습니다.')
  }

  for await (const { event, data } of parseSSE(res.body)) {
    switch (event) {
      case 'token':
        yield { type: 'token', text: parseToken(data) }
        break
      case 'policies':
        yield { type: 'policies', policies: parseData<PolicySummary[]>(data) }
        break
      case 'done':
        yield { type: 'done', messageId: parseData<{ messageId: string }>(data).messageId }
        return
      case 'error': {
        const { code, message } = parseData<{ code: string; message: string }>(data)
        yield { type: 'error', code, message }
        return
      }
      // 그 밖의 이벤트(검증용 echo/tick 등)는 무시한다
    }
  }

  throw new StreamIncompleteError()
}
