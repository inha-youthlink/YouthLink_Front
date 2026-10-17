// 정책 신청 마감 D-day(KST 기준 날짜 차이)와 신청 기간 표시 문자열
import type { ISODate } from '../../api/types'

const DAY_MS = 24 * 60 * 60 * 1000
const KST_OFFSET_MS = 9 * 60 * 60 * 1000
/** 이 일수 이하로 남으면 마감 임박으로 강조한다 */
export const URGENT_DAYS = 7

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

export interface Dday {
  /** 'D-3', 'D-Day', '마감', '상시'. 날짜 형식이 잘못되면 빈 문자열 */
  label: string
  isUrgent: boolean
  isClosed: boolean
}

function toUtcDay(date: ISODate): number | null {
  const match = ISO_DATE_PATTERN.exec(date)
  if (!match) return null
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

/** 브라우저 시간대와 관계없이 한국 날짜 기준 '오늘'(UTC 자정 값) */
function todayInKst(): number {
  const kst = new Date(Date.now() + KST_OFFSET_MS)
  return Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate())
}

export function getDday(applyEnd: ISODate | null): Dday {
  if (applyEnd === null) return { label: '상시', isUrgent: false, isClosed: false }

  const end = toUtcDay(applyEnd)
  if (end === null) return { label: '', isUrgent: false, isClosed: false }

  const daysLeft = Math.round((end - todayInKst()) / DAY_MS)
  if (daysLeft < 0) return { label: '마감', isUrgent: false, isClosed: true }
  return {
    label: daysLeft === 0 ? 'D-Day' : `D-${daysLeft}`,
    isUrgent: daysLeft <= URGENT_DAYS,
    isClosed: false,
  }
}

function dotted(date: ISODate): string {
  return date.replaceAll('-', '.')
}

export function formatApplyPeriod(applyStart: ISODate | null, applyEnd: ISODate | null): string {
  if (applyEnd === null) return '상시 모집'
  return applyStart ? `${dotted(applyStart)} ~ ${dotted(applyEnd)}` : `~ ${dotted(applyEnd)}`
}
