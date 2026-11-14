// 정책 검색·상세 mock 핸들러
import { http, HttpResponse } from 'msw'
import { compareByAvailability } from '../../features/policy/model/policyOrder'
import { findPolicy, isKnownRegion, lookupSession, matchesRegion, policies, toSummary } from '../fixtures'
import { api, errorResponse, readClientId, sessionNotFound } from '../utils'

const DEFAULT_PAGE_SIZE = 20

function intParam(raw: string | null, fallback: number, min: number): number {
  const value = Number(raw)
  return raw !== null && Number.isInteger(value) && value >= min ? value : fallback
}

export const policyHandlers = [
  http.get(api('/policies'), ({ request }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    const params = new URL(request.url).searchParams
    const keyword = params.get('keyword')?.trim()
    const category = params.get('category')
    const sessionId = params.get('sessionId')
    const page = intParam(params.get('page'), 0, 0)
    const size = intParam(params.get('size'), DEFAULT_PAGE_SIZE, 1)
    if (sessionId && params.get('region')) {
      return errorResponse(400, 'VALIDATION_FAILED', '입력값을 확인해 주세요.', [
        { field: 'region', reason: 'sessionId와 함께 쓸 수 없습니다.' },
      ])
    }
    // 채팅방 안 검색(계약 §4.4)은 세션 프로필로 거른다. mock은 추천처럼 지역만 본다
    let region = params.get('region')
    if (sessionId) {
      const found = lookupSession(clientId, sessionId)
      if (found.kind === 'foreign') return sessionNotFound()
      region = found.kind === 'owned' ? found.session.profile.region : null
    }
    if (region && !isKnownRegion(region)) {
      return errorResponse(400, 'VALIDATION_FAILED', '입력값을 확인해 주세요.', [
        { field: 'region', reason: '알 수 없는 지역 코드입니다.' },
      ])
    }

    const matched = policies
      .filter((p) => !keyword || p.title.includes(keyword) || p.summary.includes(keyword))
      .filter((p) => !category || p.category === category)
      // 고른 시군구 + 그 시도 전체 + 전국 정책(계약 §2.2)
      .filter((p) => !region || matchesRegion(p.id, region))
      .map(toSummary)
      .sort(compareByAvailability)

    return HttpResponse.json({
      items: matched.slice(page * size, (page + 1) * size),
      page,
      size,
      totalElements: matched.length,
      totalPages: Math.ceil(matched.length / size),
    })
  }),

  http.get(api('/policies/:policyId'), ({ request, params }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    const policy = findPolicy(String(params.policyId))
    return policy
      ? HttpResponse.json(policy)
      : errorResponse(404, 'POLICY_NOT_FOUND', '정책을 찾을 수 없습니다.')
  }),
]
