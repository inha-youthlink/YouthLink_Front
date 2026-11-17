// 추천 에이전트 창: 채팅 화면 오른쪽 절반(md 미만은 전체)에 열려 먼저 분야·세부를 묻고, 창 안 오른쪽 열에 지금 맞는 정책을 실시간으로 보여 준다
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ChatSession, Profile } from '../../../api/types'
import { CloseIcon } from '../../../shared/ui/icons'
import { UserBubble } from '../../chat/ui/MessageList'
import { useRegions } from '../../region/api/queries'
import { regionName } from '../../region/model/regionName'
import { EMPLOYMENT_STATUS_LABEL } from '../../session/model/options'
import type { LiveSource } from '../model/liveSource'
import { chatQuestion, nextQuestion, type FinderAnswer } from '../model/questions'
import { BotBubble, BUBBLE_INDENT_CLASS } from './BotBubble'
import { FinderQuestionStep } from './FinderQuestionStep'
import { FinderResults } from './FinderResults'
import { LivePolicyPanel } from './LivePolicyPanel'

interface RecommendAgentPanelProps {
  session: ChatSession
  answers: FinderAnswer[]
  onAnswersChange: (answers: FinderAnswer[]) => void
  /** 창 안 목록의 기준. 에이전트 답과 채팅 질문 중 마지막 쪽을 채팅 화면이 고른다 */
  liveSource: LiveSource
  /** 닫으면 채팅 화면이 답을 비운다. 다시 열면 처음부터 */
  onClose: () => void
  /** 채팅방에 질문을 보낸다. 답변을 받는 중이라 보내지 못하면 false */
  onAskInChat: (text: string) => boolean
}

export function RecommendAgentPanel({ session, liveSource, onClose, ...conversation }: RecommendAgentPanelProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLElement>(null)

  // 로고 버튼은 열리면 사라지므로 창으로 포커스를 옮긴다. 모달이 아니라 가두지는 않는다
  useEffect(() => {
    panelRef.current?.focus()
  }, [])

  return (
    // @container: 창 너비(화면에 따라 256~600px쯤)에 맞춰 대화 | 목록 나란히 또는 대화만으로 바꾼다
    <section
      ref={panelRef}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="@container absolute inset-0 z-30 flex flex-col bg-white outline-none md:static md:z-auto md:w-1/2 md:shrink-0 md:border-l md:border-brand-100 md:bg-white/70 md:backdrop-blur"
    >
      <div className="flex items-center gap-3 border-b border-brand-100 px-4 py-3">
        <img src="/apple-touch-icon.png" alt="" className="size-9 rounded-full bg-white ring-1 ring-brand-200" />
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-sm font-semibold text-slate-900">
            추천 에이전트
          </h2>
          <p className="truncate text-xs text-slate-500">먼저 여쭤보고 맞는 정책을 찾아 드려요</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="추천 에이전트 닫기"
          className="rounded-xl p-1 text-slate-500 hover:bg-brand-50 hover:text-brand-700"
        >
          <CloseIcon />
        </button>
      </div>
      <div className="flex min-h-0 flex-1">
        <AgentConversation session={session} {...conversation} />
        <LivePolicyPanel sessionId={session.id} source={liveSource} />
      </div>
    </section>
  )
}

interface AgentConversationProps {
  session: ChatSession
  answers: FinderAnswer[]
  onAnswersChange: (answers: FinderAnswer[]) => void
  onAskInChat: (text: string) => boolean
}

function AgentConversation({ session, answers, onAnswersChange, onAskInChat }: AgentConversationProps) {
  const regions = useRegions()
  const [shouldRetype, setShouldRetype] = useState(false)
  const [hasAskFailed, setHasAskFailed] = useState(false)
  // 열자마자 칩으로 포커스를 옮기지 않는다. 사용자가 창 안에서 누른 뒤부터 새 질문으로 옮긴다
  const [hasInteracted, setHasInteracted] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const question = nextQuestion(answers)

  // 답할 때마다 새 질문·결과가 보이게 맨 아래로 내린다
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [answers])

  function update(next: FinderAnswer[], retype = false) {
    onAnswersChange(next)
    setShouldRetype(retype)
    setHasAskFailed(false)
    setHasInteracted(true)
  }

  return (
    <div ref={scrollRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-5">
      <div role="log" aria-label="에이전트 대화" className="flex flex-col gap-4">
        <BotBubble>{greeting(session.profile, regionName(regions.data, session.profile.region))}</BotBubble>
        {answers.map((answer, index) => (
          // 답은 끝에서만 붙이고 떼므로 순서가 곧 정체성이다
          <Fragment key={index}>
            <BotBubble>{nextQuestion(answers.slice(0, index))?.text}</BotBubble>
            <UserBubble content={answer.label} />
          </Fragment>
        ))}
        {question ? (
          <FinderQuestionStep
            key={question.id}
            question={question}
            autoFocus={hasInteracted}
            startTyping={shouldRetype}
            onAnswer={(answer) => update([...answers, answer])}
            onBack={answers.length > 0 ? () => update(answers.slice(0, -1)) : undefined}
          />
        ) : (
          <FinderResults
            answers={answers}
            sessionId={session.id}
            onBack={() => update(answers.slice(0, -1))}
            onRetype={() => update(answers.slice(0, -1), true)}
            onReset={() => update([])}
            onAskInChat={() => setHasAskFailed(!onAskInChat(chatQuestion(answers)))}
          />
        )}
        {hasAskFailed && (
          <p role="alert" className={`${BUBBLE_INDENT_CLASS} text-sm text-red-600`}>
            지금은 채팅으로 보낼 수 없어요. 받고 있는 답변이 끝난 뒤 다시 눌러 주세요.
          </p>
        )}
      </div>
    </div>
  )
}

/** 프로필은 이미 있으므로 다시 묻지 않고, 어떤 조건으로 찾는지만 알린다. 지역 목록을 받기 전에는 지역을 뺀다 */
function greeting(profile: Profile, regionLabel: string | undefined): string {
  const conditions = [regionLabel, `만 ${profile.age}세`, EMPLOYMENT_STATUS_LABEL[profile.employmentStatus]]
    .filter(Boolean)
    .join(' · ')
  return `안녕하세요! 이 대화의 프로필(${conditions})에 맞는 정책을 찾아 드릴게요.\n몇 가지만 여쭤볼게요.`
}
