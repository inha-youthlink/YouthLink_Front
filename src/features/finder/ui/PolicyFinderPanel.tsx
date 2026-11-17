// 정책 찾기 도우미 패널: 채팅 위에 떠서(모달 아님) 챗봇이 먼저 분야·세부를 묻는다. 답은 채팅 화면이 갖고 오른쪽 목록 갱신에 쓴다
import { Fragment, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ChatSession, Profile } from '../../../api/types'
import { CloseIcon } from '../../../shared/ui/icons'
import { UserBubble } from '../../chat/ui/MessageList'
import { useRegions } from '../../region/api/queries'
import { regionName } from '../../region/model/regionName'
import { EMPLOYMENT_STATUS_LABEL } from '../../session/model/options'
import { chatQuestion, nextQuestion, type FinderAnswer } from '../model/questions'
import { BotBubble, BUBBLE_INDENT_CLASS } from './BotBubble'
import { FinderQuestionStep } from './FinderQuestionStep'
import { FinderResults } from './FinderResults'

const ICON_BUTTON_CLASS = 'rounded-xl p-1 text-slate-500 hover:bg-brand-50 hover:text-brand-700'

interface PolicyFinderPanelProps {
  session: ChatSession
  answers: FinderAnswer[]
  onAnswersChange: (answers: FinderAnswer[]) => void
  isMinimized: boolean
  onToggleMinimize: () => void
  /** 닫으면 채팅 화면이 답을 비운다. 다시 열면 처음부터 */
  onClose: () => void
  /** 채팅방에 질문을 보낸다. 답변을 받는 중이라 보내지 못하면 false */
  onAskInChat: (text: string) => boolean
}

export function PolicyFinderPanel({ isMinimized, onToggleMinimize, onClose, ...conversation }: PolicyFinderPanelProps) {
  const titleId = useId()
  return (
    // 배경을 가리거나 포커스를 가두지 않는다. 채팅을 보면서 함께 쓰는 창이다
    <section
      aria-labelledby={titleId}
      className="absolute right-4 bottom-full z-20 mb-2 flex w-[calc(100%-2rem)] max-w-md flex-col overflow-hidden rounded-3xl border border-brand-200 bg-white shadow-xl shadow-brand-200/60 md:right-8 md:w-[calc(100%-4rem)]"
    >
      <div className="flex items-center gap-1 border-b border-brand-100 bg-brand-50/60 px-4 py-2.5">
        <h2 id={titleId} className="flex-1 text-sm font-semibold text-slate-900">
          정책 찾기 도우미
        </h2>
        <button
          type="button"
          onClick={onToggleMinimize}
          aria-label={isMinimized ? '정책 찾기 도우미 펼치기' : '정책 찾기 도우미 접기'}
          aria-expanded={!isMinimized}
          className={ICON_BUTTON_CLASS}
        >
          <ChevronIcon isUp={isMinimized} />
        </button>
        <button type="button" onClick={onClose} aria-label="정책 찾기 도우미 닫기" className={ICON_BUTTON_CLASS}>
          <CloseIcon width={18} height={18} />
        </button>
      </div>
      {/* 접어도 언마운트하지 않아 적던 글자와 질문 위치가 남는다 */}
      <FinderConversation
        {...conversation}
        isHidden={isMinimized}
        onAsked={() => {
          if (!isMinimized) onToggleMinimize()
        }}
      />
    </section>
  )
}

function ChevronIcon({ isUp }: { isUp: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d={isUp ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

interface FinderConversationProps {
  session: ChatSession
  answers: FinderAnswer[]
  onAnswersChange: (answers: FinderAnswer[]) => void
  onAskInChat: (text: string) => boolean
  isHidden: boolean
  /** 채팅으로 보낸 뒤. 답변이 보이게 패널을 접는다 */
  onAsked: () => void
}

function FinderConversation({
  session,
  answers,
  onAnswersChange,
  onAskInChat,
  isHidden,
  onAsked,
}: FinderConversationProps) {
  const regions = useRegions()
  const [shouldRetype, setShouldRetype] = useState(false)
  const [hasAskFailed, setHasAskFailed] = useState(false)
  // 열자마자 포커스를 가져오지 않는다. 사용자가 패널 안에서 누른 뒤부터 새 질문으로 포커스를 옮긴다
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

  function askInChat() {
    if (onAskInChat(chatQuestion(answers))) onAsked()
    else setHasAskFailed(true)
  }

  return (
    <div ref={scrollRef} hidden={isHidden} className="max-h-[min(55dvh,30rem)] overflow-y-auto px-4 py-4">
      <div role="log" aria-label="도우미 대화" className="flex flex-col gap-4">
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
            onAskInChat={askInChat}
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
