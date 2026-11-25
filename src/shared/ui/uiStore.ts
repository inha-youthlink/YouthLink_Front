// 서버 상태가 아닌 UI 상태(모바일 드로어, 새 채팅·정책 검색 모달, 정책 상세)만 담는 Zustand 스토어
import { create } from 'zustand'

/** "채팅에서 물어보기"를 누른 정책. 채팅방(sessionId) 하나에만 속한다 */
export interface TalkingPolicy {
  sessionId: string
  policyId: string
  title: string
}

interface UiState {
  isDrawerOpen: boolean
  isNewChatOpen: boolean
  isPolicySearchOpen: boolean
  /** 상세를 보고 있는 정책 id. null이면 닫힘 */
  detailPolicyId: string | null
  /** 지금 이야기 중인 정책(입력창 위 표시). 질문을 보내거나 지우면 null */
  talkingPolicy: TalkingPolicy | null
  /** 올라갈 때마다 채팅 입력창이 포커스를 받는다 */
  inputFocusRequest: number
  openDrawer: () => void
  closeDrawer: () => void
  openNewChat: () => void
  closeNewChat: () => void
  openPolicySearch: () => void
  closePolicySearch: () => void
  openPolicyDetail: (policyId: string) => void
  closePolicyDetail: () => void
  /** 상세를 닫고 이 정책을 이야기 중으로 표시하며 입력창 포커스를 요청한다 */
  startTalkingPolicy: (policy: TalkingPolicy) => void
  clearTalkingPolicy: () => void
  /** 화면을 옮기면 떠 있는 드로어·검색·상세를 모두 닫는다(새 채팅 모달은 이동 전에 스스로 닫음) */
  closeOverlays: () => void
}

export const useUiStore = create<UiState>()((set) => ({
  isDrawerOpen: false,
  isNewChatOpen: false,
  isPolicySearchOpen: false,
  detailPolicyId: null,
  talkingPolicy: null,
  inputFocusRequest: 0,
  openDrawer: () => set({ isDrawerOpen: true }),
  closeDrawer: () => set({ isDrawerOpen: false }),
  // 드로어 위에 모달을 겹치면 포커스 트랩이 둘이 되므로 드로어를 닫고 연다
  openNewChat: () => set({ isNewChatOpen: true, isDrawerOpen: false }),
  closeNewChat: () => set({ isNewChatOpen: false }),
  openPolicySearch: () => set({ isPolicySearchOpen: true, isDrawerOpen: false }),
  closePolicySearch: () => set({ isPolicySearchOpen: false }),
  // 검색 결과에서 열면 검색 모달 위에 겹친다. 닫으면 검색 결과로 돌아간다.
  // 사이드바 스크랩(모바일 드로어)에서 열면 드로어는 닫는다
  openPolicyDetail: (policyId) => set({ detailPolicyId: policyId, isDrawerOpen: false }),
  closePolicyDetail: () => set({ detailPolicyId: null }),
  startTalkingPolicy: (policy) =>
    set((state) => ({
      talkingPolicy: policy,
      detailPolicyId: null,
      inputFocusRequest: state.inputFocusRequest + 1,
    })),
  clearTalkingPolicy: () => set({ talkingPolicy: null }),
  closeOverlays: () =>
    set({
      isDrawerOpen: false,
      isPolicySearchOpen: false,
      detailPolicyId: null,
    }),
}))
