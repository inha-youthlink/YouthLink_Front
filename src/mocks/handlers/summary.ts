// 대화 요약·추천 정책 mock 핸들러
import { http, HttpResponse } from 'msw'
import { byAvailability, CATEGORY_LABEL, isClosed, lookupSession, policies, store, toSummary } from '../fixtures'
import { api, readClientId, sessionNotFound, sleep } from '../utils'

const SUMMARY_DELAY_MS = 600
const MAX_RECOMMENDATIONS = 10

export const summaryHandlers = [
  http.post(api('/sessions/:sessionId/summary'), async ({ request, params }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    const sessionId = String(params.sessionId)
    const found = lookupSession(clientId, sessionId)
    if (found.kind === 'foreign') return sessionNotFound()

    await sleep(SUMMARY_DELAY_MS)
    const count = store.messages.get(sessionId)?.length ?? 0
    const topic = found.kind === 'owned' ? `${CATEGORY_LABEL[found.session.category]} 분야` : '정책'
    return HttpResponse.json({
      summary: `${topic} 상담에서 메시지 ${count}개를 주고받았습니다. 신청 기간이 임박한 정책부터 확인해 보세요. (mock 요약)`,
    })
  }),

  http.get(api('/sessions/:sessionId/recommendations'), ({ request, params }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId

    const found = lookupSession(clientId, String(params.sessionId))
    if (found.kind === 'foreign') return sessionNotFound()

    const session = found.kind === 'owned' ? found.session : undefined
    const recommended = policies
      .map(toSummary)
      .filter((p) => !isClosed(p))
      .filter((p) => !session || p.category === session.category)
      .filter((p) => !session || p.region === 'NATIONWIDE' || p.region === session.profile.region)
      .sort(byAvailability)
      .slice(0, MAX_RECOMMENDATIONS)
    return HttpResponse.json(recommended)
  }),
]
