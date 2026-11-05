// 정책 검색·스크랩 공용 정렬(계약 §4.4·§4.6) 규칙을 검증한다
import { describe, expect, it } from 'vitest'
import type { ApplicationStatus, PolicySummary, Scrap } from '../../../api/types'
import { compareByAvailability, compareScraps } from './policyOrder'

function policy(id: string, status: ApplicationStatus, applyStart: string | null, applyEnd: string | null): PolicySummary {
  return { id, title: id, category: null, regionLabel: null, applyStart, applyEnd, status, organization: null, sourceUrl: null }
}

const ids = (items: { id: string }[]) => items.map((item) => item.id)

describe('compareByAvailability', () => {
  it('진행 중 → 예정 → 상시 → 정보 없음 → 마감 순이다', () => {
    const items = [
      policy('closed', 'CLOSED', '2026-09-01', '2026-09-30'),
      policy('unknown', 'UNKNOWN', null, null),
      policy('always', 'ALWAYS_OPEN', null, null),
      policy('upcoming', 'UPCOMING', '2026-12-01', '2026-12-31'),
      policy('open', 'OPEN', '2026-10-01', '2026-11-30'),
    ]

    expect(ids([...items].sort(compareByAvailability))).toEqual(['open', 'upcoming', 'always', 'unknown', 'closed'])
  })

  it('진행 중은 마감 임박 순이고 마감일이 없으면 뒤로 간다', () => {
    const items = [
      policy('no-end', 'OPEN', '2026-10-01', null),
      policy('late', 'OPEN', null, '2026-12-31'),
      policy('soon', 'OPEN', null, '2026-11-10'),
    ]

    expect(ids([...items].sort(compareByAvailability))).toEqual(['soon', 'late', 'no-end'])
  })

  it('예정은 시작 임박 순, 마감은 최근 마감 순이다', () => {
    const items = [
      policy('closed-old', 'CLOSED', null, '2026-08-31'),
      policy('upcoming-late', 'UPCOMING', '2026-12-20', null),
      policy('closed-recent', 'CLOSED', null, '2026-10-31'),
      policy('upcoming-soon', 'UPCOMING', '2026-11-20', null),
    ]

    expect(ids([...items].sort(compareByAvailability))).toEqual([
      'upcoming-soon',
      'upcoming-late',
      'closed-recent',
      'closed-old',
    ])
  })

  it('같은 그룹·같은 날짜는 0을 돌려 원래 순서(서버 순서)를 지킨다', () => {
    expect(compareByAvailability(policy('a', 'OPEN', null, '2026-11-10'), policy('b', 'OPEN', null, '2026-11-10'))).toBe(0)
    expect(compareByAvailability(policy('a', 'ALWAYS_OPEN', null, null), policy('b', 'ALWAYS_OPEN', null, null))).toBe(0)
  })

  it('모르는 status는 정보 없음 다음, 마감 앞에 둔다', () => {
    const items = [
      policy('closed', 'CLOSED', null, '2026-10-01'),
      policy('strange', 'PAUSED' as ApplicationStatus, null, null),
      policy('unknown', 'UNKNOWN', null, null),
    ]

    expect(ids([...items].sort(compareByAvailability))).toEqual(['unknown', 'strange', 'closed'])
  })
})

describe('compareScraps', () => {
  const scrap = (item: PolicySummary, createdAt: string): Scrap => ({ policy: item, createdAt })
  const sameDay = (id: string) => policy(id, 'OPEN', null, '2026-11-10')

  it('정책 순서가 먼저이고, 같은 그룹·같은 날짜면 최근에 스크랩한 것이 먼저다', () => {
    const items = [
      scrap(policy('always', 'ALWAYS_OPEN', null, null), '2026-11-05T12:00:00+09:00'),
      scrap(sameDay('older'), '2026-11-01T09:00:00+09:00'),
      scrap(sameDay('newer'), '2026-11-04T09:00:00+09:00'),
    ]

    expect([...items].sort(compareScraps).map((s) => s.policy.id)).toEqual(['newer', 'older', 'always'])
  })

  it('시각 표기(+09:00과 Z)가 달라도 실제 시각으로 비교한다', () => {
    // 서버는 +09:00, 낙관적 갱신은 toISOString()(Z)이다. 01:00Z는 한국 시각 10:00이라 09:30보다 나중인데,
    // 글자로 비교하면 "T09:30"이 "T01:00"보다 커서 서버 쪽이 더 최근처럼 보인다
    const server = scrap(sameDay('server'), '2026-11-05T09:30:00+09:00')
    const optimistic = scrap(sameDay('optimistic'), '2026-11-05T01:00:00.000Z')

    expect([server, optimistic].sort(compareScraps).map((s) => s.policy.id)).toEqual(['optimistic', 'server'])
  })
})
