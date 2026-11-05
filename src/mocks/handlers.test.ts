// @vitest-environment node
// mock 핸들러가 계약 형식대로 응답하는지 실제 API 레이어(endpoints, streamChat)로 검증한다
import type { SetupServer } from 'msw/node'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChatRequest, ChatStreamEvent, CreateSessionRequest, PolicySummary } from '../api/types'

// 핸들러 경로가 import 시점의 VITE_API_BASE로 정해지므로 env를 먼저 바꾸고 동적 import한다
vi.stubEnv('VITE_API_BASE', 'http://localhost/api')

const { setupServer } = await import('msw/node')
const { handlersByFeature } = await import('./handlers')
const { resetClientId } = await import('../api/clientId')
const { ApiError } = await import('../api/client')
const { StreamIncompleteError, streamChat } = await import('../api/sse')
const sessionsApi = await import('../api/endpoints/sessions')
const policiesApi = await import('../api/endpoints/policies')
const regionsApi = await import('../api/endpoints/regions')
const summaryApi = await import('../api/endpoints/summary')
const guidesApi = await import('../api/endpoints/guides')
const scrapsApi = await import('../api/endpoints/scraps')

const newSession: CreateSessionRequest = {
  profile: {
    region: '11680',
    maritalStatus: 'SINGLE',
    age: 24,
    annualIncome: 2400,
    education: 'COLLEGE_ENROLLED',
    major: 'ENGINEERING',
    employmentStatus: 'UNEMPLOYED',
    specialField: 'NONE',
  },
}

async function collect(iterable: AsyncIterable<ChatStreamEvent>) {
  const events: ChatStreamEvent[] = []
  for await (const event of iterable) events.push(event)
  return events
}

function chatRequest(content: string, extra: Record<string, unknown> = {}): ChatRequest {
  return { clientMessageId: crypto.randomUUID(), content, ...extra } as ChatRequest
}

const ids = (items: PolicySummary[]) => items.map((p) => p.id)

let server: SetupServer

beforeAll(() => {
  server = setupServer(...Object.values(handlersByFeature).flat())
  server.listen({ onUnhandledFrame: 'error' })
})

afterAll(() => {
  server.close()
  vi.unstubAllEnvs()
})

beforeEach(() => {
  resetClientId()
})

describe('sessions mock', () => {
  it('세션을 만들면 목록·단건 조회에 나온다', async () => {
    const created = await sessionsApi.createSession(newSession)

    expect(created).toMatchObject({ title: '새 대화', profile: newSession.profile })
    expect(created).not.toHaveProperty('category')
    expect(await sessionsApi.listSessions()).toEqual([created])
    expect(await sessionsApi.getSession(created.id)).toEqual(created)
    expect(await sessionsApi.listMessages(created.id)).toEqual([])
  })

  it('프로필 항목이 빠지면 400 VALIDATION_FAILED', async () => {
    const { age: _age, ...profile } = newSession.profile

    const error = await sessionsApi
      .createSession({ ...newSession, profile: profile as never })
      .catch((e: unknown) => e)

    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_FAILED' })
  })

  it('지역 목록에 없는 지역 코드는 400 VALIDATION_FAILED + 필드별 details', async () => {
    const error = await sessionsApi
      .createSession({ profile: { ...newSession.profile, region: '99999' } })
      .catch((e: unknown) => e)

    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_FAILED' })
    expect((error as InstanceType<typeof ApiError>).details).toEqual([
      { field: 'profile.region', reason: expect.any(String) },
    ])
  })

  it('첫 질문을 공백 정리해 제목으로 쓰고(30자 넘으면 "…"), 이후 질문은 제목을 바꾸지 않는다', async () => {
    const session = await sessionsApi.createSession(newSession)
    const long = `  서울   강남구에 사는데 ${'월세 '.repeat(12)}`

    await collect(streamChat(session.id, chatRequest(long)))
    const titled = await sessionsApi.getSession(session.id)
    await collect(streamChat(session.id, chatRequest('두 번째 질문')))

    const normalized = long.trim().replace(/\s+/g, ' ')
    expect(titled.title).toBe(`${normalized.slice(0, 30)}…`)
    expect((await sessionsApi.getSession(session.id)).title).toBe(titled.title)
  })

  it('다른 X-Client-Id의 세션은 404로 숨긴다', async () => {
    const created = await sessionsApi.createSession(newSession)
    resetClientId()

    const error = await sessionsApi.getSession(created.id).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 404, code: 'SESSION_NOT_FOUND' })
    expect(await sessionsApi.listSessions()).toEqual([])
  })

  it('X-Client-Id가 없으면 400 INVALID_CLIENT_ID', async () => {
    const res = await fetch('http://localhost/api/sessions')

    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({ code: 'INVALID_CLIENT_ID' })
  })
})

