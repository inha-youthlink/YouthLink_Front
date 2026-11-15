// 사이드바: 로고, 정책 검색, 최근 대화 목록, 새 채팅, 스크랩, 사용자 설정
import { useId, useState } from 'react'
import { Link, NavLink } from 'react-router'
import { ScrapList } from '../../features/scrap/ui/ScrapList'
import { useSessions } from '../../features/session/api/queries'
import { DeleteSessionButton } from '../../features/session/ui/DeleteSessionButton'
import { ResetClientIdButton } from '../../features/session/ui/ResetClientIdButton'
import { PlusIcon, SearchIcon } from '../../shared/ui/icons'
import { Skeleton } from '../../shared/ui/Skeleton'
import { useUiStore } from '../../shared/ui/uiStore'

export function Sidebar() {
  const openNewChat = useUiStore((state) => state.openNewChat)
  const openPolicySearch = useUiStore((state) => state.openPolicySearch)
  const recentId = useId()

  return (
    <nav aria-label="사이드바" className="flex h-full flex-col rounded-3xl bg-white/90 px-3 py-4 shadow-sm">
      <Link to="/" className="mb-6 block px-2">
        {/* 로고 파일 위아래 여백이 커서 object-cover로 글자 부분만 보이게 자른다 */}
        <img src="/YouthLink_Logo.png" alt="YouthLink 홈" className="h-10 w-40 object-cover" />
      </Link>

      <button
        type="button"
        onClick={openPolicySearch}
        className="flex w-full items-center gap-2 rounded-full border border-brand-100 bg-brand-50 px-4 py-2.5 text-sm text-slate-500 transition-colors hover:border-brand-300 hover:bg-white hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-brand-400"
      >
        {/* 누르면 검색 창이 열리므로 입력칸처럼 보이게 한다 */}
        <SearchIcon width={16} height={16} className="shrink-0 text-brand-500" />
        정책 검색
      </button>

      <div className="mt-4 min-h-0 flex-1 space-y-6 overflow-y-auto">
        <section aria-labelledby={recentId}>
          <h2 id={recentId} className="mb-2 px-2 text-xs font-medium text-slate-500">
            최근 대화
          </h2>
          <SessionList />
          <button
            type="button"
            onClick={openNewChat}
            className="mt-3 flex w-full items-center justify-center gap-1 rounded-full bg-brand-100 py-2 text-sm font-medium text-brand-800 hover:bg-brand-200"
          >
            <PlusIcon width={16} height={16} />새 채팅
          </button>
        </section>
        <ScrapList />
      </div>

      <UserSettings />
    </nav>
  )
}

function SessionList() {
  const sessions = useSessions()

  if (sessions.isPending) return <Skeleton lines={2} label="최근 대화를 불러오는 중…" className="px-2" />
  if (sessions.isError) {
    return (
      <div className="px-2 text-sm text-slate-500">
        <p>목록을 불러오지 못했어요.</p>
        <button type="button" onClick={() => sessions.refetch()} className="mt-1 text-brand-700 underline">
          다시 시도
        </button>
      </div>
    )
  }
  if (sessions.data.length === 0) return <p className="px-2 text-sm text-slate-400">아직 대화가 없어요.</p>

  return (
    <ul className="space-y-0.5">
      {sessions.data.map((session) => (
        <li key={session.id} className="flex items-center gap-0.5">
          <NavLink
            to={`/chat/${encodeURIComponent(session.id)}`}
            className={({ isActive }) =>
              `block min-w-0 flex-1 truncate rounded-2xl px-2 py-2 text-sm ${
                isActive ? 'bg-brand-100 font-medium text-brand-800' : 'text-slate-700 hover:bg-brand-50'
              }`
            }
          >
            {session.title}
          </NavLink>
          <DeleteSessionButton session={session} />
        </li>
      ))}
    </ul>
  )
}

function UserSettings() {
  const [isOpen, setIsOpen] = useState(false)
  const panelId = useId()

  return (
    <div className="mt-3 border-t border-brand-100 pt-3">
      {/* aria-controls가 늘 있는 요소를 가리키도록 접혀 있을 때도 렌더링하고 숨긴다 */}
      <div id={panelId} hidden={!isOpen} className="mb-1">
        <ResetClientIdButton />
      </div>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full rounded-2xl py-2 text-sm text-slate-600 hover:bg-brand-50"
      >
        사용자 설정
      </button>
    </div>
  )
}
