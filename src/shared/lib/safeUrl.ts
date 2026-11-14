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
 * 신청 가이드 PDF 주소. 실서버는 같은 출처 경로(`/api/guides/{token}.pdf`, 계약 4.7)이고, mock은 이 페이지가 만든 blob URL이다.
 * 이 페이지와 같은 출처만 허용한다(페이지와 같은 프로토콜이라 http 배포에서도 새로 노출되는 것이 없다).
 * blob은 mock을 켠 빌드에서만 허용한다(다른 출처 blob은 이 페이지가 만든 것이 아님)
 */
export function toSafePdfUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  try {
    const url = new URL(raw, window.location.href)
    if (url.username || url.password) return null
    if ((url.protocol === 'https:' || url.protocol === 'http:') && url.origin === window.location.origin) return url.href
    const isMockEnabled = Boolean(import.meta.env.VITE_MOCK_FEATURES?.trim())
    return isMockEnabled && url.protocol === 'blob:' && url.origin === window.location.origin ? url.href : null
  } catch {
    return null
  }
}
