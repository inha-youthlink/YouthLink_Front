// 되돌릴 수 없는 작업 전에 사용자 확인을 받는 다이얼로그
import { useId, type ReactNode } from 'react'
import { Dialog } from './Dialog'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: ReactNode
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({ open, title, description, confirmLabel, onConfirm, onCancel }: ConfirmDialogProps) {
  const titleId = useId()
  const descriptionId = useId()

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      labelledBy={titleId}
      describedBy={descriptionId}
      role="alertdialog"
      className="p-6"
    >
      <h2 id={titleId} className="text-lg font-semibold text-slate-900">
        {title}
      </h2>
      <div id={descriptionId} className="mt-2 text-sm text-slate-600">
        {description}
      </div>
      <div className="mt-6 flex justify-end gap-2">
        {/* 실수로 Enter를 눌러도 위험한 작업이 실행되지 않도록 취소에 먼저 포커스가 간다 */}
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-brand-200 px-4 py-2 text-sm text-slate-700 hover:bg-brand-50"
        >
          취소
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="rounded-full bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
        >
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  )
}
