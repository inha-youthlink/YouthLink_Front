// mock 정책 데이터와 메모리 저장소(새로고침하면 초기화된다). 정책 값은 모두 합성 데이터다
import type {
  ApplicationStatus,
  ChatSession,
  Message,
  PolicyDetail,
  PolicySummary,
  RegionCode,
  Scrap,
} from '../api/types'
import { regionName } from '../features/region/model/regionName'
import { regions } from './regions'

const DAY_MS = 24 * 60 * 60 * 1000
const KST_OFFSET_MS = 9 * 60 * 60 * 1000

/** 오늘(KST) 기준 n일 뒤 날짜. D-day 강조를 늘 확인할 수 있도록 상대 날짜로 만든다 */
export function kstDate(offsetDays: number): string {
  return new Date(Date.now() + KST_OFFSET_MS + offsetDays * DAY_MS).toISOString().slice(0, 10)
}

export function kstNow(offsetMs = 0): string {
  return `${new Date(Date.now() + KST_OFFSET_MS + offsetMs).toISOString().slice(0, 19)}+09:00`
}

type Seed = Omit<
  PolicyDetail,
  'applyStart' | 'applyEnd' | 'status' | 'regionLabel' | 'requiredDocuments' | 'sourceUrl'
> & {
  /** 오늘 기준 시작·마감일(일). null이면 날짜 없음 */
  start: number | null
  end: number | null
  /** 정책 대상 지역 코드. 비면 전국 */
  regionCodes: RegionCode[]
  /** 날짜로 알 수 없는 상태(상시가 아닌 '정보 없음', 조기 마감) */
  statusOverride?: ApplicationStatus
  sourceUrl?: string | null
  requiredDocuments?: string
}

const SEEDS: Seed[] = [
  { id: 'MOCK-HOUSING-1', title: '청년 월세 한시 특별지원', category: 'HOUSING', regionCodes: [], start: -30, end: 5, organization: '국토교통부', sourceUrl: 'https://www.bokjiro.go.kr', summary: '부모와 떨어져 사는 무주택 청년에게 월세를 최대 12개월 지원합니다.', eligibility: '- 나이: 만 19~34세\n- 소득: 기준 중위소득 60% 이하\n추가 자격\n부모와 따로 사는 무주택 청년', benefits: '월 최대 20만 원, 최대 12개월', howToApply: '복지로 온라인 신청\n또는 주민센터 방문' },
  { id: 'MOCK-HOUSING-2', title: '서울시 청년 월세 지원', category: 'HOUSING', regionCodes: ['11000'], start: -10, end: 20, organization: '서울특별시', sourceUrl: null, summary: '서울에 사는 청년 1인 가구의 월세 부담을 덜어 줍니다.', eligibility: '- 나이: 만 19~39세\n- 혼인: 미혼', benefits: '월 20만 원, 최대 10개월', howToApply: '청년몽땅정보통 온라인 신청' },
  { id: 'MOCK-HOUSING-3', title: '청년 전세자금 대출 이자 지원', category: 'HOUSING', regionCodes: ['11000'], start: null, end: null, organization: '서울특별시', summary: '전세 보증금 대출 이자의 일부를 지원합니다.', eligibility: '- 나이: 제한 없음\n추가 자격\n서울 거주 무주택 청년', benefits: '대출 이자 최대 연 2% 지원', howToApply: '협약 은행 상담 후 신청' },
  { id: 'MOCK-JOB-1', title: '국민취업지원제도', category: 'JOB', regionCodes: [], start: null, end: null, organization: '고용노동부', summary: '취업 상담과 직업훈련, 구직촉진수당을 함께 지원합니다.', eligibility: '- 나이: 만 15~69세\n- 취업 상태: 미취업자', benefits: '구직촉진수당 월 50만 원, 최대 6개월', howToApply: '고용24 온라인 신청' },
  { id: 'MOCK-JOB-2', title: '강남구 청년 인턴 직무캠프', category: 'JOB', regionCodes: ['11680'], start: -5, end: 3, organization: '서울특별시 강남구', summary: '기업 현장 실무 경험을 쌓을 수 있는 인턴십을 연결합니다.', eligibility: '- 나이: 만 19~34세\n- 취업 상태: 미취업자', benefits: '인턴 급여와 직무 교육', howToApply: '강남구청 일자리센터 신청' },
  // 데이터에서 금융은 복지와 한 묶음이라 WELFARE다(계약 §2.1)
  { id: 'MOCK-WELFARE-3', title: '청년도약계좌', category: 'WELFARE', regionCodes: [], start: -3, end: 12, organization: '금융위원회', summary: '매달 저축하면 정부 기여금을 더해 목돈 마련을 돕습니다.', eligibility: '- 나이: 만 19~34세\n- 소득: 연소득 7,500만 원 이하', benefits: '정부 기여금과 이자소득 비과세', howToApply: '취급 은행 앱에서 가입 신청' },
  { id: 'MOCK-EDU-1', title: '국가장학금 2차', category: 'EDUCATION', regionCodes: [], start: -40, end: -2, organization: '교육부', summary: '대학생의 등록금 부담을 소득 구간에 따라 덜어 줍니다.', eligibility: '- 나이: 제한 없음\n- 학력: 대학 재학', benefits: '등록금 일부 또는 전액', howToApply: '한국장학재단 누리집 신청' },
  { id: 'MOCK-WELFARE-1', title: '청년 마음건강 지원', category: 'WELFARE', regionCodes: ['41000'], start: 3, end: 40, organization: '경기도', summary: '심리 상담 서비스를 바우처로 지원합니다.', eligibility: '- 나이: 만 19~34세', benefits: '전문 심리상담 최대 10회', howToApply: '경기도 청년포털 신청' },
  { id: 'MOCK-WELFARE-2', title: '경기 청년 기본소득', category: 'WELFARE', regionCodes: ['41110', '41130'], start: -15, end: 6, organization: '경기도', summary: '수원·성남에 사는 만 24세 청년에게 지역화폐를 지급합니다.', eligibility: '- 나이: 만 24세', benefits: '분기별 25만 원 지역화폐', howToApply: '잡아바 누리집 신청' },
  { id: 'MOCK-PART-1', title: '청년정책 서포터즈', category: 'PARTICIPATION', regionCodes: ['11000', '28000'], start: null, end: null, statusOverride: 'UNKNOWN', organization: null, sourceUrl: null, summary: '청년 정책 모니터링과 제안 활동에 참여합니다.', eligibility: '- 나이: 만 19~39세', benefits: '활동비와 수료증', howToApply: '공고에 나와 있지 않아요. 정책을 운영하는 기관에 문의해 주세요.' },
  // 기간이 남았어도 조기 마감된 정책(날짜만으로는 알 수 없어 status로만 구분)
  { id: 'MOCK-ETC-1', title: '마포구 청년 공간 대관', category: null, regionCodes: ['11440'], start: -1, end: 30, statusOverride: 'CLOSED', organization: '서울특별시 마포구', summary: '청년 모임에 공유 공간을 무료로 빌려줍니다.', eligibility: '- 나이: 만 19~39세', benefits: '공간 무료 대관(월 4회)', howToApply: '마포구 청년센터 누리집 신청' },
]

