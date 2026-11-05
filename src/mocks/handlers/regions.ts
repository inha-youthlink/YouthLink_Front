// 지역 목록 mock 핸들러. 사용자마다 같은 응답이라 X-Client-Id는 형식만 확인한다
import { http, HttpResponse } from 'msw'
import { regions } from '../regions'
import { api, readClientId } from '../utils'

export const regionHandlers = [
  http.get(api('/regions'), ({ request }) => {
    const clientId = readClientId(request)
    if (clientId instanceof Response) return clientId
    return HttpResponse.json(regions)
  }),
]
