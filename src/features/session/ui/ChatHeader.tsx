// 채팅 화면 상단: 세션 제목과 프로필 칩(지역/카테고리/연령대), 메뉴 자리
import type { ChatSession } from '../../../api/types'
import { MoreIcon } from '../../../shared/ui/icons'
import { ageGroupLabel, CATEGORY_LABEL, REGION_LABEL } from '../model/options'

export function ChatHeader({ session }: { session: ChatSession }) {
  const chips = [
    { key: 'region', label: REGION_LABEL[session.profile.region] },
    { key: 'category', label: CATEGORY_LABEL[session.category] },
    { key: 'age', label: ageGroupLabel(session.profile.age) },
  ]

  return (
    <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
      <h1 className="min-w-0 truncate text-sm font-semibold text-slate-900 sm:text-base">{session.title}</h1>
      <ul aria-label="대화 조건" className="flex shrink-0 gap-1.5">
        {chips.map((chip) => (
          <li
            key={chip.key}
            className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs text-blue-700"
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
        className="ml-auto shrink-0 rounded-md p-1 text-slate-400"
      >
        <MoreIcon />
      </button>
    </header>
  )
}
