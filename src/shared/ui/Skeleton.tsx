// 데이터를 받는 동안 보여 주는 회색 자리표시 줄. 화면 낭독기에는 상태 문구만 읽힌다
const LINE_WIDTHS = ['w-full', 'w-5/6', 'w-2/3', 'w-3/4']

interface SkeletonProps {
  /** 자리표시 줄 수 */
  lines?: number
  /** 화면 낭독기에 읽힐 상태 문구 */
  label?: string
  className?: string
}

export function Skeleton({ lines = 3, label = '불러오는 중…', className = '' }: SkeletonProps) {
  return (
    <div role="status" className={`space-y-2 ${className}`}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className={`h-4 animate-pulse rounded bg-slate-200 motion-reduce:animate-none ${LINE_WIDTHS[index % LINE_WIDTHS.length]}`}
        />
      ))}
    </div>
  )
}
