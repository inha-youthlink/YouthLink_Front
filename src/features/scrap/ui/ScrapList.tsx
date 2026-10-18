// 사이드바 '스크랩' 섹션: 스크랩한 정책과 D-day(7일 이하는 빨간 배지). 누르면 상세를 연다
import { useId } from 'react'
import { getDday } from '../../../shared/lib/dday'
import { Skeleton } from '../../../shared/ui/Skeleton'
import { useUiStore } from '../../../shared/ui/uiStore'
import { useScraps } from '../api/queries'

export function ScrapList() {
  const scraps = useScraps()
  const openPolicyDetail = useUiStore((state) => state.openPolicyDetail)
  const titleId = useId()

  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className="mb-2 px-2 text-xs font-medium text-slate-500">
        스크랩
      </h2>
      {/* 다시 받다 실패해도 이전에 받은 목록이 있으면 그대로 보여 준다 */}
      {scraps.isPending ? (
        <Skeleton lines={2} label="스크랩을 불러오는 중…" className="px-2" />
      ) : !scraps.data ? (
        <div className="px-2 text-sm text-slate-500">
          <p>스크랩을 불러오지 못했어요.</p>
          <button type="button" onClick={() => scraps.refetch()} className="mt-1 text-blue-600 underline">
            다시 시도
          </button>
        </div>
      ) : scraps.data.length === 0 ? (
        <p className="px-2 text-sm text-slate-400">스크랩한 정책이 없어요.</p>
      ) : (
        <ul className="space-y-0.5">
          {scraps.data.map(({ policy }) => {
            const dday = getDday(policy.applyEnd)
            return (
              <li key={policy.id}>
                <button
                  type="button"
                  onClick={() => openPolicyDetail(policy.id)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-sm text-slate-700 hover:bg-slate-100"
                >
                  {/* 버튼 이름이 '정책명D-5'로 붙지 않게 띄우고, 빨간색으로만 전하던 임박 여부를 글로도 알린다 */}
                  <span className="truncate">{policy.title}</span>{' '}
                  {dday.isUrgent && <span className="sr-only">마감 임박,</span>}{' '}
                  {dday.label && (
                    <span
                      className={`shrink-0 rounded-full px-1.5 text-xs whitespace-nowrap ${
                        dday.isUrgent
                          ? 'bg-red-100 font-semibold text-red-600'
                          : dday.isClosed
                            ? 'text-slate-400'
                            : 'text-slate-500'
                      }`}
                    >
                      {dday.label}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
