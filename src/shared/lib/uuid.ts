// UUID v4 생성기. 비보안 컨텍스트에서도 동작하도록 폴백을 둔다

export function createUuid(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()

  // http LAN 주소(휴대폰 실기기 확인 등)에서는 randomUUID가 없어 getRandomValues로 만든다
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
