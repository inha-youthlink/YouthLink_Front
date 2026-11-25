// @vitest-environment node
// SSE 파서(parseSSE)와 채팅·추천 에이전트 스트림(streamChat·streamAgent)의 와이어 형식 처리를 검증한다
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './client'
import { MAX_SSE_EVENT_BYTES, parseSSE, StreamIncompleteError, streamAgent, streamChat } from './sse'
import type { AgentCard, AgentMessage, AgentStreamEvent, ChatStreamEvent, PolicySummary } from './types'

const encoder = new TextEncoder()

function streamOf(chunks: Array<string | Uint8Array>, onCancel?: () => void) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(typeof chunk === 'string' ? encoder.encode(chunk) : chunk)
      }
      controller.close()
    },
    cancel: onCancel,
  })
}

async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const items: T[] = []
  for await (const item of iterable) items.push(item)
  return items
}

describe('parseSSE', () => {
  it('event와 data로 이루어진 이벤트 하나를 읽는다', async () => {
    const events = await collect(parseSSE(streamOf(['event: token\ndata: "안녕"\n\n'])))

    expect(events).toEqual([{ event: 'token', data: '"안녕"' }])
  })

  it('두 청크로 나뉜 이벤트를 합친다', async () => {
    const events = await collect(parseSSE(streamOf(['event: tok', 'en\ndata: "a"\n', '\n'])))

    expect(events).toEqual([{ event: 'token', data: '"a"' }])
  })

  it('한글 멀티바이트가 청크 경계에서 잘려도 깨지지 않는다', async () => {
    const bytes = encoder.encode('event: token\ndata: "청년"\n\n')
    const cut = bytes.indexOf(0xec) + 1 // '청'(EC B2 AD)의 첫 바이트 뒤에서 자른다

    const events = await collect(parseSSE(streamOf([bytes.slice(0, cut), bytes.slice(cut)])))

    expect(events).toEqual([{ event: 'token', data: '"청년"' }])
  })

  it('\\r\\n 줄바꿈을 받아들인다', async () => {
    const events = await collect(parseSSE(streamOf(['event: done\r\ndata: {}\r\n\r\n'])))

    expect(events).toEqual([{ event: 'done', data: '{}' }])
  })

  it('\\r과 \\n이 서로 다른 청크로 나뉘어도 빈 줄로 오인하지 않는다', async () => {
    const events = await collect(
      parseSSE(streamOf(['event: token\r', '\ndata: "a"\r', '\n\r', '\n'])),
    )

    expect(events).toEqual([{ event: 'token', data: '"a"' }])
  })

  it('여러 줄 data는 \\n으로 이어 붙인다', async () => {
    const events = await collect(parseSSE(streamOf(['data: 첫째\ndata: 둘째\n\n'])))

    expect(events).toEqual([{ event: 'message', data: '첫째\n둘째' }])
  })

  it(':로 시작하는 주석(heartbeat)은 무시한다', async () => {
    const events = await collect(
      parseSSE(streamOf([':ping\n\nevent: token\n:중간 주석\ndata: "a"\n\n'])),
    )

    expect(events).toEqual([{ event: 'token', data: '"a"' }])
  })

  it('마지막 빈 줄 없이 끝나도 남은 이벤트를 내보낸다', async () => {
    const events = await collect(parseSSE(streamOf(['event: done\ndata: {"messageId":"m1"}'])))

    expect(events).toEqual([{ event: 'done', data: '{"messageId":"m1"}' }])
  })

  it('한 청크에 든 연속 이벤트를 순서대로 읽는다', async () => {
    const events = await collect(
      parseSSE(streamOf(['event: token\ndata: "a"\n\nevent: token\ndata: "b"\n\nevent: done\ndata: {}\n\n'])),
    )

    expect(events.map((e) => e.data)).toEqual(['"a"', '"b"', '{}'])
  })

  it('콜론 뒤 공백이 없어도 값을 읽고, data 없는 이벤트는 내보내지 않는다', async () => {
    const events = await collect(parseSSE(streamOf(['event:token\ndata:"a"\n\nevent: empty\n\n'])))

    expect(events).toEqual([{ event: 'token', data: '"a"' }])
  })

  it('개행 없이 상한을 넘는 데이터가 오면 STREAM_TOO_LARGE로 끊는다', async () => {
    const onCancel = vi.fn()
    const huge = 'x'.repeat(MAX_SSE_EVENT_BYTES)
    const body = streamOf(['data: ', huge, huge], onCancel)

    const error = await collect(parseSSE(body)).catch((e: unknown) => e)

    expect(error).toMatchObject({ code: 'STREAM_TOO_LARGE' })
    expect(onCancel).toHaveBeenCalled()
  })

  it('빈 줄 없이 data 줄이 쌓여 상한을 넘어도 끊는다', async () => {
    const line = `data: ${'x'.repeat(1024)}\n`

    const error = await collect(
      parseSSE(streamOf(Array.from({ length: MAX_SSE_EVENT_BYTES / 1024 + 1 }, () => line))),
    ).catch((e: unknown) => e)

    expect(error).toMatchObject({ code: 'STREAM_TOO_LARGE' })
  })

  it('소비를 중간에 멈추면 스트림을 cancel한다', async () => {
    const onCancel = vi.fn()
    const body = streamOf(['data: 1\n\n', 'data: 2\n\n'], onCancel)

    for await (const event of parseSSE(body)) {
      expect(event.data).toBe('1')
      break
    }

    expect(onCancel).toHaveBeenCalled()
  })
})

