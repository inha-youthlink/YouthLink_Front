// 대화 요약 mock 핸들러(계약 §4.3)
import { http, HttpResponse } from 'msw'
import { lookupSession, store } from '../fixtures'
import { api, readClientId, sessionNotFound, sleep } from '../utils'

const SUMMARY_DELAY_MS = 600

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
]
