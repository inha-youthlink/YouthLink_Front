// 데이터를 받는 동안 보여 주는 회색 자리표시 줄. 화면 낭독기에는 회색 줄 대신 상태 문구가 있다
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
    // 문구와 함께 생겼다 사라지는 영역이라 라이브 영역(role="status")으로 두지 않는다. 미리 두지 않은 라이브 영역은
    // 읽히지 않는 경우가 많고(Step 5 규칙), 첫 화면에서는 세 곳이 한꺼번에 알림을 쌓는다. 둘러보기에서 읽히는 글로만 둔다
    <div className={`space-y-2 ${className}`}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className={`h-4 animate-pulse rounded-md bg-brand-100 motion-reduce:animate-none ${LINE_WIDTHS[index % LINE_WIDTHS.length]}`}
        />
      ))}
    </div>
  )
}
