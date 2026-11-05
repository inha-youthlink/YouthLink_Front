// 정책 검색·스크랩 공용 정렬(계약 §4.4·§4.6). 앱의 낙관적 갱신과 mock이 서버와 같은 순서를 쓰게 한다
import type { ApplicationStatus, ISODate, PolicySummary, Scrap } from '../../../api/types'

/** 진행 중 → 예정 → 상시 → 정보 없음 → 마감. 모르는 status는 정보 없음 다음, 마감 앞 */
const STATUS_RANK: Record<ApplicationStatus, number> = { OPEN: 0, UPCOMING: 1, ALWAYS_OPEN: 2, UNKNOWN: 3, CLOSED: 5 }
const UNKNOWN_STATUS_RANK = 4

const rankOf = (status: ApplicationStatus) => STATUS_RANK[status] ?? UNKNOWN_STATUS_RANK

/** 날짜 오름차순, 날짜가 없으면 뒤 */
function ascending(a: ISODate | null, b: ISODate | null): number {
  if (a === b) return 0
  if (a === null) return 1
  if (b === null) return -1
  return a.localeCompare(b)
}

/** 같은 그룹 안의 순서: 진행 중은 마감 임박, 예정은 시작 임박, 마감은 최근 마감 순. 상시·정보 없음은 서버 순서 그대로 */
function withinGroup(a: PolicySummary, b: PolicySummary): number {
  if (a.status === 'OPEN') return ascending(a.applyEnd, b.applyEnd)
  if (a.status === 'UPCOMING') return ascending(a.applyStart, b.applyStart)
  if (a.status === 'CLOSED') return a.applyEnd && b.applyEnd ? b.applyEnd.localeCompare(a.applyEnd) : ascending(a.applyEnd, b.applyEnd)
  return 0
}

/**
 * 정책 검색 순서(계약 §4.4). 같은 그룹·같은 날짜면 서버는 "최신 정책 먼저"지만 카드에 등록 시각이 없어
 * 0을 돌려 원래 순서를 지킨다(Array.prototype.sort는 안정 정렬)
 */
export function compareByAvailability(a: PolicySummary, b: PolicySummary): number {
  return rankOf(a.status) - rankOf(b.status) || withinGroup(a, b)
}

/**
 * 스크랩 목록 순서(계약 §4.6): 정책 검색과 같고, 같은 그룹·같은 날짜는 최근에 스크랩한 것 먼저.
 * 서버(+09:00)와 낙관적 갱신(toISOString, Z)의 표기가 달라 글자가 아닌 시각으로 비교한다
 */
export function compareScraps(a: Scrap, b: Scrap): number {
  return compareByAvailability(a.policy, b.policy) || Date.parse(b.createdAt) - Date.parse(a.createdAt)
}
