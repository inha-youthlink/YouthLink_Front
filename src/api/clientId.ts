// 브라우저 단위 익명 사용자 ID(X-Client-Id)를 localStorage에 보관한다
import { createUuid, UUID_PATTERN } from '../shared/lib/uuid'

export const CLIENT_ID_STORAGE_KEY = 'youthlink.clientId'

// localStorage를 쓸 수 없을 때(차단된 저장소 등)만 쓰는 폴백
let memoryId: string | null = null

export function getClientId(): string {
  if (memoryId) return memoryId

  try {
    const stored = localStorage.getItem(CLIENT_ID_STORAGE_KEY)
    if (stored && UUID_PATTERN.test(stored)) return stored
  } catch {
    memoryId = createUuid()
    return memoryId
  }

  const id = createUuid()
  try {
    localStorage.setItem(CLIENT_ID_STORAGE_KEY, id)
  } catch {
    memoryId = id
  }
  return id
}

export function resetClientId(): void {
  memoryId = null
  try {
    localStorage.removeItem(CLIENT_ID_STORAGE_KEY)
  } catch {
    // 저장소를 쓸 수 없으면 메모리 값만 버리면 된다
  }
}