describe('streamChat', () => {
  const fetchMock = vi.fn<typeof fetch>()

  function sseResponse(chunks: string[], onCancel?: () => void) {
    return new Response(streamOf(chunks, onCancel), {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
    })
  }

  const request = { clientMessageId: '11111111-2222-4333-8444-555555555555', content: '주거 지원' }
  const policy: PolicySummary = {
    id: 'P1',
    title: '청년 월세 지원',
    category: 'HOUSING',
    regionLabel: '서울특별시',
    applyStart: '2026-09-01',
    applyEnd: '2026-09-30',
    status: 'OPEN',
    organization: '서울특별시',
    sourceUrl: null,
  }

  /** 정상 카드에서 필드 하나만 바꾼 policies 이벤트. undefined면 그 필드를 뺀다 */
  const policiesChunk = (override: Record<string, unknown>) =>
    `event: policies\ndata: ${JSON.stringify([{ ...policy, ...override }])}\n\n`

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    vi.stubEnv('VITE_API_BASE', 'http://localhost/api')
    fetchMock.mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('POST 본문과 Accept: text/event-stream 헤더로 요청한다', async () => {
    fetchMock.mockResolvedValue(sseResponse(['event: done\ndata: {"messageId":"m1"}\n\n']))

    await collect(streamChat('s 1', request))

    const [url, init] = fetchMock.mock.calls[0]
    const headers = new Headers(init!.headers)
    expect(String(url)).toBe('http://localhost/api/sessions/s%201/chat')
    expect(init!.method).toBe('POST')
    expect(init!.body).toBe(JSON.stringify(request))
    expect(headers.get('Accept')).toBe('text/event-stream')
    expect(headers.get('X-Client-Id')).toBeTruthy()
  })

  it('policies → token → done 순서로 이벤트를 내보내고 token은 JSON 문자열을 푼다', async () => {
    fetchMock.mockResolvedValue(
      sseResponse([
        `event: policies\ndata: ${JSON.stringify([policy])}\n\n`,
        'event: token\ndata: "서울시 "\n\n',
        ':ping\n\n',
        'event: token\ndata: "월세 지원은\\n"\n\n',
        'event: done\ndata: {"messageId":"m1"}\n\n',
      ]),
    )

    const events = await collect(streamChat('s1', request))

    expect(events).toEqual<ChatStreamEvent[]>([
      { type: 'policies', policies: [policy] },
      { type: 'token', text: '서울시 ' },
      { type: 'token', text: '월세 지원은\n' },
      { type: 'done', messageId: 'm1' },
    ])
  })

  it('category·regionLabel·organization·sourceUrl·날짜가 null인 카드도 받는다', async () => {
    const sparse: PolicySummary = {
      ...policy,
      category: null,
      regionLabel: null,
      applyStart: null,
      applyEnd: null,
      status: 'UNKNOWN',
      organization: null,
      sourceUrl: null,
    }
    fetchMock.mockResolvedValue(
      sseResponse([`event: policies\ndata: ${JSON.stringify([sparse])}\n\n`, 'event: done\ndata: {"messageId":"m1"}\n\n']),
    )

    const events = await collect(streamChat('s1', request))

    expect(events[0]).toEqual({ type: 'policies', policies: [sparse] })
  })

  it('token이 JSON 문자열이 아니면 원문을 그대로 쓴다', async () => {
    fetchMock.mockResolvedValue(
      sseResponse(['event: token\ndata: 따옴표 없음\n\n', 'event: done\ndata: {"messageId":"m1"}\n\n']),
    )

    const events = await collect(streamChat('s1', request))

    expect(events[0]).toEqual({ type: 'token', text: '따옴표 없음' })
  })

  it('error 이벤트를 내보내고 스트림을 끝낸다', async () => {
    fetchMock.mockResolvedValue(
      sseResponse([
        'event: token\ndata: "a"\n\n',
        'event: error\ndata: {"code":"RAG_TIMEOUT","message":"응답이 지연되고 있습니다."}\n\n',
        'event: token\ndata: "무시"\n\n',
      ]),
    )

    const events = await collect(streamChat('s1', request))

    expect(events.at(-1)).toEqual({
      type: 'error',
      code: 'RAG_TIMEOUT',
      message: '응답이 지연되고 있습니다.',
    })
    expect(events).toHaveLength(2)
  })

  it('done 없이 연결이 닫히면 StreamIncompleteError를 던진다', async () => {
    fetchMock.mockResolvedValue(sseResponse(['event: token\ndata: "a"\n\n']))

    const received: ChatStreamEvent[] = []
    const error = await (async () => {
      for await (const event of streamChat('s1', request)) received.push(event)
    })().catch((e: unknown) => e)

    expect(received).toEqual([{ type: 'token', text: 'a' }])
    expect(error).toBeInstanceOf(StreamIncompleteError)
  })

  it('알 수 없는 이벤트는 건너뛴다', async () => {
    fetchMock.mockResolvedValue(
      sseResponse(['event: tick\ndata: {"seq":1}\n\n', 'event: done\ndata: {"messageId":"m1"}\n\n']),
    )

    const events = await collect(streamChat('s1', request))

    expect(events).toEqual([{ type: 'done', messageId: 'm1' }])
  })

  it('응답이 text/event-stream이 아니면 ApiError를 던진다', async () => {
    fetchMock.mockResolvedValue(
      new Response('<!doctype html>', { status: 200, headers: { 'Content-Type': 'text/html' } }),
    )

    const error = await collect(streamChat('s1', request)).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ code: 'UNEXPECTED_RESPONSE' })
  })

  it('스트림 시작 전 JSON 오류(409)는 ApiError로 던진다', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ code: 'STREAM_IN_PROGRESS', message: '답변을 만드는 중입니다.' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    const error = await collect(streamChat('s1', request)).catch((e: unknown) => e)

    expect(error).toMatchObject({ status: 409, code: 'STREAM_IN_PROGRESS' })
  })

  it('policies 같은 JSON 데이터가 깨져 있으면 ApiError를 던진다', async () => {
    fetchMock.mockResolvedValue(sseResponse(['event: policies\ndata: [{broken\n\n']))

    const error = await collect(streamChat('s1', request)).catch((e: unknown) => e)

    expect(error).toMatchObject({ code: 'INVALID_STREAM_DATA' })
  })

  it.each([
    ['policies가 배열이 아님', 'event: policies\ndata: {"id":"P1"}\n\n'],
    ['policies 원소가 null', 'event: policies\ndata: [null]\n\n'],
    ['policies 원소의 마감일이 문자열이 아님', policiesChunk({ applyEnd: 20261020 })],
    ['policies 원소에 status 없음', policiesChunk({ status: undefined })],
    ['policies 원소의 regionLabel이 문자열이 아님', policiesChunk({ regionLabel: 11000 })],
    ['policies 원소의 category가 문자열이 아님', policiesChunk({ category: 1 })],
    ['policies 원소의 organization이 문자열이 아님', policiesChunk({ organization: {} })],
    ['policies 원소의 sourceUrl이 문자열이 아님', policiesChunk({ sourceUrl: [] })],
    ['done이 null', 'event: done\ndata: null\n\n'],
    ['done에 messageId 없음', 'event: done\ndata: {}\n\n'],
    ['error 형식이 아님', 'event: error\ndata: "실패"\n\n'],
  ])('%s이면 INVALID_STREAM_DATA를 던진다', async (_label, chunk) => {
    fetchMock.mockResolvedValue(sseResponse([chunk]))

    const error = await collect(streamChat('s1', request)).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ code: 'INVALID_STREAM_DATA' })
  })

  it('done을 받으면 남은 스트림을 cancel한다', async () => {
    const onCancel = vi.fn()
    fetchMock.mockResolvedValue(
      sseResponse(['event: done\ndata: {"messageId":"m1"}\n\n', ':ping\n\n'], onCancel),
    )

    await collect(streamChat('s1', request))

    expect(onCancel).toHaveBeenCalled()
  })

  it('signal로 중단하면 AbortError가 그대로 전파된다', async () => {
    const controller = new AbortController()
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(encoder.encode('event: token\ndata: "a"\n\n'))
        controller.signal.addEventListener('abort', () =>
          c.error(new DOMException('aborted', 'AbortError')),
        )
      },
    })
    fetchMock.mockResolvedValue(
      new Response(body, { headers: { 'Content-Type': 'text/event-stream' } }),
    )

    const error = await (async () => {
      for await (const event of streamChat('s1', request, { signal: controller.signal })) {
        if (event.type === 'token') controller.abort()
      }
    })().catch((e: unknown) => e)

    expect((error as DOMException).name).toBe('AbortError')
  })
})