describe('chat mock', () => {
  it('policies → token → done으로 답하고 이력에 사용자·답변 메시지를 남긴다', async () => {
    const session = await sessionsApi.createSession(newSession)
    const request = chatRequest('월세 지원 받을 수 있나요?')

    const events = await collect(streamChat(session.id, request))

    const text = events.flatMap((e) => (e.type === 'token' ? [e.text] : [])).join('')
    const policies = events.find((e) => e.type === 'policies')
    const done = events.at(-1)
    expect(text).toContain('월세 지원 받을 수 있나요?')
    expect(policies?.type === 'policies' && policies.policies.length).toBeGreaterThan(0)
    // 카드는 첫 token 바로 앞(계약 §5.2), 본문 번호는 카드 순서와 같다(§5.3)
    expect(events.findIndex((e) => e.type === 'policies')).toBe(0)
    if (policies?.type === 'policies') expect(text).toContain(`1. **${policies.policies[0].title}**`)
    expect(done?.type).toBe('done')

    const messages = await sessionsApi.listMessages(session.id)
    expect(messages).toHaveLength(2)
    expect(messages[0]).toMatchObject({ role: 'user', clientMessageId: request.clientMessageId })
    expect(messages[1]).toMatchObject({
      role: 'assistant',
      content: text,
      id: done?.type === 'done' ? done.messageId : '',
    })
  })

  it('같은 clientMessageId로 재시도하면 사용자 메시지를 중복 저장하지 않는다', async () => {
    const session = await sessionsApi.createSession(newSession)
    const request = chatRequest('재시도 테스트', { __fail: 'eof' })

    await collect(streamChat(session.id, request)).catch(() => {})
    await collect(streamChat(session.id, { clientMessageId: request.clientMessageId, content: request.content }))

    const messages = await sessionsApi.listMessages(session.id)
    expect(messages.filter((m) => m.role === 'user')).toHaveLength(1)
    expect(messages.filter((m) => m.role === 'assistant')).toHaveLength(1)
  })

  it('done만 놓치고 재시도하면 저장된 답변을 같은 messageId로 다시 보낸다', async () => {
    const session = await sessionsApi.createSession(newSession)
    const request = chatRequest('완료 후 재시도')

    const first = await collect(streamChat(session.id, request))
    const again = await collect(streamChat(session.id, request))

    const text = (events: ChatStreamEvent[]) =>
      events.flatMap((e) => (e.type === 'token' ? [e.text] : [])).join('')
    expect(again.filter((e) => e.type === 'token')).toHaveLength(1)
    expect(text(again)).toBe(text(first))
    expect(again.at(-1)).toEqual(first.at(-1))
    expect(await sessionsApi.listMessages(session.id)).toHaveLength(2)
  })

  it('같은 clientMessageId에 다른 본문이면 409 IDEMPOTENCY_CONFLICT', async () => {
    const session = await sessionsApi.createSession(newSession)
    const request = chatRequest('원래 질문')
    await collect(streamChat(session.id, request))

    const error = await collect(
      streamChat(session.id, { clientMessageId: request.clientMessageId, content: '바꾼 질문' }),
    ).catch((e: unknown) => e)

    expect(error).toMatchObject({ status: 409, code: 'IDEMPOTENCY_CONFLICT' })
  })

  it('같은 키로 생성 중에 다시 요청하면 409 STREAM_IN_PROGRESS', async () => {
    const session = await sessionsApi.createSession(newSession)
    const request = chatRequest('동시 요청')
    const running = collect(streamChat(session.id, request))

    const error = await collect(streamChat(session.id, request)).catch((e: unknown) => e)
    await running

    expect(error).toMatchObject({ status: 409, code: 'STREAM_IN_PROGRESS' })
  })

  it('__fail: eof면 done 없이 끊겨 StreamIncompleteError가 난다', async () => {
    const session = await sessionsApi.createSession(newSession)

    const error = await collect(streamChat(session.id, chatRequest('끊김', { __fail: 'eof' }))).catch(
      (e: unknown) => e,
    )

    expect(error).toBeInstanceOf(StreamIncompleteError)
  })

  it('__fail: error면 error 이벤트로 끝난다', async () => {
    const session = await sessionsApi.createSession(newSession)

    const events = await collect(streamChat(session.id, chatRequest('오류', { __fail: 'error' })))

    expect(events.at(-1)).toMatchObject({ type: 'error', code: 'RAG_UPSTREAM_ERROR' })
  })

  it('mock에 없는 세션(실서버 세션)에도 답한다', async () => {
    const events = await collect(streamChat('server-session-1', chatRequest('일반 질문')))

    expect(events.at(-1)?.type).toBe('done')
  })
})

