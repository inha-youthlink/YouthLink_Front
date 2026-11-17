// 빠른 실행: 정책 찾기 도우미 창 열기, 대화 요약·세션 기준 추천 정책·신청 가이드 PDF는 입력창 위 패널에 보여 준다
import { useMutation } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { ApiError } from '../../../api/client'
import { createSummary, listRecommendations } from '../../../api/endpoints/summary'
import type { PolicySummary } from '../../../api/types'
import { CloseIcon } from '../../../shared/ui/icons'
import { Skeleton } from '../../../shared/ui/Skeleton'
import { useUiStore } from '../../../shared/ui/uiStore'
import { useCreateGuide } from '../../guide/api/useCreateGuide'
import { GuideMaker } from '../../guide/ui/GuideMaker'
import { PolicyCard } from '../../policy/ui/PolicyCard'

type Panel = 'summary' | 'recommendations' | 'guide'

const PANEL_TITLE: Record<Panel, string> = {
  summary: '대화 요약',
  recommendations: '추천 정책',
  guide: '신청 가이드 PDF',
}

const ACTION_CLASS =
  'shrink-0 rounded-full border border-brand-200 bg-white px-4 py-1.5 text-sm text-brand-800 hover:bg-brand-50 disabled:cursor-not-allowed disabled:text-slate-300'

interface QuickActionsProps {
  sessionId: string
  /** 주고받은 메시지가 없으면 요약할 내용이 없다 */
  hasMessages: boolean
  /** 신청 가이드 대상. 이 채팅방 답변에 나온 정책(최신순, 중복 없음) */
  guidePolicies: PolicySummary[]
  /** 정책 찾기 도우미는 채팅 위에 뜨는 별도 패널이라 채팅 화면이 열고 닫는다 */
  isFinderOpen: boolean
  onToggleFinder: () => void
}

export function QuickActions({
  sessionId,
  hasMessages,
  guidePolicies,
  isFinderOpen,
  onToggleFinder,
}: QuickActionsProps) {
  const openPolicyDetail = useUiStore((state) => state.openPolicyDetail)
  const [panel, setPanel] = useState<Panel | null>(null)
  const titleId = useId()
  // 누를 때마다 최신 내용으로 다시 받으므로 캐시하지 않는 mutation으로 둔다
  const summary = useMutation({ mutationFn: () => createSummary(sessionId) })
  const recommendations = useMutation({ mutationFn: () => listRecommendations(sessionId) })
  // 패널을 닫거나 바꿔도 받은 PDF 링크(10분 유효)를 다시 만들지 않게 여기서 갖는다
  const guide = useCreateGuide(sessionId)

  function open(next: Panel) {
    setPanel(next)
    if (next === 'summary') summary.mutate()
    else if (next === 'recommendations') recommendations.mutate()
  }

  const active = panel === 'summary' ? summary : panel === 'recommendations' ? recommendations : null

  return (
    <div className="space-y-2">
      {panel && (
        <section
          aria-labelledby={titleId}
          // 좁은 화면에서 대화 영역을 너무 가리지 않도록 높이를 더 낮게 제한한다
          className="max-h-48 overflow-y-auto rounded-3xl border border-brand-100 bg-brand-50 p-4 shadow-sm md:max-h-64"
        >
          <div className="mb-2 flex items-center justify-between">
            <h2 id={titleId} className="text-sm font-semibold text-slate-900">
              {PANEL_TITLE[panel]}
            </h2>
            <button
              type="button"
              onClick={() => setPanel(null)}
              aria-label={`${PANEL_TITLE[panel]} 닫기`}
              className="rounded-full p-1 text-slate-500 hover:bg-brand-100"
            >
              <CloseIcon width={16} height={16} />
            </button>
          </div>
          {panel === 'guide' && <GuideMaker policies={guidePolicies} guide={guide} />}
          {active?.isPending && (
            <Skeleton label={active === summary ? '대화를 요약하는 중…' : '추천 정책을 불러오는 중…'} />
          )}
          {active?.isError && (
            <p role="alert" className="text-sm text-red-600">
              {/* 네트워크 오류(TypeError)의 영문 메시지는 보여 주지 않는다 */}
              {active.error instanceof ApiError ? active.error.message : '불러오지 못했어요. 다시 시도해 주세요.'}
            </p>
          )}
          {panel === 'summary' && summary.isSuccess && (
            <p className="text-sm whitespace-pre-wrap text-slate-800">{summary.data.summary}</p>
          )}
          {panel === 'recommendations' &&
            recommendations.isSuccess &&
            (recommendations.data.length === 0 ? (
              <p className="text-sm text-slate-500">지금 추천할 정책이 없어요.</p>
            ) : (
              <ul className="grid gap-2">
                {recommendations.data.map((policy) => (
                  <li key={policy.id}>
                    <PolicyCard policy={policy} onOpenDetail={openPolicyDetail} />
                  </li>
                ))}
              </ul>
            ))}
        </section>
      )}
      {/* 좁은 화면에서는 줄을 바꾸지 않고 가로로 스크롤한다 */}
      <div className="flex gap-2 overflow-x-auto">
        <button type="button" onClick={onToggleFinder} aria-expanded={isFinderOpen} className={ACTION_CLASS}>
          정책 찾기 도우미
        </button>
        <button
          type="button"
          onClick={() => open('summary')}
          disabled={!hasMessages || summary.isPending}
          className={ACTION_CLASS}
        >
          대화 요약
        </button>
        <button
          type="button"
          onClick={() => open('recommendations')}
          disabled={recommendations.isPending}
          className={ACTION_CLASS}
        >
          추천 정책
        </button>
        <button type="button" onClick={() => open('guide')} className={ACTION_CLASS}>
          신청 가이드 PDF
        </button>
      </div>
    </div>
  )
}
