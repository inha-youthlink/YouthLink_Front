// 대화 요약·추천 정책 mock 핸들러(계약 §4.2·§4.3)
import { http, HttpResponse } from 'msw'
import type { ApplicationStatus, Category, Message, PolicySummary } from '../../api/types'
import { isClosed, lookupSession, matchesRegion, policies, store, toSummary } from '../fixtures'
import { api, readClientId, sessionNotFound, sleep } from '../utils'

const SUMMARY_DELAY_MS = 600
const MAX_RECOMMENDATIONS = 10
const RECENT_ANSWERS = 3

/** 추천은 신청 가능한 정책 먼저: 진행 중 → 상시 → 예정 → 정보 없음(정책 검색 정렬과 다름) */
const RECOMMENDATION_RANK: Partial<Record<ApplicationStatus, number>> = { OPEN: 0, ALWAYS_OPEN: 1, UPCOMING: 2, UNKNOWN: 3 }

function byRecommendation(a: PolicySummary, b: PolicySummary): number {
  const rank = (p: PolicySummary) => RECOMMENDATION_RANK[p.status] ?? 9
  const date = (p: PolicySummary) => (p.status === 'UPCOMING' ? p.applyStart : p.applyEnd) ?? '9999'
  return rank(a) - rank(b) || date(a).localeCompare(date(b))
}

/** 최근 답변 3개의 분야 중 가장 많이 나온 것(같으면 더 최근 것). mock은 답변의 첫 카드 분야를 그 답변의 분야로 본다 */
function recentCategory(messages: Message[]): Category | null {
  const recent = messages
    .filter((m) => m.role === 'assistant')
    .slice(-RECENT_ANSWERS)
    .reverse()
    .map((m) => m.policies?.[0]?.category ?? null)
    .filter((category): category is Category => category !== null)
  let best: Category | null = null
  let bestCount = 0
  for (const category of recent) {
    const count = recent.filter((c) => c === category).length
    // recent는 최근 순이라 처음 만난 것이 같은 개수 중 더 최근이다
    if (count > bestCount) [best, bestCount] = [category, count]
  }
  return best
}

export const summaryHandlers = [
  http.post(api('/sessions/:sessionId/summary'), async ({ request, params }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    const sessionId = String(params.sessionId)
    const found = lookupSession(clientId, sessionId)
    if (found.kind === 'foreign') return sessionNotFound()

    const count = store.messages.get(sessionId)?.length ?? 0
    // 대화가 없으면 LLM을 부르지 않고 바로 답한다
    if (count === 0) return HttpResponse.json({ summary: '아직 나눈 대화가 없습니다.' })

    await sleep(SUMMARY_DELAY_MS)
    return HttpResponse.json({
      summary: `메시지 ${count}개를 주고받으며 조건에 맞는 정책을 살펴보았습니다.\n신청 기간이 임박한 정책부터 확인해 보시기 바랍니다. (mock 요약)`,
    })
  }),

  http.get(api('/sessions/:sessionId/recommendations'), ({ request, params }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    const sessionId = String(params.sessionId)
    const found = lookupSession(clientId, sessionId)
    if (found.kind === 'foreign') return sessionNotFound()

    const session = found.kind === 'owned' ? found.session : undefined
    const category = recentCategory(store.messages.get(sessionId) ?? [])
    const recommended = policies
      .map(toSummary)
      .filter((p) => !isClosed(p))
      .filter((p) => !session || matchesRegion(p.id, session.profile.region))
      // 분야 정책이 적어도 다른 분야로 채우지 않는다
      .filter((p) => !category || p.category === category)
      .sort(byRecommendation)
      .slice(0, MAX_RECOMMENDATIONS)
    return HttpResponse.json(recommended)
  }),
]
