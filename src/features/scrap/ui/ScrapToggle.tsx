// 정책 스크랩 토글 버튼: 누르면 바로 바뀌고(낙관적), 실패하면 되돌리며 토스트로 알린다
import type { PolicySummary } from '../../../api/types'
import { BookmarkIcon } from '../../../shared/ui/icons'
import { useIsScrapped, useToggleScrap } from '../api/queries'

export function ScrapToggle({ policy }: { policy: PolicySummary }) {
  const scrapped = useIsScrapped(policy.id)
  const toggle = useToggleScrap(policy)
  const isScrapped = scrapped.data ?? false

  return (
    <button
      type="button"
      aria-pressed={isScrapped}
      aria-label="스크랩"
      title={isScrapped ? '스크랩 해제' : '스크랩'}
      // 목록을 한 번도 받지 못했으면 지금 상태를 몰라 반대로 보낼 수 있으므로 막는다(다시 받다 실패한 경우는 이전 목록 기준)
      disabled={scrapped.data === undefined}
      onClick={() => toggle.mutate(isScrapped)}
      className="rounded-xl p-1 text-slate-400 hover:text-brand-600 disabled:opacity-40 aria-pressed:text-brand-600"
    >
      <BookmarkIcon filled={isScrapped} width={18} height={18} />
    </button>
  )
}
