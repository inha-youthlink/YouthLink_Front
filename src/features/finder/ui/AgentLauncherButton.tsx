// 채팅 오른쪽 아래 떠 있는 둥근 로고 버튼(위에 "정책 추천 에이전트" 작은 이름표): 누르면 정책 추천 에이전트 창을 연다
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
      // 버튼 자체는 투명하고, 위 작은 이름표와 아래 둥근 로고를 함께 감싼다. 효과·포커스 테두리는 로고 원에 준다
      className="group absolute right-4 bottom-full z-10 mb-3 flex flex-col items-center gap-1 outline-none md:right-8"
    >
      {/* 배경 없이 하늘색에서 남색으로 넘어가는 작은 글씨(가장 옅은 brand-600도 흰 배경 대비 4.5:1 이상).
          로고에 커서를 올리면 로고와 함께 살짝 뜨고 조금 더 진해진다 */}
      <span className="bg-linear-to-r from-brand-600 to-brand-900 bg-clip-text text-[11px] font-bold whitespace-nowrap text-transparent transition group-hover:-translate-y-0.5 group-hover:from-brand-700 group-focus-visible:from-brand-700">
        {AGENT_NAME}
      </span>
      <span className="flex size-16 items-center justify-center rounded-full bg-white shadow-lg ring-1 shadow-brand-300/50 ring-brand-200 transition group-hover:-translate-y-0.5 group-hover:shadow-xl group-hover:ring-brand-400 group-focus-visible:outline-2 group-focus-visible:outline-brand-500">
        <img src="/apple-touch-icon.png" alt="" className="size-11" />
      </span>
    </button>
  )
}
