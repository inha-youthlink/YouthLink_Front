// 새 채팅 폼(프로필 8항목) 검증 스키마. 폼 문자열을 세션 생성 요청으로 변환한다
import { z } from 'zod'
import type { CreateSessionRequest } from '../../../api/types'
import {
  AGE_MAX,
  AGE_MIN,
  ANNUAL_INCOME_MAX,
  EDUCATION_LABEL,
  EMPLOYMENT_STATUS_LABEL,
  MAJOR_LABEL,
  MARITAL_STATUS_LABEL,
  SPECIAL_FIELD_LABEL,
} from './options'

function codeOf<T extends string>(labels: Record<T, string>, message: string) {
  return z.enum(Object.keys(labels) as [T, ...T[]], { error: message })
}

function integerOf(message: string, min: number, max: number) {
  return z.preprocess(
    // 입력 칸은 문자열이므로 빈 칸은 '미입력'으로, 나머지는 숫자로 바꿔 검사한다
    (value) => (typeof value === 'string' ? (value.trim() === '' ? undefined : Number(value)) : value),
    z.number({ error: message }).int(message).min(min, message).max(max, message),
  )
}

export const newChatSchema = z
  .object({
    // 목록에 있는 코드인지는 서버가 검증한다(목록은 GET /regions가 정함). 여기서는 형식만 본다
    region: z.string().regex(/^\d{5}$/, '거주 지역을 시군구까지 선택해 주세요.'),
    maritalStatus: codeOf(MARITAL_STATUS_LABEL, '혼인 여부를 선택해 주세요.'),
    age: integerOf(`나이는 만 ${AGE_MIN}~${AGE_MAX}세 정수로 입력해 주세요.`, AGE_MIN, AGE_MAX),
    annualIncome: integerOf(
      `연소득은 0~${ANNUAL_INCOME_MAX.toLocaleString('ko-KR')} 사이의 정수(만원)로 입력해 주세요.`,
      0,
      ANNUAL_INCOME_MAX,
    ),
    education: codeOf(EDUCATION_LABEL, '학력을 선택해 주세요.'),
    major: codeOf(MAJOR_LABEL, '전공을 선택해 주세요.'),
    employmentStatus: codeOf(EMPLOYMENT_STATUS_LABEL, '취업 상태를 선택해 주세요.'),
    specialField: codeOf(SPECIAL_FIELD_LABEL, '특화 분야를 선택해 주세요.'),
  })
  .transform((profile): CreateSessionRequest => ({ profile }))

export type NewChatField = keyof z.input<typeof newChatSchema>
export type NewChatFormValues = Record<NewChatField, string>

export const EMPTY_NEW_CHAT_FORM: NewChatFormValues = {
  region: '',
  maritalStatus: '',
  age: '',
  annualIncome: '',
  education: '',
  major: '',
  employmentStatus: '',
  specialField: '',
}
