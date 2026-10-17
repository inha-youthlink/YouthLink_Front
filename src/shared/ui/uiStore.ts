// 서버 상태가 아닌 UI 상태(모바일 드로어, 새 채팅 모달)만 담는 Zustand 스토어
import { create } from 'zustand'

interface UiState {
  isDrawerOpen: boolean
  isNewChatOpen: boolean
  openDrawer: () => void
  closeDrawer: () => void
  openNewChat: () => void
  closeNewChat: () => void
}

export const useUiStore = create<UiState>()((set) => ({
  isDrawerOpen: false,
  isNewChatOpen: false,
  openDrawer: () => set({ isDrawerOpen: true }),
  closeDrawer: () => set({ isDrawerOpen: false }),
  // 드로어 위에 모달을 겹치면 포커스 트랩이 둘이 되므로 드로어를 닫고 연다
  openNewChat: () => set({ isNewChatOpen: true, isDrawerOpen: false }),
  closeNewChat: () => set({ isNewChatOpen: false }),
}))
