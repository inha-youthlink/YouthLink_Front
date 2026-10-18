// toSafeUrl: http(s)만 통과시키고 javascript:·상대 경로·빈 값은 막는다
import { describe, expect, it } from 'vitest'
import { toSafeUrl } from './safeUrl'

describe('toSafeUrl', () => {
  it('http와 https 주소는 그대로 돌려준다', () => {
    expect(toSafeUrl('https://www.youthcenter.go.kr/policy?id=1')).toBe('https://www.youthcenter.go.kr/policy?id=1')
    expect(toSafeUrl('http://example.com')).toBe('http://example.com/')
  })

  it('javascript:·data: 같은 다른 프로토콜은 막는다', () => {
    expect(toSafeUrl('javascript:alert(1)')).toBeNull()
    expect(toSafeUrl(' JavaScript:alert(1)')).toBeNull()
    expect(toSafeUrl('data:text/html,<script>alert(1)</script>')).toBeNull()
  })

  it('사용자 정보로 목적지를 속이는 주소는 막는다', () => {
    expect(toSafeUrl('https://www.youthcenter.go.kr@evil.example/')).toBeNull()
    expect(toSafeUrl('https://user:pass@example.com/')).toBeNull()
  })

  it('해석할 수 없는 값과 빈 값은 null이다', () => {
    expect(toSafeUrl('/relative/path')).toBeNull()
    expect(toSafeUrl('')).toBeNull()
    expect(toSafeUrl(null)).toBeNull()
    expect(toSafeUrl(undefined)).toBeNull()
  })
})
