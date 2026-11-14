// toSafeUrl(http·https)과 toSafePdfUrl(https·같은 출처 blob): 그 밖의 프로토콜·상대 경로·빈 값은 막는다
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toSafePdfUrl, toSafeUrl } from './safeUrl'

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

describe('toSafePdfUrl', () => {
  const blob = `blob:${window.location.origin}/0b6b3d0e-1111-2222-3333-444455556666`

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('같은 출처 경로는 절대 주소로 허용하고, 이 페이지 출처의 blob은 mock을 켰을 때만 허용한다', () => {
    expect(toSafePdfUrl('/api/guides/Xk3Qz.pdf')).toBe(`${window.location.origin}/api/guides/Xk3Qz.pdf`)
    expect(toSafePdfUrl(`${window.location.origin}/api/guides/Xk3Qz.pdf`)).toBe(
      `${window.location.origin}/api/guides/Xk3Qz.pdf`,
    )

    vi.stubEnv('VITE_MOCK_FEATURES', '')
    expect(toSafePdfUrl(blob)).toBeNull()

    vi.stubEnv('VITE_MOCK_FEATURES', 'guides,scraps')
    expect(toSafePdfUrl(blob)).toBe(blob)
  })

  it('다른 출처(https·프로토콜 상대 포함), 다른 출처 blob, javascript:, data:, 사용자 정보가 든 주소는 막는다', () => {
    expect(toSafePdfUrl('http://bucket.example.com/a.pdf')).toBeNull()
    expect(toSafePdfUrl('https://bucket.example.com/a.pdf')).toBeNull()
    expect(toSafePdfUrl('//evil.example/a.pdf')).toBeNull()
    vi.stubEnv('VITE_MOCK_FEATURES', 'all')
    expect(toSafePdfUrl('blob:https://evil.example/0b6b3d0e-1111-2222-3333-444455556666')).toBeNull()
    expect(toSafePdfUrl('javascript:alert(1)')).toBeNull()
    expect(toSafePdfUrl('data:application/pdf;base64,AAAA')).toBeNull()
    expect(toSafePdfUrl('https://user@bucket.example.com/a.pdf')).toBeNull()
    expect(toSafePdfUrl(null)).toBeNull()
  })
})
