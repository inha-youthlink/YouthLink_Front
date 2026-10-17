// 앱 전역 QueryClient 생성. 4xx는 재시도해도 결과가 같으므로 바로 실패시킨다
import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '../api/client'

const MAX_RETRIES = 2

function shouldRetry(failureCount: number, error: Error): boolean {
  // 404면 곧바로 처음 화면으로 보내야 하고, 400·409·429도 같은 요청을 반복할 이유가 없다
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false
  return failureCount < MAX_RETRIES
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetry },
    },
  })
}
