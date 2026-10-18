// 스크랩 목록·추가·삭제 mock 핸들러 (X-Client-Id별 저장)
import { bypass, http, HttpResponse } from 'msw'
import type { PolicySummary, Scrap } from '../../api/types'
import { findPolicy, isClosed, kstNow, store, toSummary } from '../fixtures'
import { api, errorResponse, readClientId } from '../utils'

function scrapsOf(clientId: string): Map<string, Scrap> {
  const scraps = store.scraps.get(clientId) ?? new Map<string, Scrap>()
  store.scraps.set(clientId, scraps)
  return scraps
}

/** 진행 중(마감 임박 순) → 상시 → 마감. 클라이언트 낙관적 정렬(features/scrap/api/queries.ts)과 같은 규칙 */
function byDeadline(a: Scrap, b: Scrap): number {
  const rank = ({ policy }: Scrap) => (isClosed(policy) ? 2 : policy.applyEnd === null ? 1 : 0)
  return rank(a) - rank(b) || (a.policy.applyEnd ?? '').localeCompare(b.policy.applyEnd ?? '')
}

function isPolicyLike(value: unknown): value is PolicySummary {
  if (typeof value !== 'object' || value === null) return false
  const policy = value as Record<string, unknown>
  return ['id', 'title', 'category', 'region'].every((key) => typeof policy[key] === 'string')
}

/**
 * mock 정책에 없는 id는 실서버 정책 상세를 조회해 요약으로 저장한다.
 * 정책은 실서버, 스크랩만 mock(배포 기본값 guides,scraps)으로 써도 스크랩이 동작하게 한다
 */
async function lookupPolicy(policyId: string, request: Request): Promise<PolicySummary | undefined> {
  const mock = findPolicy(policyId)
  if (mock) return toSummary(mock)
  try {
    const res = await fetch(
      bypass(new Request(api(`/policies/${encodeURIComponent(policyId)}`), { headers: request.headers })),
    )
    if (!res.ok) return undefined
    const body: unknown = await res.json()
    if (!isPolicyLike(body)) return undefined
    const { id, title, category, region, applyStart = null, applyEnd = null } = body
    return { id, title, category, region, applyStart, applyEnd }
  } catch {
    // 실서버가 없거나 JSON이 아니면(개발 서버의 index.html 등) 모르는 정책으로 본다
    return undefined
  }
}

export const scrapHandlers = [
  http.get(api('/scraps'), ({ request }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    return HttpResponse.json([...scrapsOf(clientId).values()].sort(byDeadline))
  }),

  http.post(api('/scraps'), async ({ request }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    const body = (await request.json().catch(() => null)) as { policyId?: string } | null
    const policy = body?.policyId ? await lookupPolicy(body.policyId, request) : undefined
    if (!policy) return errorResponse(404, 'POLICY_NOT_FOUND', '정책을 찾을 수 없습니다.')

    const scraps = scrapsOf(clientId)
    const existing = scraps.get(policy.id)
    if (existing) return HttpResponse.json(existing)

    const scrap: Scrap = { policy, createdAt: kstNow() }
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
