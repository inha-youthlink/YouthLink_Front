// 서버가 준 외부 링크·PDF 주소를 href에 넣기 전에 허용된 프로토콜만 통과시킨다(javascript: 등 차단)
export function toSafeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  try {
    const url = new URL(raw)
    // https://정상도메인@다른도메인/ 처럼 사용자 정보로 목적지를 속이는 주소는 막는다
    if (url.username || url.password) return null
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

/**
 * 신청 가이드 PDF 주소. 실서버는 S3 presigned URL(https)이고, mock은 이 페이지가 만든 blob URL이다.
 * blob은 mock을 켠 빌드에서, 이 페이지와 같은 출처일 때만 허용한다(다른 출처 blob은 이 페이지가 만든 것이 아님)
 */
export function toSafePdfUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (url.username || url.password) return null
    if (url.protocol === 'https:') return url.href
    const isMockEnabled = Boolean(import.meta.env.VITE_MOCK_FEATURES?.trim())
    return isMockEnabled && url.protocol === 'blob:' && url.origin === window.location.origin ? url.href : null
  } catch {
    return null
  }
}
