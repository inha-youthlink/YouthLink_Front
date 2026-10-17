// 브라우저에서 선택한 기능의 mock만 Service Worker로 켠다
import { setupWorker } from 'msw/browser'
import { parseMockFeatures } from './features'
import { handlersByFeature } from './handlers'

export async function startMocking(raw: string): Promise<void> {
  const { features, unknown } = parseMockFeatures(raw)
  if (unknown.length > 0) {
    console.warn(`[mock] 알 수 없는 VITE_MOCK_FEATURES 값을 무시합니다: ${unknown.join(', ')}`)
  }
  if (features.length === 0) return

  const worker = setupWorker(...features.flatMap((feature) => handlersByFeature[feature]))
  // 등록하지 않은 기능의 요청은 실서버로 그대로 보낸다
  await worker.start({ onUnhandledFrame: 'bypass' })
}
