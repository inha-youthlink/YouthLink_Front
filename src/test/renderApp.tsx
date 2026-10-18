// UI 테스트 공용 도구: MSW mock API 서버와, 라우터·QueryClient를 갖춘 앱 렌더링
import { QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest'
import { resetClientId } from '../api/clientId'
import { createQueryClient } from '../app/queryClient'
import { routes } from '../app/routes'
import { useToastStore } from '../shared/ui/toastStore'
import { useUiStore } from '../shared/ui/uiStore'

// 핸들러 경로가 import 시점의 VITE_API_BASE로 정해지고, Node fetch는 상대 URL을 못 쓰므로 절대 URL로 바꾼 뒤 불러온다
vi.stubEnv('VITE_API_BASE', 'http://localhost/api')
const { setupServer } = await import('msw/node')
const { handlersByFeature } = await import('../mocks/handlers')

export const server = setupServer(...Object.values(handlersByFeature).flat())

/** 테스트 파일 최상단에서 호출한다. mock 서버를 켜고 테스트마다 ID·UI 상태를 초기화한다 */
export function setupMockApi(): void {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
  beforeEach(() => {
    // mock 저장소는 X-Client-Id별로 나뉘므로 새 ID면 이전 테스트의 세션이 보이지 않는다
    resetClientId()
    useUiStore.setState({ isDrawerOpen: false, isNewChatOpen: false, isPolicySearchOpen: false, detailPolicyId: null })
    useToastStore.setState({ toasts: [] })
  })
  afterEach(() => server.resetHandlers())
  afterAll(() => {
    server.close()
    vi.unstubAllEnvs()
  })
}

export function renderApp(path = '/') {
  const queryClient = createQueryClient()
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
  return { router, queryClient, user }
}
