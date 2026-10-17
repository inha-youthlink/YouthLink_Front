// 화면 하단에 잠깐 보였다 사라지는 안내 메시지(토스트) 스토어
import { create } from 'zustand'

export const TOAST_DURATION_MS = 3000

export interface Toast {
  id: number
  message: string
}

interface ToastState {
  toasts: Toast[]
  showToast: (message: string) => void
  dismissToast: (id: number) => void
}

let nextId = 1

export const useToastStore = create<ToastState>()((set, get) => ({
  toasts: [],
  showToast: (message) => {
    const id = nextId++
    set({ toasts: [...get().toasts, { id, message }] })
    setTimeout(() => get().dismissToast(id), TOAST_DURATION_MS)
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((toast) => toast.id !== id) }),
}))

/** 컴포넌트 밖(이벤트 핸들러, 훅 콜백)에서 쓰는 단축 함수 */
export function showToast(message: string): void {
  useToastStore.getState().showToast(message)
}
