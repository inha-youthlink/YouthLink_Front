// 익명 ID 초기화: 확인 후 새 ID로 바꾸고 캐시를 비운 뒤 처음 화면으로 이동한다
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { resetClientId } from '../../../api/clientId'
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog'
import { showToast } from '../../../shared/ui/toastStore'
import { isSessionScoped } from '../api/queries'

export function ResetClientIdButton() {
  const [isConfirming, setIsConfirming] = useState(false)
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  function handleConfirm() {
    setIsConfirming(false)
    resetClientId()
    navigate('/', { replace: true })
    // 곧 사라질 대화 화면의 쿼리는 버린다. 남겨 두면 새 ID로 다시 조회해 404가 난다
    queryClient.removeQueries({ predicate: isSessionScoped })
    // 나머지(최근 대화 목록 등)는 초기 상태로 되돌려 새 ID로 다시 받는다.
    // clear()는 쿼리를 지우기만 해서 구독 중인 목록이 다시 렌더링되기 전까지 옛 데이터를 그대로 보여 준다
    void queryClient.resetQueries()
    showToast('새 익명 ID로 시작합니다.')
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsConfirming(true)}
        className="w-full rounded-2xl px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"
      >
        익명 ID 초기화
      </button>
      <ConfirmDialog
        open={isConfirming}
        title="익명 ID를 초기화할까요?"
        description={
          <p>
            이 브라우저의 <strong>모든 대화와 스크랩을 다시 볼 수 없게</strong> 됩니다. 되돌릴 수 없습니다.
          </p>
        }
        confirmLabel="초기화"
        onConfirm={handleConfirm}
        onCancel={() => setIsConfirming(false)}
      />
    </>
  )
}
