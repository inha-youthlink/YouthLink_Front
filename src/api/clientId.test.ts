// 익명 클라이언트 ID의 생성·재사용·폴백·초기화를 검증한다
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UUID_PATTERN } from '../shared/lib/uuid'
import { CLIENT_ID_STORAGE_KEY, getClientId, resetClientId } from './clientId'

describe('clientId', () => {
  beforeEach(() => {
    localStorage.clear()
    resetClientId()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('저장된 값이 없으면 UUID를 만들어 localStorage에 저장한다', () => {
    const id = getClientId()

    expect(id).toMatch(UUID_PATTERN)
    expect(localStorage.getItem(CLIENT_ID_STORAGE_KEY)).toBe(id)
  })

  it('저장된 값이 있으면 그대로 재사용한다', () => {
    const stored = '11111111-2222-4333-8444-555555555555'
    localStorage.setItem(CLIENT_ID_STORAGE_KEY, stored)

    expect(getClientId()).toBe(stored)
    expect(getClientId()).toBe(stored)
  })

  it('저장된 값이 UUID 형식이 아니면 새로 만든다', () => {
    localStorage.setItem(CLIENT_ID_STORAGE_KEY, 'tampered')

    const id = getClientId()

    expect(id).toMatch(UUID_PATTERN)
    expect(localStorage.getItem(CLIENT_ID_STORAGE_KEY)).toBe(id)
  })

  it('localStorage를 쓸 수 없으면 메모리에 두고 같은 값을 돌려준다', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })

    const first = getClientId()

    expect(first).toMatch(UUID_PATTERN)
    expect(getClientId()).toBe(first)
  })

  it('저장은 실패하지만 읽기는 되는 경우에도 메모리 값을 유지한다', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })

    const first = getClientId()

    expect(getClientId()).toBe(first)
  })

  it('resetClientId는 저장된 값을 지워 다음 호출에서 새 ID를 만든다', () => {
    const before = getClientId()

    resetClientId()

    expect(localStorage.getItem(CLIENT_ID_STORAGE_KEY)).toBeNull()
    const after = getClientId()
    expect(after).toMatch(UUID_PATTERN)
    expect(after).not.toBe(before)
  })

  it('저장소를 쓸 수 없을 때 resetClientId는 메모리 값도 버린다', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    const before = getClientId()

    resetClientId()

    expect(getClientId()).not.toBe(before)
  })
})