describe('policies mock', () => {
  it('시군구를 고르면 그 시군구 + 그 시도 전체 + 전국 정책만, 같은 시도의 다른 시군구 전용 정책은 뺀다', async () => {
    const page = await policiesApi.searchPolicies({ region: '11680' })

    expect(ids(page.items)).toEqual(expect.arrayContaining(['MOCK-JOB-2', 'MOCK-HOUSING-2', 'MOCK-HOUSING-1']))
    expect(ids(page.items)).not.toContain('MOCK-ETC-1') // 마포구 전용
    expect(ids(page.items)).not.toContain('MOCK-WELFARE-1') // 경기도
    expect(page.totalElements).toBe(page.items.length)
  })

  it('"○○ 전체"를 고르면 그 시도의 모든 정책 + 전국', async () => {
    const page = await policiesApi.searchPolicies({ region: '11000' })

    expect(ids(page.items)).toEqual(expect.arrayContaining(['MOCK-JOB-2', 'MOCK-ETC-1', 'MOCK-PART-1', 'MOCK-JOB-1']))
    expect(ids(page.items)).not.toContain('MOCK-WELFARE-2')
  })

  it('카테고리로 거른다', async () => {
    const page = await policiesApi.searchPolicies({ category: 'HOUSING' })

    expect(page.items.length).toBeGreaterThan(0)
    expect(page.items.every((p) => p.category === 'HOUSING')).toBe(true)
  })

  it('모르는 지역 코드는 400 VALIDATION_FAILED, details[].field는 쿼리 이름', async () => {
    const error = await policiesApi.searchPolicies({ region: '99999' }).catch((e: unknown) => e)

    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_FAILED', details: [{ field: 'region' }] })
  })

  it('진행 중 → 예정 → 상시 → 정보 없음 → 마감 순으로 정렬하고 카드에 v1.0 표시 필드가 있다', async () => {
    const { items } = await policiesApi.searchPolicies()
    const order = ['OPEN', 'UPCOMING', 'ALWAYS_OPEN', 'UNKNOWN', 'CLOSED']

    const ranks = items.map((p) => order.indexOf(p.status))
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b))
    expect(new Set(items.map((p) => p.status))).toEqual(new Set(order))
    expect(items.map((p) => p.regionLabel)).toEqual(
      expect.arrayContaining(['전국', '서울특별시 강남구', '경기도 2곳', '서울특별시 외 1개 시도']),
    )
    // 진행 중은 마감 임박 순
    const open = items.filter((p) => p.status === 'OPEN').map((p) => p.applyEnd ?? '')
    expect(open).toEqual([...open].sort())
    // 조기 마감은 기간이 남아 있어도 CLOSED
    expect(items.find((p) => p.id === 'MOCK-ETC-1')).toMatchObject({ status: 'CLOSED', category: null })
  })

  it('키워드로 검색하고 상세를 조회한다(제출 서류는 문자열 하나)', async () => {
    const page = await policiesApi.searchPolicies({ keyword: '도약' })
    const detail = await policiesApi.getPolicy(page.items[0].id)

    expect(page.items).toHaveLength(1)
    expect(detail).toMatchObject({ id: page.items[0].id, requiredDocuments: expect.any(String), category: 'WELFARE' })
  })

  it('page·size가 잘못되면 기본값으로 처리한다', async () => {
    const page = await policiesApi.searchPolicies({ page: -1, size: 0 })

    expect(page).toMatchObject({ page: 0, size: 20 })
    expect(Number.isFinite(page.totalPages)).toBe(true)
  })

  it('없는 정책은 404 POLICY_NOT_FOUND', async () => {
    const error = await policiesApi.getPolicy('NOPE').catch((e: unknown) => e)

    expect(error).toMatchObject({ status: 404, code: 'POLICY_NOT_FOUND' })
  })

  it('점 세그먼트 id는 요청하지 않고 404로 거부한다(경로가 /api/로 정규화되는 것 방지)', async () => {
    for (const id of ['', '.', '..']) {
      const error = await policiesApi.getPolicy(id).catch((e: unknown) => e)
      expect(error).toMatchObject({ status: 404, code: 'POLICY_NOT_FOUND' })
    }
  })
})

