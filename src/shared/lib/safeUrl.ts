// 서버가 준 외부 링크 주소를 href에 넣기 전에 http(s)만 통과시킨다(javascript: 등 차단)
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
