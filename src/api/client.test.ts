// apiFetch의 헤더 부착, base 경로, 응답·에러 매핑을 검증한다
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiFetch } from './client'
import { getClientId } from './clientId'

const fetchMock = vi.fn<typeof fetch>()

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function lastCall() {
  const [url, init] = fetchMock.mock.calls.at(-1)!
  return { url: String(url), init: init!, headers: new Headers(init!.headers) }
}

describe('apiFetch', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('기본 base(/api)에 경로를 붙이고 X-Client-Id와 Accept 헤더를 보낸다', async () => {
    vi.stubEnv('VITE_API_BASE', '')
    fetchMock.mockResolvedValue(jsonResponse([]))

    await apiFetch('/sessions')

    const { url, headers } = lastCall()
    expect(url).toBe('/api/sessions')
    expect(headers.get('X-Client-Id')).toBe(getClientId())
    expect(headers.get('Accept')).toBe('application/json')
  })

  it('VITE_API_BASE가 있으면 그 값을 base로 쓴다', async () => {
    vi.stubEnv('VITE_API_BASE', 'https://1-2-3-4.sslip.io/api')
    fetchMock.mockResolvedValue(jsonResponse([]))

    await apiFetch('/policies')

    expect(lastCall().url).toBe('https://1-2-3-4.sslip.io/api/policies')
  })

  it('json 옵션은 직렬화해 Content-Type과 함께 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ id: 's1' }, 201))

    const result = await apiFetch<{ id: string }>('/sessions', {
      method: 'POST',
      json: { category: 'HOUSING' },
    })

    const { init, headers } = lastCall()
    expect(init.method).toBe('POST')
    expect(init.body).toBe('{"category":"HOUSING"}')
    expect(headers.get('Content-Type')).toBe('application/json')
    expect(result).toEqual({ id: 's1' })
  })

  it('204 응답은 undefined를 돌려준다', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

    await expect(apiFetch('/scraps/p1', { method: 'DELETE' })).resolves.toBeUndefined()
  })

  it('성공 응답이 JSON이 아니면(index.html 폴백 등) ApiError를 던진다', async () => {
    fetchMock.mockResolvedValue(
      new Response('<!doctype html>', { status: 200, headers: { 'Content-Type': 'text/html' } }),
    )

    const error = await apiFetch('/sessions').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 200, code: 'UNEXPECTED_RESPONSE' })
  })

  it('JSON이라고 했지만 본문이 깨져 있으면 UNEXPECTED_RESPONSE', async () => {
    fetchMock.mockResolvedValue(
      new Response('{"id":', { status: 200, headers: { 'Content-Type': 'application/json' } }),
    )

    const error = await apiFetch('/sessions').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 200, code: 'UNEXPECTED_RESPONSE' })
  })

  it('에러 JSON은 code, message, details를 그대로 담는다', async () => {
    const details = [{ field: 'profile.age', reason: '15~39 사이여야 합니다.' }]
    fetchMock.mockResolvedValue(
      jsonResponse({ code: 'VALIDATION_FAILED', message: '입력값을 확인해 주세요.', details }, 400),
    )

    const error = await apiFetch('/sessions').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 400,
      code: 'VALIDATION_FAILED',
      message: '입력값을 확인해 주세요.',
      details,
    })
  })

  it('JSON이 아닌 에러 응답은 상태 코드로 ApiError를 만든다', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>504 Gateway Timeout</html>', {
        status: 504,
        headers: { 'Content-Type': 'text/html' },
      }),
    )

    const error = await apiFetch('/sessions').catch((e: unknown) => e)

    expect(error).toMatchObject({ status: 504, code: 'HTTP_504' })
    expect((error as ApiError).message).toContain('서버')
  })

  it('JSON이지만 에러 형식이 아니면 상태 코드로 처리한다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ timestamp: 1, error: 'Method Not Allowed' }, 405))

    const error = await apiFetch('/sessions').catch((e: unknown) => e)

    expect(error).toMatchObject({ status: 405, code: 'HTTP_405' })
  })

  it('429는 요청이 많다는 메시지를 준다', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 429 }))

    const error = await apiFetch('/sessions').catch((e: unknown) => e)

    expect(error).toMatchObject({ status: 429, code: 'HTTP_429' })
    expect((error as ApiError).message).toContain('요청이 많')
  })

  it('네트워크 실패는 status 0의 NETWORK_ERROR로 바꾼다', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    const error = await apiFetch('/sessions').catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' })
  })

  it('중단된 요청은 AbortError를 그대로 던진다', async () => {
    const controller = new AbortController()
    controller.abort()
    fetchMock.mockRejectedValue(new DOMException('aborted', 'AbortError'))

    const error = await apiFetch('/sessions', { signal: controller.signal }).catch((e: unknown) => e)

    expect(error).not.toBeInstanceOf(ApiError)
    expect((error as DOMException).name).toBe('AbortError')
  })
})
