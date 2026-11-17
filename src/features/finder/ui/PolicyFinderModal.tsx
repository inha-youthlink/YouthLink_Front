// 정책 찾기 도우미 창: 챗봇이 먼저 분야·세부를 묻고(칩 또는 직접 입력) 세션 프로필 기준으로 정책을 찾아 준다. 채팅방 안에서만 연다
import { Fragment, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ChatSession, Profile } from '../../../api/types'
import { Dialog } from '../../../shared/ui/Dialog'
import { CloseIcon } from '../../../shared/ui/icons'
import { UserBubble } from '../../chat/ui/MessageList'
import { useRegions } from '../../region/api/queries'
import { regionName } from '../../region/model/regionName'
import { EMPLOYMENT_STATUS_LABEL } from '../../session/model/options'
import { chatQuestion, nextQuestion, type FinderAnswer } from '../model/questions'
import { BotBubble, BUBBLE_INDENT_CLASS } from './BotBubble'
import { FinderQuestionStep } from './FinderQuestionStep'
import { FinderResults } from './FinderResults'

interface PolicyFinderModalProps {
  open: boolean
  onClose: () => void
  session: ChatSession
  /** 채팅방에 질문을 보낸다. 답변을 받는 중이라 보내지 못하면 false */
  onAskInChat: (text: string) => boolean
}

export function PolicyFinderModal({ open, onClose, session, onAskInChat }: PolicyFinderModalProps) {
  const titleId = useId()
  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId} placement="sheet" className="flex flex-col">
      <div className="flex items-center justify-between border-b border-brand-100 px-6 py-4">
        <h2 id={titleId} className="text-lg font-semibold text-slate-900">
          정책 찾기 도우미
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="정책 찾기 도우미 닫기"
          className="rounded-xl p-1 text-slate-500 hover:bg-brand-50"
        >
          <CloseIcon />
        </button>
      </div>
      {/* Dialog는 닫히면 내용을 언마운트하므로 다시 열면 처음부터 묻는다 */}
      <FinderConversation session={session} onAskInChat={onAskInChat} onClose={onClose} />
    </Dialog>
  )
}

interface FinderConversationProps {
  session: ChatSession
  onAskInChat: (text: string) => boolean
  onClose: () => void
}

function FinderConversation({ session, onAskInChat, onClose }: FinderConversationProps) {
  const regions = useRegions()
  const [answers, setAnswers] = useState<FinderAnswer[]>([])
  const [shouldRetype, setShouldRetype] = useState(false)
  const [hasAskFailed, setHasAskFailed] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const question = nextQuestion(answers)

  // 답할 때마다 새 질문·결과가 보이게 맨 아래로 내린다
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [answers])

  function update(next: FinderAnswer[], retype = false) {
    setAnswers(next)
    setShouldRetype(retype)
    setHasAskFailed(false)
  }

  function askInChat() {
    if (onAskInChat(chatQuestion(answers))) onClose()
    else setHasAskFailed(true)
  }

  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
      <div role="log" aria-label="도우미 대화" className="flex flex-col gap-5">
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
