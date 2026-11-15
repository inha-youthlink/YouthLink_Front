// 채팅방 삭제 버튼: 확인 창을 띄운 뒤 지우고, 보던 대화였다면 처음 화면으로 옮긴다
import { useState } from 'react'
import { useMatch, useNavigate } from 'react-router'
import type { ChatSession } from '../../../api/types'
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog'
import { TrashIcon } from '../../../shared/ui/icons'
import { showToast } from '../../../shared/ui/toastStore'
import { useDeleteSession } from '../api/queries'

export function DeleteSessionButton({ session }: { session: ChatSession }) {
  const [isConfirming, setIsConfirming] = useState(false)
  const navigate = useNavigate()
  const activeSessionId = useMatch('/chat/:sessionId')?.params.sessionId
  const remove = useDeleteSession((sessionId) => {
    if (sessionId === activeSessionId) navigate('/', { replace: true })
  })

  function handleConfirm() {
    setIsConfirming(false)
    remove.mutate(session.id, {
      onSuccess: () => showToast('대화를 삭제했어요.'),
      onError: (error) => showToast(error.message || '대화를 삭제하지 못했어요. 다시 시도해 주세요.'),
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsConfirming(true)}
        disabled={remove.isPending}
        aria-label={`'${session.title}' 대화 삭제`}
        className="shrink-0 rounded-full p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
      >
        <TrashIcon width={16} height={16} />
      </button>
      <ConfirmDialog
        open={isConfirming}
        title="이 대화를 삭제할까요?"
        description={
          <p>
            <strong>'{session.title}'</strong>의 메시지가 모두 지워지고 되돌릴 수 없어요. 스크랩한 정책은 그대로 남아요.
          </p>
        }
        confirmLabel="삭제"
        onConfirm={handleConfirm}
        onCancel={() => setIsConfirming(false)}
      />
    </>
  )
}
