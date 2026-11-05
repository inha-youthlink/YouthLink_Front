// mock 핸들러 공통 도구: 경로, 에러 응답, X-Client-Id 검증
import { HttpResponse } from 'msw'
import { apiBase } from '../api/client'
import type { FieldError } from '../api/types'
import { UUID_PATTERN } from '../shared/lib/uuid'

/** VITE_API_BASE 기준 경로. 대안 ①(절대 URL)로 바꿔도 mock이 같은 주소를 가로챈다 */
export function api(path: string): string {
  return `${apiBase()}${path}`
}

export function errorResponse(status: number, code: string, message: string, details?: FieldError[]) {
  return HttpResponse.json(details ? { code, message, details } : { code, message }, { status })
}

/** 헤더가 올바르면 clientId를, 아니면 계약 §1.2의 400 응답을 돌려준다 */
export function readClientId(request: Request): string | Response {
  const clientId = request.headers.get('X-Client-Id')
  if (!clientId || !UUID_PATTERN.test(clientId)) {
    return errorResponse(400, 'INVALID_CLIENT_ID', '사용자 식별값이 올바르지 않습니다.')
  }
  return clientId
}

export function sessionNotFound() {
  return errorResponse(404, 'SESSION_NOT_FOUND', '세션을 찾을 수 없습니다.')
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
