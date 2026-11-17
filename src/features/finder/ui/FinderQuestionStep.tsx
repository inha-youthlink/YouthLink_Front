// 도우미의 현재 질문: 챗봇 질문 말풍선, 선택지 칩, 알맞은 답이 없을 때 그 자리에서 여는 직접 입력칸
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { FREE_TEXT_MAX_LENGTH, freeTextAnswer, type FinderAnswer, type FinderQuestion } from '../model/questions'
import { BotBubble, BUBBLE_INDENT_CLASS } from './BotBubble'

const CHIP_CLASS =
  'rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1.5 text-sm text-brand-800 hover:border-brand-400 hover:bg-brand-100 aria-expanded:border-brand-600 aria-expanded:bg-white'

interface FinderQuestionStepProps {
  question: FinderQuestion
  onAnswer: (answer: FinderAnswer) => void
  /** 사용자가 패널 안에서 누른 뒤에만 true. 패널을 막 열었을 때 채팅에서 포커스를 뺏지 않는다 */
  autoFocus: boolean
  /** 결과에서 '다르게 적기'로 돌아왔으면 입력칸을 바로 연다 */
  startTyping?: boolean
  /** 첫 질문에는 되돌아갈 곳이 없어 넘기지 않는다 */
  onBack?: () => void
}

export function FinderQuestionStep({
  question,
  onAnswer,
  autoFocus,
  startTyping = false,
  onBack,
}: FinderQuestionStepProps) {
  const [isTyping, setIsTyping] = useState(startTyping)
  const [text, setText] = useState('')
  const questionId = useId()
  const inputId = useId()
  const groupRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const typeButtonRef = useRef<HTMLButtonElement>(null)

  // 새 질문이 나오면 첫 선택지로 포커스를 옮겨 키보드로 바로 고르게 한다
  useEffect(() => {
    if (autoFocus && !startTyping) groupRef.current?.querySelector('button')?.focus()
  }, [autoFocus, startTyping])

  useEffect(() => {
    if (isTyping) inputRef.current?.focus()
  }, [isTyping])

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (text.trim()) onAnswer(freeTextAnswer(text))
  }

  function closeTyping() {
    setIsTyping(false)
    setText('')
    typeButtonRef.current?.focus()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Escape') return
    // 다이얼로그는 document에서 ESC를 듣는다. 입력칸만 닫고 창 전체가 닫히지 않게 올라가지 않도록 막는다
    event.stopPropagation()
    closeTyping()
  }

  return (
    <div className="space-y-3">
      <BotBubble id={questionId}>{question.text}</BotBubble>
      <div className={`space-y-3 ${BUBBLE_INDENT_CLASS}`}>
        <div ref={groupRef} role="group" aria-labelledby={questionId} className="flex flex-wrap gap-2">
          {question.choices.map((choice) => (
            <button key={choice.label} type="button" onClick={() => onAnswer(choice)} className={CHIP_CLASS}>
              {choice.label}
            </button>
          ))}
          <button
            ref={typeButtonRef}
            type="button"
            aria-expanded={isTyping}
            onClick={() => (isTyping ? closeTyping() : setIsTyping(true))}
            className={CHIP_CLASS}
          >
            <span aria-hidden="true">✏️ </span>직접 입력
          </button>
        </div>
        {isTyping && (
          <form onSubmit={handleSubmit} className="flex gap-2">
            <label htmlFor={inputId} className="sr-only">
              직접 입력할 답
            </label>
            <input
              ref={inputRef}
              id={inputId}
              value={text}
              maxLength={FREE_TEXT_MAX_LENGTH}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="짧은 낱말로 적어 주세요. 예: 이사비"
              className="min-w-0 flex-1 rounded-full border border-brand-200 px-4 py-2 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!text.trim()}
              className="shrink-0 rounded-full bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-brand-200"
            >
              확인
            </button>
          </form>
        )}
        {onBack && (
          <button type="button" onClick={onBack} className="text-sm text-slate-500 underline hover:text-brand-700">
            ← 이전 질문
          </button>
        )}
      </div>
    </div>
  )
}
