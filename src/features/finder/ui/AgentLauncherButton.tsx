// 채팅 오른쪽 아래 떠 있는 둥근 로고 버튼: 누르면 정책 추천 에이전트 창을 연다
import { useEffect, useRef } from 'react'
import { AGENT_NAME } from './RecommendAgentPanel'

interface AgentLauncherButtonProps {
  onClick: () => void
  /** 에이전트를 닫고 다시 나타날 때 포커스를 되돌린다 */
  autoFocus: boolean
}

export function AgentLauncherButton({ onClick, autoFocus }: AgentLauncherButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (autoFocus) buttonRef.current?.focus()
  }, [autoFocus])

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      aria-label={`${AGENT_NAME} 열기`}
      title={AGENT_NAME}
      className="absolute right-4 bottom-full z-10 mb-3 flex size-16 items-center justify-center rounded-full bg-white shadow-lg ring-1 shadow-brand-300/50 ring-brand-200 transition hover:-translate-y-0.5 hover:shadow-xl hover:ring-brand-400 focus-visible:outline-2 focus-visible:outline-brand-500 md:right-8"
    >
      <img src="/apple-touch-icon.png" alt="" className="size-11" />
    </button>
  )
}
