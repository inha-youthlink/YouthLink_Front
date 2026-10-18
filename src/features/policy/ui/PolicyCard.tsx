// 정책 요약 카드: 정책명, 분류 태그, 신청기간과 D-day(7일 이하 강조), 스크랩 토글과 상세보기
import type { PolicySummary } from '../../../api/types'
import { formatApplyPeriod, getDday } from '../../../shared/lib/dday'
import { ScrapToggle } from '../../scrap/ui/ScrapToggle'
import { ddayClass, policyCategoryLabel, policyRegionLabel } from '../model/labels'

interface PolicyCardProps {
  policy: PolicySummary
  /** 넘기면 '상세보기' 버튼을 보여 준다 */
  onOpenDetail?: (policyId: string) => void
}

export function PolicyCard({ policy, onOpenDetail }: PolicyCardProps) {
  const dday = getDday(policy.applyEnd)

  return (
    <article aria-label={policy.title} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900">{policy.title}</h3>
        <ul aria-label="분류" className="flex shrink-0 gap-2 text-xs text-blue-600">
          <li>{policyCategoryLabel(policy.category)}</li>
          <li>{policyRegionLabel(policy.region)}</li>
        </ul>
      </div>
      <p className="mt-1 text-sm text-slate-700">
        신청기간 {formatApplyPeriod(policy.applyStart, policy.applyEnd)}
        {/* 좁은 화면에서 'D-'와 숫자가 줄바꿈으로 갈라지지 않게 한다 */}
        {dday.label && <span className={`ml-2 whitespace-nowrap ${ddayClass(dday)}`}>{dday.label}</span>}
      </p>
      <div className="mt-2 flex items-center justify-end gap-3">
        <ScrapToggle policy={policy} />
        {onOpenDetail && (
          <button
            type="button"
            onClick={() => onOpenDetail(policy.id)}
            className="text-sm text-blue-600 underline hover:text-blue-800"
          >
            상세보기
          </button>
        )}
      </div>
    </article>
  )
}
