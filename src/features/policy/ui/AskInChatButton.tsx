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

const BUTTON_CLASS = {
  normal:
    'rounded-full border border-brand-200 px-4 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50 disabled:border-slate-200 disabled:text-slate-400',
  compact: 'text-xs text-brand-600 underline hover:text-brand-800 disabled:text-slate-400',
}

export function AskInChatButton({ sessionId, policyId, title, compact = false }: AskInChatButtonProps) {
  const startTalkingPolicy = useUiStore((state) => state.startTalkingPolicy)
  const ask = useMutation({
    mutationFn: () => setCurrentPolicy(sessionId, policyId),
    // 성공하면 상세가 닫히며 이 컴포넌트가 사라지므로 mutate가 아닌 훅 옵션의 콜백을 쓴다
    onSuccess: () => startTalkingPolicy({ sessionId, policyId, title }),
  })

  return (
    <div className={compact ? '' : 'mt-3'}>
      <button
        type="button"
        onClick={() => ask.mutate()}
        disabled={ask.isPending}
        className={compact ? BUTTON_CLASS.compact : BUTTON_CLASS.normal}
      >
        채팅에서 물어보기
      </button>
      {ask.isError && (
        <p role="alert" className={compact ? 'mt-1 text-xs text-red-600' : 'mt-2 text-sm text-red-600'}>
          {ask.error instanceof ApiError ? ask.error.message : ASK_FAILED}
        </p>
      )}
    </div>
  )
}
