// 정책 상세: 데스크톱은 가운데 모달, 모바일은 풀스크린. 원문 링크는 http(s)만 새 탭으로 연다
import { useId, type ReactNode } from 'react'
import { useMatch } from 'react-router'
import { ApiError } from '../../../api/client'
import type { PolicyDetail as PolicyDetailData } from '../../../api/types'
import { formatApplyPeriod, policyDday } from '../../../shared/lib/dday'
import { toSafeUrl } from '../../../shared/lib/safeUrl'
import { Dialog } from '../../../shared/ui/Dialog'
import { CloseIcon } from '../../../shared/ui/icons'
import { Skeleton } from '../../../shared/ui/Skeleton'
import { useUiStore } from '../../../shared/ui/uiStore'
import { PolicyGuide } from '../../guide/ui/PolicyGuide'
import { ScrapToggle } from '../../scrap/ui/ScrapToggle'
import { usePolicy } from '../api/queries'
import { ddayClass, policyTags } from '../model/labels'
import { AskInChatButton } from './AskInChatButton'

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

function isNotFound(error: Error | null): boolean {
  return error instanceof ApiError && error.status === 404
}

function PolicyDetailContent({ policyId, titleId, onClose }: ContentProps) {
  const policy = usePolicy(policyId)
  const sessionId = useMatch('/chat/:sessionId')?.params.sessionId
  const notFound = isNotFound(policy.error)

  return (
    <>
      {/* 모바일 풀스크린에서는 배경을 눌러 닫을 수 없으므로, 본문이 길어도 닫기 버튼이 보이게 헤더를 고정한다 */}
      <div className="sticky -top-6 z-10 -mx-6 -mt-6 mb-4 flex items-start justify-between gap-3 bg-white px-6 pt-6 pb-3">
        <h2 id={titleId} className="text-lg font-semibold text-slate-900">
          {policy.data?.title ?? (notFound ? '정책을 찾을 수 없음' : '정책 상세')}
        </h2>
        <div className="flex shrink-0 items-center gap-1">
          {policy.data && <ScrapToggle policy={policy.data} />}
          <button
            type="button"
            onClick={onClose}
            aria-label="정책 상세 닫기"
            className="rounded-xl p-1 text-slate-500 hover:bg-brand-50"
          >
            <CloseIcon />
          </button>
        </div>
      </div>
      {policy.isPending ? (
        <Skeleton lines={5} label="정책 정보를 불러오는 중…" />
      ) : notFound ? (
        // 온통청년에서 내려간 정책도 채팅 기록 카드에는 남아 있어 누르면 여기로 온다(계약 §4.4). 다시 받아도 같으므로 다시 시도는 두지 않는다
        <div role="alert" className="space-y-1 text-sm">
          <p className="font-medium text-slate-900">정책을 찾을 수 없어요.</p>
          <p className="text-slate-600">
            신청이 끝났거나 더 이상 제공되지 않는 정책일 수 있어요. 정책 검색에서 비슷한 정책을 찾아보세요.
          </p>
        </div>
      ) : policy.isError ? (
        <div role="alert" className="text-sm text-red-600">
          <p>{detailErrorMessage(policy.error)}</p>
          <button type="button" onClick={() => policy.refetch()} className="mt-1 underline">
            다시 시도
          </button>
        </div>
      ) : (
        <>
          <PolicyBody policy={policy.data} />
          {/* 가이드는 세션 프로필·대화로 만들므로 채팅방 화면에서 연 상세에서만 보인다(계약 4.7) */}
          {sessionId && <PolicyGuide sessionId={sessionId} policyId={policy.data.id} />}
          {/* 신청 가이드가 주 버튼이고 이쪽은 보조. 같은 이유로 채팅방에서 연 상세에서만 보인다(계약 §4.9) */}
          {sessionId && <AskInChatButton sessionId={sessionId} policyId={policy.data.id} title={policy.data.title} />}
        </>
      )}
    </>
  )
}

function detailErrorMessage(error: Error): string {
  if (error instanceof ApiError) return error.message
  return '정책 정보를 불러오지 못했어요. 다시 시도해 주세요.'
}

function PolicyBody({ policy }: { policy: PolicyDetailData }) {
  const dday = policyDday(policy)
  const sourceUrl = toSafeUrl(policy.sourceUrl)

  return (
    <div className="space-y-4 text-sm text-slate-800">
      <ul aria-label="분류" className="flex gap-2 text-xs text-brand-600">
        {policyTags(policy).map((tag) => (
          <li key={tag}>{tag}</li>
        ))}
      </ul>
      <p>
        신청기간 {formatApplyPeriod(policy)}
        {dday.label && <span className={`ml-2 whitespace-nowrap ${ddayClass(dday)}`}>{dday.label}</span>}
      </p>
      {policy.organization && <p className="text-slate-600">담당 기관 {policy.organization}</p>}
      {/* 서버 텍스트는 마크다운·HTML로 해석하지 않고 그대로 보여 준다 */}
      <Section title="한눈에 보기">{policy.summary}</Section>
      <Section title="지원 대상">{policy.eligibility}</Section>
      <Section title="지원 내용">{policy.benefits}</Section>
      <Section title="신청 방법">{policy.howToApply}</Section>
      {/* 원문이 자유 문장이라 목록이 아닌 문자열 하나다. 비어 있으면 서버가 안내 문구를 넣는다(계약 §3.3) */}
      <Section title="제출 서류">{policy.requiredDocuments}</Section>
      {sourceUrl && (
        <a
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block rounded-full border border-brand-200 px-4 py-2 text-brand-700 hover:bg-brand-50"
        >
          {/* 절반 이상이 기관 홈페이지 첫 화면이라 "신청하기" 대신 중립 문구(계약 §3.2) */}
          관련 사이트<span className="sr-only">(새 창)</span>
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
