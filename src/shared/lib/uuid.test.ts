// UUID v4 생성기와 비보안 컨텍스트 폴백을 검증한다
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createUuid, UUID_PATTERN } from './uuid'

describe('createUuid', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('UUID v4 형식의 서로 다른 값을 만든다', () => {
    const a = createUuid()
    const b = createUuid()

    expect(a).toMatch(UUID_PATTERN)
    expect(a).not.toBe(b)
  })

  it('randomUUID가 없으면 getRandomValues로 v4 UUID를 만든다', () => {
    const realCrypto = globalThis.crypto
    vi.stubGlobal('crypto', {
      getRandomValues: (array: Uint8Array<ArrayBuffer>) => realCrypto.getRandomValues(array),
    })

    const id = createUuid()

    expect(id).toMatch(UUID_PATTERN)
    expect(id[14]).toBe('4')
    expect('89ab').toContain(id[19])
  })
})
