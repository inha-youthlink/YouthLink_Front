// 앱 공통 레이아웃: md 이상은 고정 사이드바, 미만은 상단바 + 햄버거 드로어
import { useEffect, useId } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { PolicyDetail } from '../../features/policy/ui/PolicyDetail'
import { PolicySearchModal } from '../../features/policy/ui/PolicySearchModal'
import { useUrgentScrapToast } from '../../features/scrap/hooks/useUrgentScrapToast'
import { NewChatModal } from '../../features/session/ui/NewChatModal'
import { Dialog } from '../../shared/ui/Dialog'
import { CloseIcon, MenuIcon } from '../../shared/ui/icons'
import { Toaster } from '../../shared/ui/Toaster'
import { useUiStore } from '../../shared/ui/uiStore'
import { Sidebar } from './Sidebar'

export function AppLayout() {
  const isDrawerOpen = useUiStore((state) => state.isDrawerOpen)
  const openDrawer = useUiStore((state) => state.openDrawer)
  const closeDrawer = useUiStore((state) => state.closeDrawer)
  const closeOverlays = useUiStore((state) => state.closeOverlays)
  const location = useLocation()
  const drawerTitleId = useId()
  // 사이드바는 화면 크기에 따라 두 번 렌더링되므로 진입 안내는 레이아웃에서 한 번만 건다
  useUrgentScrapToast()

  // 드로어에서 링크를 누르면 닫는다. 지금 보고 있는 대화를 다시 눌러도 key는 새로 생기므로 pathname 대신 key를 본다.
  // 뒤로가기 등으로 화면이 바뀌면 이전 화면 기준으로 연 검색·상세도 함께 닫는다
  useEffect(() => {
    closeOverlays()
  }, [location.key, closeOverlays])

  return (
    <div className="flex h-dvh overflow-hidden bg-linear-to-br from-brand-100 via-brand-50 to-white text-slate-900">
      <aside className="hidden w-64 shrink-0 p-3 pr-0 md:block">
        <Sidebar />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b border-brand-100 bg-white/80 px-3 py-2 backdrop-blur md:hidden">
          <button
            type="button"
            onClick={openDrawer}
            aria-label="메뉴 열기"
            aria-expanded={isDrawerOpen}
            className="rounded-full p-1.5 text-slate-600 hover:bg-brand-100"
          >
            <MenuIcon />
          </button>
          <Link to="/">
            <img src="/YouthLink_Logo.png" alt="YouthLink 홈" className="h-8 w-28 object-cover" />
          </Link>
        </header>
        <main className="flex min-h-0 flex-1 flex-col">
          <Outlet />
        </main>
      </div>

      <Dialog open={isDrawerOpen} onClose={closeDrawer} labelledBy={drawerTitleId} placement="left">
        <h2 id={drawerTitleId} className="sr-only">
          메뉴
        </h2>
        <button
          type="button"
          onClick={closeDrawer}
          aria-label="메뉴 닫기"
          className="absolute top-4 right-3 z-10 rounded-full p-1 text-slate-500 hover:bg-brand-100"
        >
          <CloseIcon />
        </button>
        <Sidebar />
      </Dialog>

      <NewChatModal />
      <PolicySearchModal />
      {/* 검색 결과에서 연 상세가 검색 모달 위에 오도록 뒤에 둔다 */}
      <PolicyDetail />
      <Toaster />
    </div>
  )
}
