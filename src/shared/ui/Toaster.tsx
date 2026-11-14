// 토스트 스토어의 메시지를 화면 하단에 표시하고 스크린 리더에 알린다
import { useToastStore } from './toastStore'

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts)

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((toast) => (
        <p key={toast.id} className="rounded-2xl bg-slate-800 px-4 py-2 text-sm text-white shadow-sm">
          {toast.message}
        </p>
      ))}
    </div>
  )
}
