// React 앱을 #root에 마운트하는 엔트리 포인트
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@kfonts/nanum-square-round/index.css'
import './index.css'
import App from './app/App.tsx'

// mock이 꺼져 있으면 MSW 코드를 불러오지 않는다(동적 import로 별도 청크)
async function enableMocking() {
  const features = import.meta.env.VITE_MOCK_FEATURES?.trim()
  if (!features) return
  const { startMocking } = await import('./mocks/browser')
  await startMocking(features)
}

enableMocking()
  .catch((error: unknown) => {
    console.error('[mock] MSW를 시작하지 못해 실서버로 요청합니다.', error)
  })
  .finally(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  })
