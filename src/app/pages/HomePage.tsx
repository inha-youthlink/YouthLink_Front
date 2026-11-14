// 첫 화면: 선택된 대화가 없을 때 새 채팅을 유도한다
import { PlusIcon } from '../../shared/ui/icons'
import { useUiStore } from '../../shared/ui/uiStore'

export function HomePage() {
  const openNewChat = useUiStore((state) => state.openNewChat)

  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
      <img src="/YouthLink_Logo.png" alt="" className="w-48 max-w-full sm:w-60" />
      <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">나에게 맞는 청년 정책을 찾아보세요</h1>
      <p className="max-w-md text-sm text-slate-600">
        프로필을 알려 주시면, 받을 수 있는 정책과 신청 방법을 대화로 안내해 드려요.
      </p>
      <button
        type="button"
        onClick={openNewChat}
        className="mt-2 flex items-center gap-1 rounded-full bg-brand-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
      >
        <PlusIcon width={16} height={16} />새 채팅 시작
      </button>
    </section>
  )
}
