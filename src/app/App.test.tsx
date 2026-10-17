// 테스트 환경(jsdom·Testing Library·jest-dom) 동작을 확인하는 스모크 테스트
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('YouthLink 로고를 대체 텍스트와 함께 렌더링한다', () => {
    render(<App />)

    expect(screen.getByRole('img', { name: 'YouthLink' })).toBeInTheDocument()
  })
})
