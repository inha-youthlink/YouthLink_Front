// 스크랩 목록·추가·삭제 mock 핸들러 (X-Client-Id별 저장)
import { http, HttpResponse } from 'msw'
import type { Scrap } from '../../api/types'
import { findPolicy, kstNow, store, toSummary } from '../fixtures'
import { api, errorResponse, readClientId } from '../utils'

function scrapsOf(clientId: string): Map<string, Scrap> {
  const scraps = store.scraps.get(clientId) ?? new Map<string, Scrap>()
  store.scraps.set(clientId, scraps)
  return scraps
}

export const scrapHandlers = [
  http.get(api('/scraps'), ({ request }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    // 마감 임박 순, 상시 모집은 뒤로
    const sorted = [...scrapsOf(clientId).values()].sort((a, b) =>
      (a.policy.applyEnd ?? '9999').localeCompare(b.policy.applyEnd ?? '9999'),
    )
    return HttpResponse.json(sorted)
  }),

  http.post(api('/scraps'), async ({ request }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    const body = (await request.json().catch(() => null)) as { policyId?: string } | null
    // mock 정책 ID만 알 수 있다. 정책을 실서버에서 받는 경우 스크랩도 실서버를 써야 한다
    const policy = body?.policyId ? findPolicy(body.policyId) : undefined
    if (!policy) return errorResponse(404, 'POLICY_NOT_FOUND', '정책을 찾을 수 없습니다.')

    const scraps = scrapsOf(clientId)
    const existing = scraps.get(policy.id)
    if (existing) return HttpResponse.json(existing)

    const scrap: Scrap = { policy: toSummary(policy), createdAt: kstNow() }
    scraps.set(policy.id, scrap)
    return HttpResponse.json(scrap, { status: 201 })
  }),

  http.delete(api('/scraps/:policyId'), ({ request, params }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    scrapsOf(clientId).delete(String(params.policyId))
    return new HttpResponse(null, { status: 204 })
  }),
]
