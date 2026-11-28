// 채팅방에서 연 정책 상세의 보조 버튼: 이 정책을 현재 정책으로 지정하고 상세를 닫은 뒤 채팅 입력창으로 돌려보낸다
import { useMutation } from '@tanstack/react-query'
import { ApiError } from '../../../api/client'
import { setCurrentPolicy } from '../../../api/endpoints/agent'
import { useUiStore } from '../../../shared/ui/uiStore'

const ASK_FAILED = '이 정책을 채팅에 연결하지 못했어요. 다시 시도해 주세요.'

interface AskInChatButtonProps {
  sessionId: string
  policyId: string
  title: string
  /** 추천 에이전트 카드처럼 좁은 곳에서는 "상세보기"와 같은 작은 글자 링크 모양으로 */
  compact?: boolean
}

/** 추천 에이전트 카드의 작은 알약 버튼. 옆의 "상세보기"도 같은 모양·높이로 맞추려고 내보낸다 */
export const COMPACT_BUTTON_CLASS =
  'inline-flex items-center rounded-full bg-brand-50 px-2.5 py-1 text-xs leading-none font-medium text-brand-700 ring-1 ring-brand-200 transition hover:bg-brand-100 hover:text-brand-800 disabled:bg-slate-50 disabled:text-slate-400 disabled:ring-slate-200'

const BUTTON_CLASS = {
  normal:
    'rounded-full border border-brand-200 px-4 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50 disabled:border-slate-200 disabled:text-slate-400',
  compact: COMPACT_BUTTON_CLASS,
}

export function AskInChatButton({ sessionId, policyId, title, compact = false }: AskInChatButtonProps) {
  const startTalkingPolicy = useUiStore((state) => state.startTalkingPolicy)
  const ask = useMutation({
    mutationFn: () => setCurrentPolicy(sessionId, policyId),
    // 성공하면 상세가 닫히며 이 컴포넌트가 사라지므로 mutate가 아닌 훅 옵션의 콜백을 쓴다
    onSuccess: () => startTalkingPolicy({ sessionId, policyId, title }),
  })

  return (
    // compact는 감싼 div를 레이아웃에서 빼(contents) 버튼이 카드의 버튼 줄에 바로 놓이게 한다(높이 맞춤)
    <div className={compact ? 'contents' : 'mt-3'}>
      <button
        type="button"
        onClick={() => ask.mutate()}
        disabled={ask.isPending}
        className={compact ? BUTTON_CLASS.compact : BUTTON_CLASS.normal}
      >
        채팅에서 물어보기
      </button>
      {ask.isError && (
        <p role="alert" className={compact ? 'basis-full text-xs text-red-600' : 'mt-2 text-sm text-red-600'}>
          {ask.error instanceof ApiError ? ask.error.message : ASK_FAILED}
        </p>
      )}
    </div>
  )
}
