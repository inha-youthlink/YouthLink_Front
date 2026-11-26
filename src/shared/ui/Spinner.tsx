// 무언가를 찾거나 만드는 중임을 보여 주는 작은 회전 표시(장식용, 화면 읽기 프로그램은 옆 문구를 읽는다)
export function Spinner({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-3.5 shrink-0 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin ${className}`}
    />
  )
}
