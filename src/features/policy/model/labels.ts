// 정책 카드·상세가 함께 쓰는 표시 규칙: 분류·지역 태그, D-day 글자색
import type { PolicySummary } from '../../../api/types'
import type { Dday } from '../../../shared/lib/dday'
import { CATEGORY_LABEL } from '../../session/model/options'

/**
 * 분류·지역 태그. 지역은 서버가 만든 표시 문구(regionLabel)를 그대로 쓴다.
 * 대분류가 없거나(category null) 지역 정보가 없는(regionLabel null) 정책은 그 태그를 뺀다.
 * 서버가 계약에 없는 분류 코드를 보내면 빈 태그 대신 코드 그대로 보여 준다
 */
export function policyTags({ category, regionLabel }: Pick<PolicySummary, 'category' | 'regionLabel'>): string[] {
  const categoryLabel = category === null ? null : (CATEGORY_LABEL[category] ?? category)
  return [categoryLabel, regionLabel].filter((tag): tag is string => Boolean(tag))
}

/** 7일 이하 임박은 빨간 굵은 글씨, 마감은 흐리게 */
export function ddayClass(dday: Dday): string {
  if (dday.isUrgent) return 'font-semibold text-red-600'
  return dday.isClosed ? 'text-slate-400' : 'text-slate-500'
}
