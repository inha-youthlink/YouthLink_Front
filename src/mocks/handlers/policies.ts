// 정책 검색·상세 mock 핸들러
import { http, HttpResponse } from 'msw'
import { byAvailability, findPolicy, policies, toSummary } from '../fixtures'
import { api, errorResponse, readClientId } from '../utils'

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
    const region = params.get('region')
    const page = intParam(params.get('page'), 0, 0)
    const size = intParam(params.get('size'), DEFAULT_PAGE_SIZE, 1)

    const matched = policies
      .filter((p) => !keyword || p.title.includes(keyword) || p.summary.includes(keyword))
      .filter((p) => !category || p.category === category)
      // 전국 정책은 지역 필터와 무관하게 포함한다(계약 §2.2)
      .filter((p) => !region || p.region === region || p.region === 'NATIONWIDE')
      .map(toSummary)
      .sort(byAvailability)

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
