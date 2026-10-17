// Vitest 전역 설정: jest-dom 매처 등록과 테스트 간 DOM 정리
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})
