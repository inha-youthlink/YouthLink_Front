// 공개 API(RAG FastAPI) 호출 래퍼: base 경로, X-Client-Id 헤더, JSON 처리, ApiError 매핑
import { getClientId } from './clientId'
import type { ErrorBody, FieldError } from './types'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: FieldError[]

  constructor(status: number, code: string, message: string, details?: FieldError[]) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export type ApiRequestInit = Omit<RequestInit, 'body'> & { json?: unknown }

export function apiBase(): string {
  return import.meta.env.VITE_API_BASE || '/api'
}

function isJson(res: Response): boolean {
  return res.headers.get('content-type')?.includes('application/json') ?? false
}

function isErrorBody(value: unknown): value is ErrorBody {
  if (typeof value !== 'object' || value === null) return false
  const body = value as Record<string, unknown>
  return typeof body.code === 'string' && typeof body.message === 'string'
}

function statusMessage(status: number): string {
  if (status === 429) return '요청이 많아 잠시 후 다시 시도해 주세요.'
  if (status >= 502 && status <= 504) return '서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.'
  return `요청을 처리하지 못했습니다. (HTTP ${status})`
}

async function toApiError(res: Response): Promise<ApiError> {
  // 프록시(Traefik·Vite)가 만든 502·504 HTML처럼 계약 형식이 아닌 응답도 온다(계약 §1.5)
  if (isJson(res)) {
    const body: unknown = await res.json().catch(() => null)
    if (isErrorBody(body)) return new ApiError(res.status, body.code, body.message, body.details)
  }
  return new ApiError(res.status, `HTTP_${res.status}`, statusMessage(res.status))
}

/** 2xx 응답만 돌려주고, 그 외는 ApiError로 던진다. 본문 해석은 호출한 쪽이 한다. */
export async function apiRequest(path: string, init: ApiRequestInit = {}): Promise<Response> {
  const { json, headers: extraHeaders, ...rest } = init
  const headers = new Headers(extraHeaders)
  headers.set('X-Client-Id', getClientId())
  if (!headers.has('Accept')) headers.set('Accept', 'application/json')
  if (json !== undefined) headers.set('Content-Type', 'application/json')

  let res: Response
  try {
    res = await fetch(`${apiBase()}${path}`, {
      ...rest,
      headers,
      body: json === undefined ? undefined : JSON.stringify(json),
    })
  } catch (error) {
    if (init.signal?.aborted) throw error
    throw new ApiError(0, 'NETWORK_ERROR', '네트워크에 연결할 수 없습니다. 연결 상태를 확인해 주세요.')
  }

  if (!res.ok) throw await toApiError(res)
  return res
}

export async function apiFetch<T>(path: string, init?: ApiRequestInit): Promise<T> {
  const res = await apiRequest(path, init)
  if (res.status === 204) return undefined as T
  // 개발 서버는 프록시가 없을 때 /api 요청에도 index.html을 200으로 줄 수 있다
  const unexpected = () => new ApiError(res.status, 'UNEXPECTED_RESPONSE', '서버 응답 형식이 올바르지 않습니다.')
  if (!isJson(res)) throw unexpected()
  try {
    return (await res.json()) as T
  } catch {
    // content-type은 JSON인데 본문이 비었거나 잘린 경우
    throw unexpected()
  }
}
