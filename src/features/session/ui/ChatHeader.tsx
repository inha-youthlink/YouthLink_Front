// 채팅 화면 상단: 세션 제목과 프로필 칩(지역/연령대), 메뉴 자리
import type { ChatSession } from '../../../api/types'
import { MoreIcon } from '../../../shared/ui/icons'
import { useRegions } from '../../region/api/queries'
import { regionName } from '../../region/model/regionName'
import { ageGroupLabel } from '../model/options'

export function ChatHeader({ session }: { session: ChatSession }) {
  const regions = useRegions()
  // 목록을 받기 전에는 코드가 잠깐 보이지 않게 칩을 빼고, 받았는데 목록에 없으면 코드를 그대로 보여 준다
  const regionLabel = regions.data && (regionName(regions.data, session.profile.region) ?? session.profile.region)
  const chips = [
    { key: 'region', label: regionLabel },
    { key: 'age', label: ageGroupLabel(session.profile.age) },
  ].filter((chip): chip is { key: string; label: string } => Boolean(chip.label))

  return (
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
      {/* 메뉴 항목(이름 변경 등)은 아직 정하지 않아 자리만 둔다 */}
      <button
        type="button"
        disabled
        aria-label="대화 메뉴"
        className="ml-auto shrink-0 rounded-full p-1 text-slate-400"
      >
        <MoreIcon />
      </button>
    </header>
  )
}
