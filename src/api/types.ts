// spec/api-contract.md(v0.3, 백엔드 합의 전) 기준의 가정 계약 타입

export type ISODate = string
export type ISODateTime = string

export type Category = 'JOB' | 'HOUSING' | 'EDUCATION' | 'FINANCE' | 'WELFARE'

export type Region =
  | 'SEOUL'
  | 'BUSAN'
  | 'DAEGU'
  | 'INCHEON'
  | 'GWANGJU'
  | 'DAEJEON'
  | 'ULSAN'
  | 'SEJONG'
  | 'GYEONGGI'
  | 'GANGWON'
  | 'CHUNGBUK'
  | 'CHUNGNAM'
  | 'JEONBUK'
  | 'JEONNAM'
  | 'GYEONGBUK'
  | 'GYEONGNAM'
  | 'JEJU'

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
  region: Region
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
  title: string
  category: Category
  profile: Profile
  createdAt: ISODateTime
}

export interface CreateSessionRequest {
  category: Category
  profile: Profile
}

export interface PolicySummary {
  id: string
  title: string
  category: Category
  region: Region | 'NATIONWIDE'
  applyStart: ISODate | null
  /** null이면 상시 모집 */
  applyEnd: ISODate | null
}

export interface PolicyDetail extends PolicySummary {
  summary: string
  eligibility: string
  benefits: string
  howToApply: string
  requiredDocuments: string[]
  sourceUrl: string | null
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
  region?: Region
  page?: number
  size?: number
}

export interface SummaryResult {
  summary: string
}

export interface GuideResult {
  policyId: string
  pdfUrl: string
  expiresAt: ISODateTime
}

export interface Scrap {
  policy: PolicySummary
  createdAt: ISODateTime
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
