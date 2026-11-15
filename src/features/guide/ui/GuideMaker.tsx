// 신청 가이드 PDF: 대상 정책을 골라 생성하고, 끝나면 'PDF 열기' 링크 버튼을 보여 준다(팝업 차단을 피하려 window.open은 쓰지 않음)
import { useEffect, useId, useRef, useState } from 'react'
import type { GuideResult, PolicySummary } from '../../../api/types'
import { toSafePdfUrl } from '../../../shared/lib/safeUrl'
import type { CreateGuideMutation } from '../api/useCreateGuide'

/** PDF 링크 만료 시각을 한국 시간 'HH:MM'으로. 해석할 수 없으면 null */
function formatExpiry(expiresAt: string): string | null {
  const date = new Date(expiresAt)
  if (Number.isNaN(date.getTime())) return null
  // hour12:false는 일부 엔진에서 자정을 '24:10'으로 보여 h23으로 고정한다
  return date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Seoul' })
}

/** 남은 유효 시간(ms). 해석할 수 없으면 null(만료를 따지지 않음) */
function msUntil(expiresAt: string): number | null {
  const time = Date.parse(expiresAt)
  return Number.isNaN(time) ? null : time - Date.now()
}

// setTimeout은 이보다 긴 지연을 즉시 실행해 버린다(약 24.8일)
const MAX_TIMEOUT_MS = 2 ** 31 - 1

/** 생성된 PDF 링크. 만료되면 링크를 거두고 다시 만들기만 남긴다(만료된 링크를 공유·클릭하지 않게) */
export function GuideReady({ result, onReset }: { result: GuideResult; onReset: () => void }) {
  const [isExpired, setIsExpired] = useState(() => (msUntil(result.expiresAt) ?? 1) <= 0)
  const pdfUrl = toSafePdfUrl(result.pdfUrl)
  const expiry = formatExpiry(result.expiresAt)
  const linkRef = useRef<HTMLAnchorElement>(null)
  const resetRef = useRef<HTMLButtonElement>(null)

  // 누른 '가이드 만들기' 버튼이 사라지므로 포커스를 결과로 옮긴다(키보드 사용자가 링크를 다시 찾지 않게)
  useEffect(() => {
    ;(linkRef.current ?? resetRef.current)?.focus()
  }, [])

  useEffect(() => {
    const remaining = msUntil(result.expiresAt)
    if (remaining === null || remaining <= 0) return
    const timer = setTimeout(() => setIsExpired(true), Math.min(remaining, MAX_TIMEOUT_MS))
    return () => clearTimeout(timer)
  }, [result.expiresAt])

  return (
    <div className="space-y-2 text-sm">
      {!pdfUrl ? (
        <p role="alert" className="text-red-600">
          PDF 주소가 올바르지 않아 열 수 없어요.
        </p>
      ) : isExpired ? (
        <p className="text-slate-700">PDF 링크가 만료됐어요. 다시 만들어 주세요.</p>
      ) : (
        <>
          <p className="text-slate-700">신청 가이드가 준비됐어요.{expiry && ` ${expiry}까지 열 수 있어요.`}</p>
          {result.outsideProfile && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-amber-800">
              프로필 조건(지역·나이 등)으로 찾은 정책이 아니에요. 가이드의 '확인할 조건'을 꼭 확인해 주세요.
            </p>
          )}
          <a
            ref={linkRef}
            href={pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block rounded-full bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700"
          >
            PDF 열기<span className="sr-only">(새 창)</span>
          </a>
        </>
      )}
      {/* 링크가 만료되면 같은 요청으로 다시 발급받는다(계약 4.7) */}
      <button ref={resetRef} type="button" onClick={onReset} className="block text-brand-700 underline">
        다시 만들기
      </button>
    </div>
  )
}

interface GuideMakerProps {
  /** 이 채팅방 답변에 나온 정책. 비어 있으면 만들 수 없다 */
  policies: PolicySummary[]
  /** 생성 결과가 패널을 닫거나 새 답변이 와도 남도록 채팅 화면이 갖는 mutation */
  guide: CreateGuideMutation
}

export function GuideMaker({ policies, guide }: GuideMakerProps) {
  const [picked, setPicked] = useState('')
  // 새 답변으로 대상이 바뀌면 사라진 선택은 버린다. 대상이 하나면 미리 골라 둔다(계획 Step 6)
  const policyId = policies.some((policy) => policy.id === picked)
    ? picked
    : policies.length === 1
      ? policies[0].id
      : ''
  const groupName = useId()
  const submitRef = useRef<HTMLButtonElement>(null)
  const focusFormNext = useRef(false)

  // '다시 만들기'를 누르면 그 버튼이 사라지므로 다시 나타난 생성 버튼으로 포커스를 옮긴다
  useEffect(() => {
    if (!focusFormNext.current || guide.isSuccess) return
    focusFormNext.current = false
    submitRef.current?.focus()
  })

  // 라이브 영역은 처음부터 두어야 문구가 바뀔 때 읽힌다
  const status = guide.isPending ? '신청 가이드를 만드는 중이에요.' : guide.isSuccess ? '신청 가이드가 준비됐어요.' : ''

  return (
    <div>
      <p role="status" className="sr-only">
        {status}
      </p>
      {guide.isSuccess ? (
        <GuideReady
          result={guide.data}
          onReset={() => {
            focusFormNext.current = true
            guide.reset()
          }}
        />
      ) : policies.length === 0 ? (
        <p className="text-sm text-slate-500">답변에 나온 정책이 있어야 신청 가이드를 만들 수 있어요.</p>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (policyId) guide.mutate(policyId)
          }}
          className="space-y-3 text-sm"
        >
          <fieldset disabled={guide.isPending}>
            <legend className="mb-2 text-slate-700">가이드를 만들 정책을 고르세요.</legend>
            <div className="space-y-1">
              {policies.map((policy) => (
                <label key={policy.id} className="flex cursor-pointer items-center gap-2">
                  <input
                    type="radio"
                    name={groupName}
                    value={policy.id}
                    checked={policyId === policy.id}
                    onChange={() => setPicked(policy.id)}
                  />
                  {policy.title}
                </label>
              ))}
            </div>
          </fieldset>
          <button
            ref={submitRef}
            type="submit"
            disabled={!policyId || guide.isPending}
            className="rounded-full bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700 disabled:bg-slate-200 disabled:text-slate-400"
          >
            {guide.isPending ? '가이드를 만드는 중…' : '가이드 만들기'}
          </button>
        </form>
      )}
    </div>
  )
}
