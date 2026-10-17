// mock 정책 데이터와 메모리 저장소(새로고침하면 초기화된다)
import type { Category, ChatSession, Message, PolicyDetail, PolicySummary, Scrap } from '../api/types'

const DAY_MS = 24 * 60 * 60 * 1000
const KST_OFFSET_MS = 9 * 60 * 60 * 1000

/** 오늘(KST) 기준 n일 뒤 날짜. D-day 강조를 늘 확인할 수 있도록 상대 날짜로 만든다 */
export function kstDate(offsetDays: number): string {
  return new Date(Date.now() + KST_OFFSET_MS + offsetDays * DAY_MS).toISOString().slice(0, 10)
}

export function kstNow(offsetMs = 0): string {
  return `${new Date(Date.now() + KST_OFFSET_MS + offsetMs).toISOString().slice(0, 19)}+09:00`
}

export const CATEGORY_LABEL: Record<Category, string> = {
  JOB: '일자리',
  HOUSING: '주거',
  EDUCATION: '교육',
  FINANCE: '금융',
  WELFARE: '복지',
}

type Seed = Omit<PolicyDetail, 'applyStart' | 'applyEnd' | 'requiredDocuments' | 'sourceUrl'> & {
  start: number | null
  end: number | null
}

const SEEDS: Seed[] = [
  { id: 'MOCK-HOUSING-1', title: '청년 월세 한시 특별지원', category: 'HOUSING', region: 'NATIONWIDE', start: -30, end: 5, summary: '부모와 떨어져 사는 무주택 청년에게 월세를 최대 12개월 지원합니다.', eligibility: '만 19~34세 무주택 청년, 소득 기준 충족', benefits: '월 최대 20만 원, 최대 12개월', howToApply: '복지로 온라인 신청 또는 주민센터 방문' },
  { id: 'MOCK-HOUSING-2', title: '서울시 청년 월세 지원', category: 'HOUSING', region: 'SEOUL', start: -10, end: 20, summary: '서울에 사는 청년 1인 가구의 월세 부담을 덜어 줍니다.', eligibility: '서울 거주 만 19~39세 1인 가구', benefits: '월 20만 원, 최대 10개월', howToApply: '청년몽땅정보통 온라인 신청' },
  { id: 'MOCK-HOUSING-3', title: '청년 전세자금 대출 이자 지원', category: 'HOUSING', region: 'SEOUL', start: null, end: null, summary: '전세 보증금 대출 이자의 일부를 지원합니다.', eligibility: '서울 거주 무주택 청년', benefits: '대출 이자 최대 연 2% 지원', howToApply: '협약 은행 상담 후 신청' },
  { id: 'MOCK-JOB-1', title: '국민취업지원제도', category: 'JOB', region: 'NATIONWIDE', start: null, end: null, summary: '취업 상담과 직업훈련, 구직촉진수당을 함께 지원합니다.', eligibility: '만 15~69세 구직자, 소득·재산 기준 충족', benefits: '구직촉진수당 월 50만 원, 최대 6개월', howToApply: '고용24 온라인 신청' },
  { id: 'MOCK-JOB-2', title: '서울 청년 인턴 직무캠프', category: 'JOB', region: 'SEOUL', start: -5, end: 3, summary: '기업 현장 실무 경험을 쌓을 수 있는 인턴십을 연결합니다.', eligibility: '서울 거주 미취업 청년', benefits: '인턴 급여와 직무 교육', howToApply: '서울시 일자리포털 신청' },
  { id: 'MOCK-FINANCE-1', title: '청년도약계좌', category: 'FINANCE', region: 'NATIONWIDE', start: -3, end: 12, summary: '매달 저축하면 정부 기여금을 더해 목돈 마련을 돕습니다.', eligibility: '만 19~34세, 개인소득 7,500만 원 이하', benefits: '정부 기여금과 이자소득 비과세', howToApply: '취급 은행 앱에서 가입 신청' },
  { id: 'MOCK-EDU-1', title: '국가장학금 2차', category: 'EDUCATION', region: 'NATIONWIDE', start: -40, end: -2, summary: '대학생의 등록금 부담을 소득 구간에 따라 덜어 줍니다.', eligibility: '국내 대학 재학생, 소득 구간 기준', benefits: '등록금 일부 또는 전액', howToApply: '한국장학재단 누리집 신청' },
  { id: 'MOCK-WELFARE-1', title: '청년 마음건강 지원', category: 'WELFARE', region: 'GYEONGGI', start: 3, end: 40, summary: '심리 상담 서비스를 바우처로 지원합니다.', eligibility: '경기 거주 만 19~34세', benefits: '전문 심리상담 최대 10회', howToApply: '경기도 청년포털 신청' },
  { id: 'MOCK-WELFARE-2', title: '경기 청년 기본소득', category: 'WELFARE', region: 'GYEONGGI', start: -15, end: 6, summary: '경기도에 사는 만 24세 청년에게 지역화폐를 지급합니다.', eligibility: '경기 3년 이상 거주 만 24세', benefits: '분기별 25만 원 지역화폐', howToApply: '잡아바 누리집 신청' },
]

export const policies: PolicyDetail[] = SEEDS.map(({ start, end, ...rest }) => ({
  ...rest,
  summary: `${rest.summary} (mock 데이터)`,
  applyStart: start === null ? null : kstDate(start),
  applyEnd: end === null ? null : kstDate(end),
  requiredDocuments: ['신분증', '주민등록등본'],
  sourceUrl: 'https://www.youthcenter.go.kr',
}))

export function toSummary({ id, title, category, region, applyStart, applyEnd }: PolicyDetail): PolicySummary {
  return { id, title, category, region, applyStart, applyEnd }
}

export function findPolicy(id: string): PolicyDetail | undefined {
  return policies.find((policy) => policy.id === id)
}

/** 계약 §4.3 정렬: 진행 중 → 상시 → 예정 → 마감, 같은 그룹은 마감 임박 순 */
export function byAvailability(a: PolicySummary, b: PolicySummary): number {
  return availabilityRank(a) - availabilityRank(b) || (a.applyEnd ?? '9999').localeCompare(b.applyEnd ?? '9999')
}

export function isClosed(policy: PolicySummary): boolean {
  return policy.applyEnd !== null && policy.applyEnd < kstDate(0)
}

function availabilityRank(policy: PolicySummary): number {
  if (isClosed(policy)) return 3
  if (policy.applyStart !== null && policy.applyStart > kstDate(0)) return 2
  return policy.applyEnd === null ? 1 : 0
}

// 소유권 검증(R5)을 흉내 내려고 X-Client-Id별로 나눠 저장한다
export const store = {
  sessions: new Map<string, { owner: string; session: ChatSession }>(),
  messages: new Map<string, Message[]>(),
  scraps: new Map<string, Map<string, Scrap>>(),
}

export type SessionLookup =
  | { kind: 'owned'; session: ChatSession }
  | { kind: 'foreign' }
  | { kind: 'unknown' }

/** unknown은 세션을 실서버가 만든 경우다. 기능 단위 mock에서는 이때도 응답해야 한다 */
export function lookupSession(clientId: string, sessionId: string): SessionLookup {
  const entry = store.sessions.get(sessionId)
  if (!entry) return { kind: 'unknown' }
  return entry.owner === clientId ? { kind: 'owned', session: entry.session } : { kind: 'foreign' }
}
