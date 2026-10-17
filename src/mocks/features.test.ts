// VITE_MOCK_FEATURES 해석 규칙을 검증한다
import { describe, expect, it } from 'vitest'
import { MOCK_FEATURES, parseMockFeatures } from './features'

describe('parseMockFeatures', () => {
  it('all이면 모든 기능을 켠다', () => {
    expect(parseMockFeatures('all')).toEqual({ features: [...MOCK_FEATURES], unknown: [] })
  })

  it('쉼표 목록은 공백과 대소문자를 정리하고 중복을 없앤다', () => {
    expect(parseMockFeatures(' Guides, scraps ,guides')).toEqual({
      features: ['guides', 'scraps'],
      unknown: [],
    })
  })

  it('빈 값이나 undefined면 아무것도 켜지 않는다', () => {
    expect(parseMockFeatures('')).toEqual({ features: [], unknown: [] })
    expect(parseMockFeatures(undefined)).toEqual({ features: [], unknown: [] })
  })

  it('알 수 없는 키는 unknown으로 분리한다', () => {
    expect(parseMockFeatures('chat,scrap')).toEqual({ features: ['chat'], unknown: ['scrap'] })
  })
})