describe('regions mock', () => {
  it('시도마다 첫 시군구가 "○○ 전체"이고 그 코드가 시도 코드와 같다', async () => {
    const regions = await regionsApi.listRegions()

    expect(regions.length).toBeGreaterThan(0)
    for (const sido of regions) {
      expect(sido.code).toMatch(/^\d{2}000$/)
      expect(sido.sigungu[0]).toEqual({ code: sido.code, name: `${sido.name} 전체` })
      for (const { code } of sido.sigungu) expect(code).toMatch(/^\d{5}$/)
    }
  })
})

describe('summary · guides · scraps mock', () => {
  it('대화 전이면 요약은 안내 문구, 추천은 프로필 지역 기준이고 마감은 뺀다', async () => {
    const session = await sessionsApi.createSession(newSession)

    const summary = await summaryApi.createSummary(session.id)
    const recommendations = await summaryApi.listRecommendations(session.id)

    expect(summary.summary).toBe('아직 나눈 대화가 없습니다.')
    expect(recommendations.length).toBeGreaterThan(0)
    expect(recommendations.length).toBeLessThanOrEqual(10)
    expect(recommendations.some((p) => p.status === 'CLOSED')).toBe(false)
    expect(ids(recommendations)).not.toContain('MOCK-WELFARE-2') // 경기도
  })

  it('대화 뒤 추천은 최근 답변의 분야로 좁힌다', async () => {
    const session = await sessionsApi.createSession(newSession)
    const events = await collect(streamChat(session.id, chatRequest('정책 알려줘')))
    const cards = events.find((e) => e.type === 'policies')
    const category = cards?.type === 'policies' ? cards.policies[0].category : undefined

    const recommendations = await summaryApi.listRecommendations(session.id)

    expect(category).toBeTruthy()
    expect(recommendations.length).toBeGreaterThan(0)
    expect(recommendations.every((p) => p.category === category)).toBe(true)
  })

  it('가이드 PDF 링크와 만료 시각을 돌려준다', async () => {
    const session = await sessionsApi.createSession(newSession)

    const guide = await guidesApi.createGuide(session.id, 'MOCK-HOUSING-1')

    expect(guide.policyId).toBe('MOCK-HOUSING-1')
    expect(guide.pdfUrl).toMatch(/^blob:/)
    expect(guide.expiresAt).toMatch(/\+09:00$/)
  })

  it('스크랩 추가는 멱등이고 삭제하면 목록에서 빠진다', async () => {
    const first = await scrapsApi.addScrap('MOCK-HOUSING-1')
    const again = await scrapsApi.addScrap('MOCK-HOUSING-1')

    expect(again).toEqual(first)
    expect(await scrapsApi.listScraps()).toEqual([first])

    await scrapsApi.removeScrap('MOCK-HOUSING-1')
    expect(await scrapsApi.listScraps()).toEqual([])

    // 점 세그먼트 id는 경로가 정규화되므로 요청 없이 거부한다
    for (const id of ['', '.', '..']) {
      const error = await scrapsApi.removeScrap(id).catch((e: unknown) => e)
      expect(error).toMatchObject({ status: 400, code: 'INVALID_POLICY_ID' })
    }
  })
})
