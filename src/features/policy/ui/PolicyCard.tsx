// 정책 요약 카드: 정책명, 분류 태그, 신청기간과 D-day(7일 이하 강조)
import type { PolicySummary } from '../../../api/types'
import { formatApplyPeriod, getDday } from '../../../shared/lib/dday'
import { CATEGORY_LABEL, REGION_LABEL } from '../../session/model/options'

interface PolicyCardProps {
  policy: PolicySummary
  /** 넘기면 '상세보기' 버튼을 보여 준다(상세 화면은 Step 5) */
  onOpenDetail?: (policyId: string) => void
}

export function PolicyCard({ policy, onOpenDetail }: PolicyCardProps) {
  const dday = getDday(policy.applyEnd)
  // 모르는 코드가 오면 빈 태그 대신 코드 그대로 보여 준다
  const region = policy.region === 'NATIONWIDE' ? '전국' : (REGION_LABEL[policy.region] ?? policy.region)
  const category = CATEGORY_LABEL[policy.category] ?? policy.category
  const ddayClass = dday.isUrgent ? 'font-semibold text-red-600' : dday.isClosed ? 'text-slate-400' : 'text-slate-500'

  return (
    <article aria-label={policy.title} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900">{policy.title}</h3>
        <ul aria-label="분류" className="flex shrink-0 gap-2 text-xs text-blue-600">
          <li>{category}</li>
          <li>{region}</li>
        </ul>
      </div>
      <p className="mt-1 text-sm text-slate-700">
        신청기간 {formatApplyPeriod(policy.applyStart, policy.applyEnd)}
        {dday.label && <span className={`ml-2 ${ddayClass}`}>{dday.label}</span>}
      </p>
      {onOpenDetail && (
        <div className="mt-2 text-right">
          <button
            type="button"
            onClick={() => onOpenDetail(policy.id)}
            className="text-sm text-blue-600 underline hover:text-blue-800"
          >
            상세보기
          </button>
        </div>
      )}
    </article>
  )
}
