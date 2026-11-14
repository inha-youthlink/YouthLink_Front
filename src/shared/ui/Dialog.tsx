// 모달·드로어 공용 다이얼로그: 배경 클릭과 ESC로 닫고 포커스를 안에 가둔다
import { useRef, type ReactNode } from 'react'
import { useFocusTrap } from './useFocusTrap'

interface DialogProps {
  open: boolean
  onClose: () => void
  /** 제목 요소의 id. 스크린 리더가 다이얼로그 이름으로 읽는다 */
  labelledBy: string
  /** 설명 요소의 id. alertdialog는 열릴 때 이 내용을 함께 읽힌다 */
  describedBy?: string
  /** center: 가운데 모달, left: 왼쪽에서 나오는 드로어, sheet: md 미만은 풀스크린이고 이상은 가운데 모달 */
  placement?: 'center' | 'left' | 'sheet'
  /** 확인 다이얼로그처럼 사용자 응답이 필요한 경우 'alertdialog' */
  role?: 'dialog' | 'alertdialog'
  className?: string
  children: ReactNode
}

const PLACEMENT_CLASS: Record<NonNullable<DialogProps['placement']>, string> = {
  center: 'm-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-3xl',
  left: 'h-full w-72 max-w-[85vw] rounded-r-3xl',
  sheet:
    'h-full w-full overflow-y-auto md:m-auto md:h-auto md:max-h-[90dvh] md:w-[calc(100%-2rem)] md:max-w-lg md:rounded-3xl',
}

export function Dialog({ open, ...props }: DialogProps) {
  // 닫혀 있으면 마운트하지 않아야 열 때마다 포커스 트랩이 새로 걸린다
  return open ? <DialogPanel {...props} /> : null
}

function DialogPanel({
  onClose,
  labelledBy,
  describedBy,
  placement = 'center',
  role = 'dialog',
  className = '',
  children,
}: Omit<DialogProps, 'open'>) {
  const panelRef = useRef<HTMLDivElement>(null)
  useFocusTrap(panelRef, onClose)

  const layout = PLACEMENT_CLASS[placement]

  return (
    <div className="fixed inset-0 z-40 flex">
      <div className="absolute inset-0 bg-slate-900/40" aria-hidden="true" onClick={onClose} />
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={`relative bg-white shadow-sm outline-none ${layout} ${className}`}
      >
        {children}
      </div>
    </div>
  )
}
