// 앱 공통 레이아웃: md 이상은 고정 사이드바, 미만은 상단바 + 햄버거 드로어
import { useEffect, useId } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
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
  const location = useLocation()
  const drawerTitleId = useId()

  // 드로어에서 링크를 누르면 닫는다. 지금 보고 있는 대화를 다시 눌러도 key는 새로 생기므로 pathname 대신 key를 본다
  useEffect(() => {
    closeDrawer()
  }, [location.key, closeDrawer])

  return (
    <div className="flex h-dvh overflow-hidden bg-white text-slate-900">
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 md:block">
        <Sidebar />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 md:hidden">
          <button
            type="button"
            onClick={openDrawer}
            aria-label="메뉴 열기"
            aria-expanded={isDrawerOpen}
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100"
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
          className="absolute top-4 right-3 z-10 rounded-md p-1 text-slate-500 hover:bg-slate-200"
        >
          <CloseIcon />
        </button>
        <Sidebar />
      </Dialog>

      <NewChatModal />
      <Toaster />
    </div>
  )
}
