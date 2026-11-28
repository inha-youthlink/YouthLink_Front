// 채팅 오른쪽 아래 떠 있는 알약 모양 버튼(로고 + "정책 추천 에이전트" 글씨): 누르면 정책 추천 에이전트 창을 연다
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
      // 보이는 글씨가 이름 안에 그대로 들어 있어 음성 명령("정책 추천 에이전트 누르기")으로도 찾는다
      aria-label={`${AGENT_NAME} 열기`}
      className="absolute right-4 bottom-full z-10 mb-3 flex items-center gap-2 rounded-full bg-white py-1.5 pr-4 pl-1.5 shadow-lg ring-1 shadow-brand-300/50 ring-brand-200 transition hover:-translate-y-0.5 hover:shadow-xl hover:ring-brand-400 focus-visible:outline-2 focus-visible:outline-brand-500 md:right-8"
    >
      <img src="/apple-touch-icon.png" alt="" className="size-10 rounded-full" />
      {/* 하늘색에서 남색으로 넘어가는 글씨. 가장 옅은 brand-600도 흰 배경 대비 4.5:1 이상 */}
      <span className="bg-linear-to-r from-brand-600 to-brand-900 bg-clip-text text-sm font-bold whitespace-nowrap text-transparent">
        {AGENT_NAME}
      </span>
    </button>
  )
}