describe('streamAgent', () => {
  const fetchMock = vi.fn<typeof fetch>()

  function sseResponse(chunks: string[]) {
    return new Response(streamOf(chunks), {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
    })
  }

  const card: AgentCard = {
    policy: {
      id: 'P1',
      title: '청년 월세 지원',
      category: 'HOUSING',
      regionLabel: '서울특별시',
      applyStart: '2026-09-01',
      applyEnd: '2026-09-30',
      status: 'OPEN',
      organization: '서울특별시',
      sourceUrl: null,
    },
    reason: '주거 분야이고 지금 프로필로 신청할 수 있어요.',
  }
  const message: AgentMessage = {
    id: 'a1',
    role: 'assistant',
    content: '주거 쪽으로 1개를 골라 봤어요.\n더 볼까요?',
    question: '주거 중에서 어떤 게 궁금하세요?',
    options: ['월세 지원', '전세·보증금 대출'],
    createdAt: '2026-11-22T10:00:00+09:00',
  }
  const chunk = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    vi.stubEnv('VITE_API_BASE', 'http://localhost/api')
    fetchMock.mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('content만 담아 agent/messages로 POST한다', async () => {
    fetchMock.mockResolvedValue(sseResponse([chunk('done', { messageId: 'a1' })]))

    await collect(streamAgent('s 1', '주거'))

    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe('http://localhost/api/sessions/s%201/agent/messages')
    expect(init!.method).toBe('POST')
    expect(init!.body).toBe(JSON.stringify({ content: '주거' }))
    expect(new Headers(init!.headers).get('Accept')).toBe('text/event-stream')
  })

  it('progress → cards → message → done 순서로 이벤트를 내보낸다', async () => {
    fetchMock.mockResolvedValue(
      sseResponse([
        chunk('progress', { text: '주거 정책 찾는 중…' }),
        ':ping\n\n',
        chunk('cards', [card, { ...card, reason: null }]),
        chunk('message', message),
        chunk('done', { messageId: 'a1' }),
      ]),
    )

    const events = await collect(streamAgent('s1', '주거'))

    expect(events).toEqual<AgentStreamEvent[]>([
      { type: 'progress', text: '주거 정책 찾는 중…' },
      { type: 'cards', cards: [card, { ...card, reason: null }] },
      { type: 'message', message },
      { type: 'done', messageId: 'a1' },
    ])
  })

  it('error 이벤트를 내보내고 스트림을 끝낸다', async () => {
    fetchMock.mockResolvedValue(
      sseResponse([
        chunk('progress', { text: '찾는 중…' }),
        chunk('error', { code: 'RAG_TIMEOUT', message: '응답이 지연되고 있습니다.' }),
        chunk('message', message),
      ]),
    )

    const events = await collect(streamAgent('s1', '주거'))

    expect(events).toEqual<AgentStreamEvent[]>([
      { type: 'progress', text: '찾는 중…' },
      { type: 'error', code: 'RAG_TIMEOUT', message: '응답이 지연되고 있습니다.' },
    ])
  })

  it('done 없이 연결이 닫히면 StreamIncompleteError를 던진다', async () => {
    fetchMock.mockResolvedValue(sseResponse([chunk('progress', { text: '찾는 중…' })]))

    const received: AgentStreamEvent[] = []
    const error = await (async () => {
      for await (const event of streamAgent('s1', '주거')) received.push(event)
    })().catch((e: unknown) => e)

    expect(received).toEqual([{ type: 'progress', text: '찾는 중…' }])
    expect(error).toBeInstanceOf(StreamIncompleteError)
  })

  it('스트림 시작 전 409는 ApiError로 던진다', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ code: 'STREAM_IN_PROGRESS', message: '추천 에이전트가 답변을 만드는 중입니다.' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    const error = await collect(streamAgent('s1', '주거')).catch((e: unknown) => e)

    expect(error).toMatchObject({ status: 409, code: 'STREAM_IN_PROGRESS' })
  })

  it.each([
    ['progress에 text 없음', chunk('progress', {})],
    ['cards가 배열이 아님', chunk('cards', card)],
    ['card의 reason이 문자열이 아님', chunk('cards', [{ ...card, reason: 1 }])],
    ['card의 policy 형태가 다름', chunk('cards', [{ ...card, policy: { id: 'P1' } }])],
    ['message의 role이 다름', chunk('message', { ...message, role: 'system' })],
    ['message의 options가 문자열 배열이 아님', chunk('message', { ...message, options: [1] })],
    ['message의 question이 문자열이 아님', chunk('message', { ...message, question: 1 })],
    ['message가 JSON이 아님', 'event: message\ndata: {broken\n\n'],
  ])('%s이면 INVALID_STREAM_DATA를 던진다', async (_label, data) => {
    fetchMock.mockResolvedValue(sseResponse([data]))

    const error = await collect(streamAgent('s1', '주거')).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ code: 'INVALID_STREAM_DATA' })
  })
})
