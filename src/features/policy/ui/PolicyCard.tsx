// 정책 요약 카드: 정책명, 분류 태그, 신청기간과 신청 상태별 D-day(7일 이하 강조), 담당 기관, 스크랩 토글과 상세보기
import type { PolicySummary } from '../../../api/types'
import { formatApplyPeriod, policyDday } from '../../../shared/lib/dday'
import { ScrapToggle } from '../../scrap/ui/ScrapToggle'
import { ddayClass, policyTags } from '../model/labels'

interface PolicyCardProps {
  policy: PolicySummary
  /** 넘기면 '상세보기' 버튼을 보여 준다 */
  onOpenDetail?: (policyId: string) => void
  /**
   * 채팅 답변 카드의 번호(policies 배열 위치 + 1, 계약 §5.3). 본문의 "1. 2. 3."과 같아 "두 번째 거"처럼 가리킬 수 있다.
   * 순서는 감싸는 번호 목록(ol)이 화면 읽기 프로그램에 전하므로 배지 글자는 읽지 않게 숨긴다
   */
  badgeNumber?: number
}

export function PolicyCard({ policy, onOpenDetail, badgeNumber }: PolicyCardProps) {
  const dday = policyDday(policy)

  return (
    <article aria-label={policy.title} className="rounded-3xl border border-brand-100 bg-white p-5 shadow-sm shadow-brand-100 transition hover:-translate-y-0.5 hover:border-brand-300">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          {badgeNumber !== undefined && (
            <span
              aria-hidden="true"
              className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800"
            >
              {badgeNumber}
            </span>
          )}
          <h3 className="text-sm font-semibold text-slate-900">{policy.title}</h3>
        </div>
        <ul aria-label="분류" className="flex shrink-0 gap-2 text-xs text-brand-600">
          {policyTags(policy).map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      </div>
      <p className="mt-1 text-sm text-slate-700">
        신청기간 {formatApplyPeriod(policy)}
        {/* 좁은 화면에서 'D-'와 숫자가 줄바꿈으로 갈라지지 않게 한다 */}
        {dday.label && <span className={`ml-2 whitespace-nowrap ${ddayClass(dday)}`}>{dday.label}</span>}
      </p>
      {policy.organization && <p className="mt-0.5 text-xs text-slate-500">담당 기관 {policy.organization}</p>}
      <div className="mt-2 flex items-center justify-end gap-3">
        <ScrapToggle policy={policy} />
        {onOpenDetail && (
          <button
            type="button"
            onClick={() => onOpenDetail(policy.id)}
            className="text-sm text-brand-600 underline hover:text-brand-800"
          >
            상세보기
          </button>
        )}
      </div>
    </article>
  )
}