function statusOf({ start, end, statusOverride }: Seed): ApplicationStatus {
  if (statusOverride) return statusOverride
  if (start === null && end === null) return 'ALWAYS_OPEN'
  if (end !== null && end < 0) return 'CLOSED'
  if (start !== null && start > 0) return 'UPCOMING'
  return 'OPEN'
}

/** 계약 §3.2 regionLabel: "서울특별시 강남구", "경기도 2곳", "서울특별시 외 1개 시도", "전국" */
function regionLabelOf(codes: RegionCode[]): string {
  if (codes.length === 0) return '전국'
  if (codes.length === 1) return regionName(regions, codes[0]) ?? codes[0]
  const sidoNames = [...new Set(codes.map((code) => regionName(regions, `${code.slice(0, 2)}000`) ?? code))]
  return sidoNames.length === 1 ? `${sidoNames[0]} ${codes.length}곳` : `${sidoNames[0]} 외 ${sidoNames.length - 1}개 시도`
}

const regionCodesById = new Map(SEEDS.map((seed) => [seed.id, seed.regionCodes]))

export const policies: PolicyDetail[] = SEEDS.map((seed) => {
  const { start, end, regionCodes, statusOverride: _override, sourceUrl, requiredDocuments, ...rest } = seed
  return {
    ...rest,
    summary: `${rest.summary} (mock 데이터)`,
    regionLabel: regionLabelOf(regionCodes),
    applyStart: start === null ? null : kstDate(start),
    applyEnd: end === null ? null : kstDate(end),
    status: statusOf(seed),
    sourceUrl: sourceUrl === undefined ? 'https://www.youthcenter.go.kr' : sourceUrl,
    requiredDocuments: requiredDocuments ?? '신분증, 주민등록등본\n(필요하면 소득 증빙 서류)',
  }
})

export function toSummary({
  id,
  title,
  category,
  regionLabel,
  applyStart,
  applyEnd,
  status,
  organization,
  sourceUrl,
}: PolicySummary): PolicySummary {
  return { id, title, category, regionLabel, applyStart, applyEnd, status, organization, sourceUrl }
}

export function findPolicy(id: string): PolicyDetail | undefined {
  return policies.find((policy) => policy.id === id)
}

const KNOWN_REGION_CODES = new Set(regions.flatMap((sido) => sido.sigungu.map((item) => item.code)))

export function isKnownRegion(code: string): boolean {
  return KNOWN_REGION_CODES.has(code)
}

/**
 * 계약 §2.2 필터 범위: 시군구를 고르면 그 시군구 + 그 시도 전체 + 전국 정책.
 * "○○ 전체"를 고르면 그 시도의 모든 정책 + 전국
 */
export function matchesRegion(policyId: string, code: RegionCode): boolean {
  const codes = regionCodesById.get(policyId) ?? []
  if (codes.length === 0) return true
  const sido = code.slice(0, 2)
  if (code.endsWith('000')) return codes.some((policyCode) => policyCode.startsWith(sido))
  return codes.some((policyCode) => policyCode === code || policyCode === `${sido}000`)
}

const STATUS_RANK: Record<ApplicationStatus, number> = { OPEN: 0, UPCOMING: 1, ALWAYS_OPEN: 2, UNKNOWN: 3, CLOSED: 4 }

/** 계약 §4.4 정렬: 진행 중 → 예정 → 상시 → 정보 없음 → 마감. 같은 그룹은 마감(예정은 시작) 임박 순 */
export function byAvailability(a: PolicySummary, b: PolicySummary): number {
  const date = (p: PolicySummary) => (p.status === 'UPCOMING' ? p.applyStart : p.applyEnd) ?? '9999'
  return STATUS_RANK[a.status] - STATUS_RANK[b.status] || date(a).localeCompare(date(b))
}

export function isClosed(policy: PolicySummary): boolean {
  return policy.status === 'CLOSED'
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
