// 신청 마감 D-day(KST 기준)와 신청 기간 표시 테스트
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatApplyPeriod, getDday } from './dday'

describe('getDday', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // 2026-10-17 12:00 KST
    vi.setSystemTime(new Date('2026-10-17T03:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('마감까지 남은 일수를 D-n으로 표시하고 7일 이하는 임박으로 본다', () => {
    expect(getDday('2026-10-24')).toEqual({ label: 'D-7', isUrgent: true, isClosed: false })
    expect(getDday('2026-10-25')).toEqual({ label: 'D-8', isUrgent: false, isClosed: false })
  })

  it('마감 당일은 D-Day이고 임박이다', () => {
    expect(getDday('2026-10-17')).toEqual({ label: 'D-Day', isUrgent: true, isClosed: false })
  })

  it('마감이 지나면 마감으로 표시한다', () => {
    expect(getDday('2026-10-16')).toEqual({ label: '마감', isUrgent: false, isClosed: true })
  })

  it('마감일이 없으면 상시 모집이다', () => {
    expect(getDday(null)).toEqual({ label: '상시', isUrgent: false, isClosed: false })
  })

  it('UTC 날짜가 아니라 KST 자정을 기준으로 하루가 바뀐다', () => {
    // 2026-10-17 23:59 KST → 아직 17일
    vi.setSystemTime(new Date('2026-10-17T14:59:00Z'))
    expect(getDday('2026-10-17').label).toBe('D-Day')

    // 2026-10-18 00:00 KST(UTC로는 아직 17일) → 18일
    vi.setSystemTime(new Date('2026-10-17T15:00:00Z'))
    expect(getDday('2026-10-17').label).toBe('마감')
    expect(getDday('2026-10-18').label).toBe('D-Day')
  })

  it('형식이 잘못된 날짜는 D-day를 표시하지 않는다', () => {
    expect(getDday('2026/10/20')).toEqual({ label: '', isUrgent: false, isClosed: false })
  })
})

describe('formatApplyPeriod', () => {
  it('시작일과 마감일을 점으로 구분해 보여 준다', () => {
    expect(formatApplyPeriod('2026-09-01', '2026-09-30')).toBe('2026.09.01 ~ 2026.09.30')
  })

  it('마감일이 없으면 상시 모집이다', () => {
    expect(formatApplyPeriod('2026-09-01', null)).toBe('상시 모집')
    expect(formatApplyPeriod(null, null)).toBe('상시 모집')
  })

  it('시작일이 없으면 마감일만 보여 준다', () => {
    expect(formatApplyPeriod(null, '2026-09-30')).toBe('~ 2026.09.30')
  })
})
