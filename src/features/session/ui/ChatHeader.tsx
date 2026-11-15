// 채팅 화면 상단: 세션 제목, 프로필 칩(지역/연령대), 프로필 전체 보기 버튼
import { useState } from 'react'
import type { ChatSession } from '../../../api/types'
import { MoreIcon } from '../../../shared/ui/icons'
import { useRegions } from '../../region/api/queries'
import { regionName } from '../../region/model/regionName'
import { ageGroupLabel } from '../model/options'
import { SessionProfileDialog } from './SessionProfileDialog'

export function ChatHeader({ session }: { session: ChatSession }) {
  const regions = useRegions()
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  // 목록을 받기 전에는 코드가 잠깐 보이지 않게 칩을 빼고, 받았는데 목록에 없으면 코드를 그대로 보여 준다
  const regionLabel = regions.data && (regionName(regions.data, session.profile.region) ?? session.profile.region)
  const chips = [
    { key: 'region', label: regionLabel },
    { key: 'age', label: ageGroupLabel(session.profile.age) },
  ].filter((chip): chip is { key: string; label: string } => Boolean(chip.label))

  return (
    <>
      <header className="flex items-center gap-3 border-b border-brand-100 bg-white/60 px-4 py-3 backdrop-blur">
        <h1 className="min-w-0 truncate text-sm font-semibold text-slate-900 sm:text-base">{session.title}</h1>
        <ul aria-label="대화 조건" className="flex shrink-0 gap-1.5">
          {chips.map((chip) => (
            <li
              key={chip.key}
              className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-xs text-brand-700"
            >
              {chip.label}
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setIsProfileOpen(true)}
          aria-label="프로필 보기"
          className="ml-auto shrink-0 rounded-full p-1 text-slate-500 hover:bg-brand-100 hover:text-brand-700"
        >
          <MoreIcon />
        </button>
      </header>
      {/* backdrop-blur가 fixed 요소의 기준이 되어 다이얼로그가 헤더 안에 갇히므로 헤더 밖에 둔다 */}
      <SessionProfileDialog
        open={isProfileOpen}
        profile={session.profile}
        regionLabel={regionLabel}
        onClose={() => setIsProfileOpen(false)}
      />
    </>
  )
}
