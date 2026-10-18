// 로딩 자리표시 테스트: 화면 낭독기에는 상태 문구만 읽히고 회색 줄은 숨긴다
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Skeleton } from './Skeleton'

describe('Skeleton', () => {
  it('상태 문구를 status로 알리고 자리표시 줄은 접근성 트리에서 숨긴다', () => {
    const { container } = render(<Skeleton lines={4} label="정책 정보를 불러오는 중…" />)

    expect(screen.getByRole('status')).toHaveTextContent('정책 정보를 불러오는 중…')
    expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(4)
  })
})
