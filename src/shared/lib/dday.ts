// 정책 신청 D-day(KST 기준 날짜 차이, 신청 상태별)와 신청 기간 표시 문자열
import type { ApplicationStatus, ISODate } from '../../api/types'

const DAY_MS = 24 * 60 * 60 * 1000
const KST_OFFSET_MS = 9 * 60 * 60 * 1000
/** 이 일수 이하로 남으면 마감 임박으로 강조한다 */
export const URGENT_DAYS = 7

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

export interface Dday {
  /** 'D-3', 'D-Day', '시작 D-3', '오늘 시작', '마감', '상시'. 표시할 것이 없거나 날짜 형식이 잘못되면 빈 문자열 */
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

const NO_DDAY: Dday = { label: '', isUrgent: false, isClosed: false }

/** 오늘(KST)부터 그 날짜까지 남은 일수. 형식이 잘못되면 null */
function daysUntil(date: ISODate): number | null {
  const day = toUtcDay(date)
  return day === null ? null : Math.round((day - todayInKst()) / DAY_MS)
}

type DatedStatus = { status: ApplicationStatus; applyStart: ISODate | null; applyEnd: ISODate | null }

/**
 * 신청 상태별 D-day(계약 §3.2). 상시·정보 없음·조기 마감은 날짜로 구분할 수 없어 status로 판단한다.
 * OPEN은 마감일까지, UPCOMING은 시작일까지 센다. 서버 status와 날짜가 어긋나면(마감이 지났는데 OPEN) 표시하지 않는다
 */
export function policyDday({ status, applyStart, applyEnd }: DatedStatus): Dday {
  if (status === 'ALWAYS_OPEN') return { label: '상시', isUrgent: false, isClosed: false }
  if (status === 'CLOSED') return { label: '마감', isUrgent: false, isClosed: true }
  if (status === 'OPEN') {
    const daysLeft = applyEnd === null ? null : daysUntil(applyEnd)
    if (daysLeft === null || daysLeft < 0) return NO_DDAY
    return { label: daysLeft === 0 ? 'D-Day' : `D-${daysLeft}`, isUrgent: daysLeft <= URGENT_DAYS, isClosed: false }
  }
  if (status === 'UPCOMING') {
    const daysLeft = applyStart === null ? null : daysUntil(applyStart)
    if (daysLeft === null || daysLeft < 0) return NO_DDAY
    // 마감 D-day와 헷갈리지 않게 "시작"을 붙인다
    return { label: daysLeft === 0 ? '오늘 시작' : `시작 D-${daysLeft}`, isUrgent: false, isClosed: false }
  }
  return NO_DDAY
}

/** 마감일만으로 계산하는 D-day. 스크랩 낙관적 정렬이 아직 쓴다(6단계에서 공용 정렬로 바꾸며 지운다) */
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

/** 날짜가 없을 때 상시 모집인지 기간 정보가 없는 것인지는 status로만 알 수 있다 */
export function formatApplyPeriod({ status, applyStart, applyEnd }: DatedStatus): string {
  if (status === 'ALWAYS_OPEN') return '상시 모집'
  if (applyStart && applyEnd) return `${dotted(applyStart)} ~ ${dotted(applyEnd)}`
  if (applyEnd) return `~ ${dotted(applyEnd)}`
  if (applyStart) return `${dotted(applyStart)} ~`
  return '기간 정보 없음'
}
