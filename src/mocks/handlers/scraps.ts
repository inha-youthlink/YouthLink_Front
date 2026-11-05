// 스크랩 목록·추가·삭제 mock 핸들러 (X-Client-Id별 저장)
import { bypass, http, HttpResponse } from 'msw'
import type { PolicySummary, Scrap } from '../../api/types'
import { byAvailability, findPolicy, kstNow, store, toSummary } from '../fixtures'
import { api, errorResponse, readClientId } from '../utils'

const MAX_POLICY_ID_LENGTH = 30

function scrapsOf(clientId: string): Map<string, Scrap> {
  const scraps = store.scraps.get(clientId) ?? new Map<string, Scrap>()
  store.scraps.set(clientId, scraps)
  return scraps
}

/** 계약 §4.6: 정책 검색과 같은 순서, 같은 그룹·같은 날짜는 최근에 스크랩한 것 먼저 */
function byScrapOrder(a: Scrap, b: Scrap): number {
  return byAvailability(a.policy, b.policy) || b.createdAt.localeCompare(a.createdAt)
}

function isPolicyLike(value: unknown): value is PolicySummary {
  if (typeof value !== 'object' || value === null) return false
  const policy = value as Record<string, unknown>
  return ['id', 'title', 'status'].every((key) => typeof policy[key] === 'string')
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
    // 상세를 그대로 담지 않고 카드(PolicySummary) 필드만 남긴다
    return toSummary(body)
  } catch {
    // 실서버가 없거나 JSON이 아니면(개발 서버의 index.html 등) 모르는 정책으로 본다
    return undefined
  }
}

export const scrapHandlers = [
  http.get(api('/scraps'), ({ request }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    return HttpResponse.json([...scrapsOf(clientId).values()].sort(byScrapOrder))
  }),

  http.post(api('/scraps'), async ({ request }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    const body = (await request.json().catch(() => null)) as { policyId?: string } | null
    const policyId = body?.policyId?.trim()
    if (!policyId || policyId.length > MAX_POLICY_ID_LENGTH) {
      return errorResponse(400, 'VALIDATION_FAILED', '입력값을 확인해 주세요.', [
        { field: 'policyId', reason: `1~${MAX_POLICY_ID_LENGTH}자로 보내 주세요.` },
      ])
    }
    const policy = await lookupPolicy(policyId, request)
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
