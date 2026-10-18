// 정책 상세: 데스크톱은 가운데 모달, 모바일은 풀스크린. 원문 링크는 http(s)만 새 탭으로 연다
import { useId, type ReactNode } from 'react'
import { ApiError } from '../../../api/client'
import type { PolicyDetail as PolicyDetailData } from '../../../api/types'
import { formatApplyPeriod, getDday } from '../../../shared/lib/dday'
import { toSafeUrl } from '../../../shared/lib/safeUrl'
import { Dialog } from '../../../shared/ui/Dialog'
import { CloseIcon } from '../../../shared/ui/icons'
import { Skeleton } from '../../../shared/ui/Skeleton'
import { useUiStore } from '../../../shared/ui/uiStore'
import { ScrapToggle } from '../../scrap/ui/ScrapToggle'
import { usePolicy } from '../api/queries'
import { ddayClass, policyCategoryLabel, policyRegionLabel } from '../model/labels'

export function PolicyDetail() {
  const policyId = useUiStore((state) => state.detailPolicyId)
  const close = useUiStore((state) => state.closePolicyDetail)
  const titleId = useId()

  return (
    <Dialog open={policyId !== null} onClose={close} labelledBy={titleId} placement="sheet" className="p-6">
      {policyId && <PolicyDetailContent policyId={policyId} titleId={titleId} onClose={close} />}
    </Dialog>
  )
}

interface ContentProps {
  policyId: string
  titleId: string
  onClose: () => void
}

function PolicyDetailContent({ policyId, titleId, onClose }: ContentProps) {
  const policy = usePolicy(policyId)

  return (
    <>
      {/* 모바일 풀스크린에서는 배경을 눌러 닫을 수 없으므로, 본문이 길어도 닫기 버튼이 보이게 헤더를 고정한다 */}
      <div className="sticky -top-6 z-10 -mx-6 -mt-6 mb-4 flex items-start justify-between gap-3 bg-white px-6 pt-6 pb-3">
        <h2 id={titleId} className="text-lg font-semibold text-slate-900">
          {policy.data?.title ?? '정책 상세'}
        </h2>
        <div className="flex shrink-0 items-center gap-1">
          {policy.data && <ScrapToggle policy={policy.data} />}
          <button
            type="button"
            onClick={onClose}
            aria-label="정책 상세 닫기"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
          >
            <CloseIcon />
          </button>
        </div>
      </div>
      {policy.isPending ? (
        <Skeleton lines={5} label="정책 정보를 불러오는 중…" />
      ) : policy.isError ? (
        <div role="alert" className="text-sm text-red-600">
          <p>{detailErrorMessage(policy.error)}</p>
          <button type="button" onClick={() => policy.refetch()} className="mt-1 underline">
            다시 시도
          </button>
        </div>
      ) : (
        <PolicyBody policy={policy.data} />
      )}
    </>
  )
}

function detailErrorMessage(error: Error): string {
  if (error instanceof ApiError) return error.status === 404 ? '정책을 찾을 수 없어요.' : error.message
  return '정책 정보를 불러오지 못했어요. 다시 시도해 주세요.'
}

function PolicyBody({ policy }: { policy: PolicyDetailData }) {
  const dday = getDday(policy.applyEnd)
  const sourceUrl = toSafeUrl(policy.sourceUrl)

  return (
    <div className="space-y-4 text-sm text-slate-800">
      <ul aria-label="분류" className="flex gap-2 text-xs text-blue-600">
        <li>{policyCategoryLabel(policy.category)}</li>
        <li>{policyRegionLabel(policy.region)}</li>
      </ul>
      <p>
        신청기간 {formatApplyPeriod(policy.applyStart, policy.applyEnd)}
        {dday.label && <span className={`ml-2 whitespace-nowrap ${ddayClass(dday)}`}>{dday.label}</span>}
      </p>
      {/* 서버 텍스트는 마크다운·HTML로 해석하지 않고 그대로 보여 준다 */}
      <Section title="한눈에 보기">{policy.summary}</Section>
      <Section title="지원 대상">{policy.eligibility}</Section>
      <Section title="지원 내용">{policy.benefits}</Section>
      <Section title="신청 방법">{policy.howToApply}</Section>
      {policy.requiredDocuments.length > 0 && (
        <Section title="제출 서류">
          <ul className="list-disc pl-5">
            {policy.requiredDocuments.map((doc) => (
              <li key={doc}>{doc}</li>
            ))}
          </ul>
        </Section>
      )}
      {sourceUrl && (
        <a
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block rounded-lg border border-blue-200 px-4 py-2 text-blue-700 hover:bg-blue-50"
        >
          원문 보기<span className="sr-only">(새 창)</span>
        </a>
      )}
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 font-semibold text-slate-900">{title}</h3>
      <div className="whitespace-pre-wrap text-slate-700">{children}</div>
    </section>
  )
}
