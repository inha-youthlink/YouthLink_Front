// useChatStream: 정상 스트림의 캐시 반영, error 이벤트·EOF·HTTP 오류, 중단, 같은 clientMessageId 재시도
import { QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { createSession } from '../../../api/endpoints/sessions'
import type { ChatRequest, Message } from '../../../api/types'
import { createQueryClient } from '../../../app/queryClient'
import { server, setupMockApi } from '../../../test/renderApp'
import { sessionKeys, useMessages } from '../../session/api/queries'
import { MAX_DRAFT_CHARS, useChatStream } from './useChatStream'

setupMockApi()

const CHAT_URL = 'http://localhost/api/sessions/:sessionId/chat'
const encoder = new TextEncoder()
// mock은 토큰을 30ms 간격으로 보내므로 답변 전체를 받으려면 waitFor 기본값(1초)보다 오래 기다린다
const STREAM_DONE = { timeout: 5000 }

function sseResponse(frames: string[]) {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const frame of frames) controller.enqueue(encoder.encode(frame))
      controller.close()
    },
  })
  return new HttpResponse(stream, { headers: { 'Content-Type': 'text/event-stream' } })
}

const tokenFrame = (text: string) => `event: token\ndata: ${JSON.stringify(text)}\n\n`
const errorFrame = (message: string) =>
  `event: error\ndata: ${JSON.stringify({ code: 'RAG_UPSTREAM_ERROR', message })}\n\n`

/** seedMessages가 false면 메시지 이력을 서버에서 받아 오게 둔다(기존 세션에 들어온 상황) */
async function setup({ seedMessages = true } = {}) {
  const session = await createSession({
    category: 'HOUSING',
    profile: {
      region: 'SEOUL',
      maritalStatus: 'SINGLE',
      age: 24,
      annualIncome: 2400,
      education: 'COLLEGE_ENROLLED',
      major: 'ENGINEERING',
      employmentStatus: 'UNEMPLOYED',
      specialField: 'NONE',
    },
  })
  const queryClient = createQueryClient()
  if (seedMessages) queryClient.setQueryData<Message[]>(sessionKeys.messages(session.id), [])
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  // 실제 화면(ChatView)처럼 메시지 쿼리를 구독해야 invalidate가 다시 조회로 이어진다
  const hook = renderHook(
    () => {
      useMessages(session.id)
      return useChatStream(session.id)
    },
    { wrapper },
  )
  const messages = () => queryClient.getQueryData<Message[]>(sessionKeys.messages(session.id)) ?? []
  return { session, queryClient, hook, messages }
}

afterEach(() => {
  server.events.removeAllListeners()
})

