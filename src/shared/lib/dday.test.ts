// 신청 마감 D-day(KST 기준)와 신청 기간 표시 테스트
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ApplicationStatus } from '../../api/types'
import { formatApplyPeriod, policyDday } from './dday'

const policy = (status: ApplicationStatus | string, applyStart: string | null, applyEnd: string | null) => ({
  status: status as ApplicationStatus,
  applyStart,
  applyEnd,
})

describe('policyDday', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // 2026-10-17 12:00 KST
    vi.setSystemTime(new Date('2026-10-17T03:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('OPEN은 마감일까지 D-n이고 7일 이하는 임박이다', () => {
    expect(policyDday(policy('OPEN', '2026-10-01', '2026-10-24'))).toEqual({
      label: 'D-7',
      isUrgent: true,
      isClosed: false,
    })
    expect(policyDday(policy('OPEN', null, '2026-10-17')).label).toBe('D-Day')
    expect(policyDday(policy('OPEN', null, '2026-10-25')).isUrgent).toBe(false)
  })

  it('OPEN인데 마감일이 없거나 이미 지났으면 D-day를 표시하지 않는다(서버 status를 믿는다)', () => {
    expect(policyDday(policy('OPEN', '2026-10-01', null))).toEqual({ label: '', isUrgent: false, isClosed: false })
    expect(policyDday(policy('OPEN', null, '2026-10-16'))).toEqual({ label: '', isUrgent: false, isClosed: false })
  })

  it('UPCOMING은 시작일까지 "시작 D-n"이고 임박으로 보지 않는다', () => {
    expect(policyDday(policy('UPCOMING', '2026-10-20', '2026-11-30'))).toEqual({
      label: '시작 D-3',
      isUrgent: false,
      isClosed: false,
    })
    expect(policyDday(policy('UPCOMING', '2026-10-17', null)).label).toBe('오늘 시작')
    expect(policyDday(policy('UPCOMING', null, '2026-11-30')).label).toBe('')
  })

  it('ALWAYS_OPEN은 상시, CLOSED는 기간이 남았어도 마감이다', () => {
    expect(policyDday(policy('ALWAYS_OPEN', null, null))).toEqual({ label: '상시', isUrgent: false, isClosed: false })
    expect(policyDday(policy('CLOSED', '2026-10-01', '2026-10-30'))).toEqual({
      label: '마감',
      isUrgent: false,
      isClosed: true,
    })
  })

  it('UNKNOWN이나 모르는 status는 아무것도 표시하지 않는다', () => {
    expect(policyDday(policy('UNKNOWN', null, null))).toEqual({ label: '', isUrgent: false, isClosed: false })
    expect(policyDday(policy('PAUSED', null, '2026-10-20'))).toEqual({ label: '', isUrgent: false, isClosed: false })
  })

  it('UTC 날짜가 아니라 KST 자정을 기준으로 하루가 바뀐다', () => {
    // 2026-10-17 23:59 KST → 아직 17일
    vi.setSystemTime(new Date('2026-10-17T14:59:00Z'))
    expect(policyDday(policy('OPEN', null, '2026-10-18')).label).toBe('D-1')

    // 2026-10-18 00:00 KST(UTC로는 아직 17일) → 18일
    vi.setSystemTime(new Date('2026-10-17T15:00:00Z'))
    expect(policyDday(policy('OPEN', null, '2026-10-18')).label).toBe('D-Day')
    expect(policyDday(policy('UPCOMING', '2026-10-18', null)).label).toBe('오늘 시작')
  })

  it('형식이 잘못된 날짜는 D-day를 표시하지 않는다', () => {
    expect(policyDday(policy('OPEN', null, '2026/10/20'))).toEqual({ label: '', isUrgent: false, isClosed: false })
  })
})

describe('formatApplyPeriod', () => {
  it('시작일과 마감일을 점으로 구분해 보여 준다', () => {
    expect(formatApplyPeriod(policy('OPEN', '2026-09-01', '2026-09-30'))).toBe('2026.09.01 ~ 2026.09.30')
  })

  it('상시 모집은 날짜와 관계없이 상시 모집이다', () => {
    expect(formatApplyPeriod(policy('ALWAYS_OPEN', null, null))).toBe('상시 모집')
  })

  it('날짜가 없고 상시도 아니면 기간 정보 없음이다(날짜만으로는 상시와 구분할 수 없음)', () => {
    expect(formatApplyPeriod(policy('UNKNOWN', null, null))).toBe('기간 정보 없음')
    expect(formatApplyPeriod(policy('CLOSED', null, null))).toBe('기간 정보 없음')
  })

  it('한쪽 날짜만 있으면 있는 쪽만 보여 준다', () => {
    expect(formatApplyPeriod(policy('OPEN', null, '2026-09-30'))).toBe('~ 2026.09.30')
    expect(formatApplyPeriod(policy('OPEN', '2026-09-01', null))).toBe('2026.09.01 ~')
  })
})
