// 빠른 실행: 대화 요약과 세션 기준 추천 정책을 불러와 입력창 위 패널에 보여 준다(신청 가이드 PDF는 Step 6)
import { useMutation } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { ApiError } from '../../../api/client'
import { createSummary, listRecommendations } from '../../../api/endpoints/summary'
import { CloseIcon } from '../../../shared/ui/icons'
import { useUiStore } from '../../../shared/ui/uiStore'
import { PolicyCard } from '../../policy/ui/PolicyCard'

type Panel = 'summary' | 'recommendations'

const PANEL_TITLE: Record<Panel, string> = {
  summary: '대화 요약',
  recommendations: '추천 정책',
}

const ACTION_CLASS =
  'shrink-0 rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300'

interface QuickActionsProps {
  sessionId: string
  /** 주고받은 메시지가 없으면 요약할 내용이 없다 */
  hasMessages: boolean
}

export function QuickActions({ sessionId, hasMessages }: QuickActionsProps) {
  const openPolicyDetail = useUiStore((state) => state.openPolicyDetail)
  const [panel, setPanel] = useState<Panel | null>(null)
  const titleId = useId()
  // 누를 때마다 최신 내용으로 다시 받으므로 캐시하지 않는 mutation으로 둔다
  const summary = useMutation({ mutationFn: () => createSummary(sessionId) })
  const recommendations = useMutation({ mutationFn: () => listRecommendations(sessionId) })

  function open(next: Panel) {
    setPanel(next)
    if (next === 'summary') summary.mutate()
    else recommendations.mutate()
  }

  const active = panel === 'summary' ? summary : panel === 'recommendations' ? recommendations : null

  return (
    <div className="space-y-2">
      {panel && active && (
        <section
          aria-labelledby={titleId}
          // 좁은 화면에서 대화 영역을 너무 가리지 않도록 높이를 더 낮게 제한한다
          className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4 md:max-h-64"
        >
          <div className="mb-2 flex items-center justify-between">
            <h2 id={titleId} className="text-sm font-semibold text-slate-900">
              {PANEL_TITLE[panel]}
            </h2>
            <button
              type="button"
              onClick={() => setPanel(null)}
              aria-label={`${PANEL_TITLE[panel]} 닫기`}
              className="rounded-md p-1 text-slate-500 hover:bg-slate-200"
            >
              <CloseIcon width={16} height={16} />
            </button>
          </div>
          {active.isPending && <p className="text-sm text-slate-500">불러오는 중…</p>}
          {active.isError && (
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
      </div>
    </div>
  )
}