describe('useChatStream', () => {
  it('보내면 사용자 메시지를 바로 붙이고, done이면 답변과 참조 정책을 캐시에 붙인다', async () => {
    const { hook, messages } = await setup()

    act(() => {
      hook.result.current.send('서울 월세 지원이 궁금해요')
    })

    expect(hook.result.current.status).toBe('streaming')
    await waitFor(() => expect(messages()).toHaveLength(1))
    expect(messages()[0]).toMatchObject({ role: 'user', content: '서울 월세 지원이 궁금해요' })

    await waitFor(() => expect(hook.result.current.draft?.content).toBeTruthy())
    await waitFor(() => expect(hook.result.current.status).toBe('idle'), STREAM_DONE)

    const [, answer] = messages()
    expect(messages()).toHaveLength(2)
    expect(answer).toMatchObject({ role: 'assistant', clientMessageId: null })
    expect(answer.id).toMatch(/^mock-msg-/)
    expect(answer.content).toContain('mock 응답')
    expect(answer.policies?.length).toBeGreaterThan(0)
    expect(hook.result.current.draft).toBeNull()
    expect(hook.result.current.error).toBeNull()
  })

  it('error 이벤트를 받으면 error 상태가 되고 받던 답변(draft)을 남긴다', async () => {
    server.use(http.post(CHAT_URL, () => sseResponse([tokenFrame('부분 답변'), errorFrame('생성 중 오류')])))
    const { hook, messages } = await setup()

    act(() => {
      hook.result.current.send('질문')
    })

    await waitFor(() => expect(hook.result.current.status).toBe('error'))
    expect(hook.result.current.error).toBe('생성 중 오류')
    expect(hook.result.current.draft?.content).toBe('부분 답변')
    expect(messages().map((m) => m.role)).toEqual(['user'])
  })

  it('done 없이 연결이 닫히면 error 상태다', async () => {
    server.use(http.post(CHAT_URL, () => sseResponse([tokenFrame('끊긴 ')])))
    const { hook } = await setup()

    act(() => {
      hook.result.current.send('질문')
    })

    await waitFor(() => expect(hook.result.current.status).toBe('error'))
    expect(hook.result.current.error).toMatch(/끝까지 받지 못했습니다/)
  })

  it('HTTP 오류는 서버 메시지와 함께 error 상태다', async () => {
    server.use(
      http.post(CHAT_URL, () =>
        HttpResponse.json({ code: 'RATE_LIMITED', message: '요청이 너무 많습니다.' }, { status: 429 }),
      ),
    )
    const { hook } = await setup()

    act(() => {
      hook.result.current.send('질문')
    })

    await waitFor(() => expect(hook.result.current.error).toBe('요청이 너무 많습니다.'))
    expect(hook.result.current.status).toBe('error')
  })

  it('중단하면 idle로 돌아가 draft를 버리고, 메시지 이력을 서버 기준으로 다시 받는다', async () => {
    const { hook, messages } = await setup()

    act(() => {
      hook.result.current.send('중단할 질문')
    })
    await waitFor(() => expect(hook.result.current.draft?.content).toBeTruthy())

    act(() => {
      hook.result.current.stop()
    })

    await waitFor(() => expect(hook.result.current.status).toBe('idle'), STREAM_DONE)
    expect(hook.result.current.draft).toBeNull()
    expect(hook.result.current.error).toBeNull()
    // 서버는 사용자 메시지만 저장한다(계약 §5.3). 낙관적 말풍선이 서버 이력으로 바뀐다
    await waitFor(() => expect(messages()[0]?.id).toMatch(/^mock-msg-/))
    expect(messages().map((m) => m.role)).toEqual(['user'])
  })

  it('재시도는 같은 clientMessageId와 본문을 다시 보내고 사용자 말풍선을 하나만 둔다', async () => {
    const bodies: ChatRequest[] = []
    server.events.on('request:start', async ({ request }) => {
      if (request.url.endsWith('/chat')) bodies.push(await request.clone().json())
    })
    server.use(http.post(CHAT_URL, () => sseResponse([errorFrame('일시 오류')]), { once: true }))
    const { hook, messages } = await setup()

    act(() => {
      hook.result.current.send('다시 보낼 질문')
    })
    await waitFor(() => expect(hook.result.current.status).toBe('error'))

    act(() => {
      hook.result.current.retry()
    })

    await waitFor(() => expect(hook.result.current.status).toBe('idle'), STREAM_DONE)
    expect(bodies).toHaveLength(2)
    expect(bodies[1]).toEqual(bodies[0])
    expect(messages().map((m) => m.role)).toEqual(['user', 'assistant'])
  })

  it('빈 메시지와 스트리밍 중 추가 전송은 무시한다', async () => {
    const { hook, messages } = await setup()

    let accepted = true
    act(() => {
      accepted = hook.result.current.send('   ')
    })
    expect(accepted).toBe(false)
    expect(messages()).toHaveLength(0)

    act(() => {
      hook.result.current.send('첫 질문')
    })
    act(() => {
      accepted = hook.result.current.send('두 번째 질문')
    })
    expect(accepted).toBe(false)

    await waitFor(() => expect(hook.result.current.status).toBe('idle'), STREAM_DONE)
    expect(messages().filter((m) => m.role === 'user')).toHaveLength(1)
  })

  it('이력을 받기 전에는 보내지 않고, 받은 뒤 보내면 기존 이력 뒤에 붙인다', async () => {
    const history: Message[] = [
      { id: 'm1', clientMessageId: 'c1', role: 'user', content: '이전 질문', policies: null, createdAt: '2026-10-17T10:00:00+09:00' },
      { id: 'm2', clientMessageId: null, role: 'assistant', content: '이전 답변', policies: null, createdAt: '2026-10-17T10:00:05+09:00' },
    ]
    // 지연 타이머 대신 직접 풀어 주는 게이트로 응답을 잡아 둔다(MSW node는 오래 붙잡힌 요청을 실제 네트워크로 흘릴 수 있음)
    let release = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    server.use(
      http.get('http://localhost/api/sessions/:sessionId/messages', async () => {
        await gate
        return HttpResponse.json(history)
      }),
    )
    const { hook, queryClient, session, messages } = await setup({ seedMessages: false })

    let accepted = true
    act(() => {
      accepted = hook.result.current.send('이력 받기 전 질문')
    })
    expect(accepted).toBe(false)
    release()

    await waitFor(() =>
      expect(queryClient.getQueryState(sessionKeys.messages(session.id))?.status).toBe('success'),
    )
    act(() => {
      accepted = hook.result.current.send('이력 받은 뒤 질문')
    })
    expect(accepted).toBe(true)
    await waitFor(() => expect(messages()).toHaveLength(3))
    expect(messages().map((m) => m.content)).toEqual(['이전 질문', '이전 답변', '이력 받은 뒤 질문'])
  })

  it('답변이 최대 길이를 넘으면 받기를 멈추고 error 상태다', async () => {
    server.use(http.post(CHAT_URL, () => sseResponse([tokenFrame('가'.repeat(MAX_DRAFT_CHARS + 1))])))
    const { hook } = await setup()

    act(() => {
      hook.result.current.send('질문')
    })

    await waitFor(() => expect(hook.result.current.status).toBe('error'))
    expect(hook.result.current.error).toBe('답변이 너무 길어 받지 못했습니다.')
  })

  it('언마운트하면 진행 중인 스트림을 끊는다', async () => {
    const { hook, session, queryClient } = await setup()

    act(() => {
      hook.result.current.send('나가기 전 질문')
    })
    await waitFor(() => expect(hook.result.current.draft?.content).toBeTruthy())

    hook.unmount()

    // 끊긴 뒤 이력을 서버 기준으로 맞추도록 메시지 쿼리를 무효화한다
    await waitFor(() =>
      expect(queryClient.getQueryState(sessionKeys.messages(session.id))?.isInvalidated).toBe(true),
    )
  })
})
