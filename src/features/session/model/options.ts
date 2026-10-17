// 세션 카테고리와 프로필 선택지의 코드·표시명(계약 §2, 백엔드 합의 전 제안값)
import type {
  Category,
  Education,
  EmploymentStatus,
  MaritalStatus,
  Major,
  Region,
  SpecialField,
} from '../../../api/types'

export const CATEGORY_LABEL: Record<Category, string> = {
  JOB: '일자리',
  HOUSING: '주거',
  EDUCATION: '교육',
  FINANCE: '금융',
  WELFARE: '복지',
}

export const REGION_LABEL: Record<Region, string> = {
  SEOUL: '서울',
  BUSAN: '부산',
  DAEGU: '대구',
  INCHEON: '인천',
  GWANGJU: '광주',
  DAEJEON: '대전',
  ULSAN: '울산',
  SEJONG: '세종',
  GYEONGGI: '경기',
  GANGWON: '강원',
  CHUNGBUK: '충북',
  CHUNGNAM: '충남',
  JEONBUK: '전북',
  JEONNAM: '전남',
  GYEONGBUK: '경북',
  GYEONGNAM: '경남',
  JEJU: '제주',
}

export const MARITAL_STATUS_LABEL: Record<MaritalStatus, string> = {
  SINGLE: '미혼',
  MARRIED: '기혼',
}

export const EDUCATION_LABEL: Record<Education, string> = {
  BELOW_HIGH_SCHOOL: '고졸 미만',
  HIGH_SCHOOL_ENROLLED: '고교 재학',
  HIGH_SCHOOL_GRADUATED: '고교 졸업',
  COLLEGE_ENROLLED: '대학 재학',
  COLLEGE_EXPECTED: '대졸 예정',
  COLLEGE_GRADUATED: '대학 졸업',
  GRADUATE_SCHOOL: '석·박사',
  OTHER: '기타',
}

export const MAJOR_LABEL: Record<Major, string> = {
  HUMANITIES: '인문',
  SOCIAL: '사회',
  BUSINESS: '상경',
  NATURAL_SCIENCE: '이학',
  ENGINEERING: '공학',
  ARTS: '예체능',
  AGRICULTURE: '농산업',
  OTHER: '기타',
  NONE: '해당 없음',
}

export const EMPLOYMENT_STATUS_LABEL: Record<EmploymentStatus, string> = {
  EMPLOYED: '재직자',
  SELF_EMPLOYED: '자영업자',
  UNEMPLOYED: '미취업자',
  FREELANCER: '프리랜서',
  DAILY_WORKER: '일용근로자',
  STARTUP: '(예비)창업자',
  SHORT_TERM_WORKER: '단기근로자',
  FARMER: '영농종사자',
  OTHER: '기타',
}

export const SPECIAL_FIELD_LABEL: Record<SpecialField, string> = {
  SME: '중소기업',
  WOMEN: '여성',
  BASIC_LIVELIHOOD: '기초생활수급자',
  SINGLE_PARENT: '한부모가정',
  DISABLED: '장애인',
  FARMER: '농업인',
  SOLDIER: '군인',
  LOCAL_TALENT: '지역인재',
  NONE: '해당 없음',
}

export const AGE_MIN = 15
export const AGE_MAX = 39

export interface Option<T extends string> {
  value: T
  label: string
}

export function toOptions<T extends string>(labels: Record<T, string>): Option<T>[] {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }))
}

/** 헤더 칩용 연령대 표시. 예: 24 → '20대' */
export function ageGroupLabel(age: number): string {
  return `${Math.floor(age / 10) * 10}대`
}
