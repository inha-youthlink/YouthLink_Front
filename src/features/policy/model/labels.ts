// 정책 카드·상세가 함께 쓰는 표시 규칙: 지역·분류 이름, D-day 글자색
import type { Category, Region } from '../../../api/types'
import type { Dday } from '../../../shared/lib/dday'
import { CATEGORY_LABEL, REGION_LABEL } from '../../session/model/options'

// 서버가 계약에 없는 코드를 보내면 빈 태그 대신 코드 그대로 보여 준다
export function policyRegionLabel(region: Region | 'NATIONWIDE'): string {
  return region === 'NATIONWIDE' ? '전국' : (REGION_LABEL[region] ?? region)
}

export function policyCategoryLabel(category: Category): string {
  return CATEGORY_LABEL[category] ?? category
}

/** 7일 이하 임박은 빨간 굵은 글씨, 마감은 흐리게 */
export function ddayClass(dday: Dday): string {
  if (dday.isUrgent) return 'font-semibold text-red-600'
  return dday.isClosed ? 'text-slate-400' : 'text-slate-500'
}
