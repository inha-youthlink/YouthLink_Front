// YouthLink_RAG/docs/api-contract.md v1.4 기준의 공개 API 타입

export type ISODate = string
export type ISODateTime = string

export type Category = 'JOB' | 'HOUSING' | 'EDUCATION' | 'WELFARE' | 'PARTICIPATION'

/** 법정 행정구역 코드 5자리. 시도 전체는 끝 3자리가 000. 쓸 수 있는 값은 GET /regions가 정한다 */
export type RegionCode = string

export type ApplicationStatus = 'OPEN' | 'ALWAYS_OPEN' | 'UPCOMING' | 'CLOSED' | 'UNKNOWN'

export type MaritalStatus = 'SINGLE' | 'MARRIED'

export type Education =
  | 'BELOW_HIGH_SCHOOL'
  | 'HIGH_SCHOOL_ENROLLED'
  | 'HIGH_SCHOOL_GRADUATED'
  | 'COLLEGE_ENROLLED'
  | 'COLLEGE_EXPECTED'
  | 'COLLEGE_GRADUATED'
  | 'GRADUATE_SCHOOL'
  | 'OTHER'

export type Major =
  | 'HUMANITIES'
  | 'SOCIAL'
  | 'BUSINESS'
  | 'NATURAL_SCIENCE'
  | 'ENGINEERING'
  | 'ARTS'
  | 'AGRICULTURE'
  | 'OTHER'
  | 'NONE'

export type EmploymentStatus =
  | 'EMPLOYED'
  | 'SELF_EMPLOYED'
  | 'UNEMPLOYED'
  | 'FREELANCER'
  | 'DAILY_WORKER'
  | 'STARTUP'
  | 'SHORT_TERM_WORKER'
  | 'FARMER'
  | 'OTHER'

export type SpecialField =
  | 'SME'
  | 'WOMEN'
  | 'BASIC_LIVELIHOOD'
  | 'SINGLE_PARENT'
  | 'DISABLED'
  | 'FARMER'
  | 'SOLDIER'
  | 'LOCAL_TALENT'
  | 'NONE'

export interface Profile {
  region: RegionCode
  maritalStatus: MaritalStatus
  age: number
  /** 연소득, 단위 만원 */
  annualIncome: number
  education: Education
  major: Major
  employmentStatus: EmploymentStatus
  specialField: SpecialField
}

export interface ChatSession {
  id: string
  /** 첫 질문 전 "새 대화", 첫 질문 뒤 서버가 질문으로 바꾼다 */
  title: string
  profile: Profile
  createdAt: ISODateTime
}

export interface CreateSessionRequest {
  profile: Profile
}

export interface PolicySummary {
  id: string
  title: string
  /** 대분류가 여러 개면 첫 번째, 없으면 null */
  category: Category | null
  /** 표시 문구("서울특별시 강남구", "경기도 5곳", "전국"). 지역 정보가 없으면 null */
  regionLabel: string | null
  applyStart: ISODate | null
  applyEnd: ISODate | null
  /** 상시·정보 없음·조기 마감은 날짜로 구분할 수 없어 화면은 이 값으로 판단한다 */
  status: ApplicationStatus
  organization: string | null
  sourceUrl: string | null
}

export interface PolicyDetail extends PolicySummary {
  summary: string
  eligibility: string
  benefits: string
  howToApply: string
  /** 원문이 자유 문장이라 목록이 아닌 문자열 하나. 비어 있으면 서버가 안내 문구를 넣는다 */
  requiredDocuments: string
}

export interface Message {
  id: string
  /** user 메시지에만 존재 */
  clientMessageId: string | null
  role: 'user' | 'assistant'
  content: string
  policies: PolicySummary[] | null
  createdAt: ISODateTime
}

export interface Page<T> {
  items: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export interface PolicySearchParams {
  keyword?: string
  category?: Category
  region?: RegionCode
  /** 계약 §4.4(v1.1): 주면 세션 프로필로 1차 필터한다. region과 함께 보내면 400 */
  sessionId?: string
  page?: number
  size?: number
}

export interface SummaryResult {
  summary: string
}

export interface GuideResult {
  policyId: string
  /** 같은 출처 경로(`/api/guides/{token}.pdf`). 10분 뒤 만료 */
  pdfUrl: string
  expiresAt: ISODateTime
  /** 세션 프로필 1차 필터 밖의 정책이면 true. 가이드는 정상으로 만들어진다 */
  outsideProfile: boolean
}

export interface Scrap {
  policy: PolicySummary
  createdAt: ISODateTime
}

export interface Sigungu {
  code: RegionCode
  name: string
}

export interface SidoRegions {
  /** 시도 전체 코드("11000") */
  code: RegionCode
  name: string
  /** 첫 항목은 "○○ 전체" */
  sigungu: Sigungu[]
}

export interface FieldError {
  field: string
  reason: string
}

export interface ErrorBody {
  code: string
  message: string
  details?: FieldError[]
}

export interface ChatRequest {
  clientMessageId: string
  content: string
}

export type ChatStreamEvent =
  | { type: 'token'; text: string }
  | { type: 'policies'; policies: PolicySummary[] }
  | { type: 'done'; messageId: string }
  | { type: 'error'; code: string; message: string }

/** 추천 에이전트 카드(계약 §3.5, v1.4) */
export interface AgentCard {
  policy: PolicySummary
  /** 추천 이유 한두 문장. 시작 상태의 카드는 null */
  reason: string | null
}

export interface AgentMessage {
  id: string
  role: 'user' | 'assistant'
  /** 사용자: 보낸 글자 그대로. 에이전트: 안내 문장(마크다운 아님, 줄바꿈만) */
  content: string
  /** 에이전트의 다음 질문. 사용자 메시지·질문 없는 답변은 null */
  question: string | null
  /** 질문의 선택지(0~5개). "직접 입력"은 들어 있지 않다. question이 null이면 [] */
  options: string[]
  /** 시작 메시지(id "start")는 저장하지 않아 null */
  createdAt: ISODateTime | null
}

export interface AgentState {
  /** 오래된 순. 맨 앞은 항상 시작 메시지 */
  messages: AgentMessage[]
  /** 지금 보일 카드(0~5개) */
  cards: AgentCard[]
}

export type AgentStreamEvent =
  | { type: 'progress'; text: string }
  | { type: 'cards'; cards: AgentCard[] }
  | { type: 'message'; message: AgentMessage }
  | { type: 'done'; messageId: string }
  | { type: 'error'; code: string; message: string }
