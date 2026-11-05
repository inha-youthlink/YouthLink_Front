// 지역 코드를 지역 목록에서 표시명으로 바꾸는 규칙을 검증한다
import { describe, expect, it } from 'vitest'
import type { SidoRegions } from '../../../api/types'
import { regionName } from './regionName'

const regions: SidoRegions[] = [
  {
    code: '11000',
    name: '서울특별시',
    sigungu: [
      { code: '11000', name: '서울특별시 전체' },
      { code: '11680', name: '강남구' },
    ],
  },
  { code: '36000', name: '세종특별자치시', sigungu: [{ code: '36000', name: '세종특별자치시 전체' }] },
]

describe('regionName', () => {
  it('시군구 코드는 "시도 시군구"로 보여 준다', () => {
    expect(regionName(regions, '11680')).toBe('서울특별시 강남구')
  })

  it('시도 전체 코드는 시도 이름만 보여 준다', () => {
    expect(regionName(regions, '11000')).toBe('서울특별시')
    expect(regionName(regions, '36000')).toBe('세종특별자치시')
  })

  it('목록에 없는 코드나 목록을 아직 못 받았으면 undefined', () => {
    expect(regionName(regions, '99999')).toBeUndefined()
    expect(regionName(undefined, '11680')).toBeUndefined()
  })
})
