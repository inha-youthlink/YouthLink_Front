// 에이전트 마지막 답의 질문 말풍선, 선택지 칩, 늘 붙는 직접 입력 칩과 그 자리에서 여는 입력칸
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { BotBubble, BUBBLE_INDENT_CLASS } from './BotBubble'

/** 보내는 말의 최대 글자 수(계약 §4.8, 앞뒤 공백을 지운 뒤 1~1,000자) */
export const CONTENT_MAX_LENGTH = 1000

const CHIP_CLASS =
  'rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1.5 text-sm text-brand-800 hover:border-brand-400 hover:bg-brand-100 aria-expanded:border-brand-600 aria-expanded:bg-white disabled:cursor-not-allowed disabled:opacity-50'

interface AgentOptionsProps {
  /** 질문 없는 마무리 답이면 null. 그래도 직접 입력 칩은 보인다 */
  question: string | null
  options: string[]
  /** 칩 글자나 직접 적은 말을 그대로 보낸다 */
  onAnswer: (content: string) => void
  /** 사용자가 패널 안에서 누른 뒤에만 true. 패널을 막 열었을 때 채팅에서 포커스를 뺏지 않는다 */
  autoFocus: boolean
  disabled?: boolean
}

export function AgentOptions({ question, options, onAnswer, autoFocus, disabled = false }: AgentOptionsProps) {
  const [isTyping, setIsTyping] = useState(false)
  const [text, setText] = useState('')
  const questionId = useId()
  const inputId = useId()
  const groupRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const typeButtonRef = useRef<HTMLButtonElement>(null)

  // 새 질문이 나오면 첫 선택지로 포커스를 옮겨 키보드로 바로 고르게 한다
  useEffect(() => {
    if (autoFocus) groupRef.current?.querySelector('button')?.focus()
  }, [autoFocus])

  useEffect(() => {
    if (isTyping) inputRef.current?.focus()
  }, [isTyping])

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const content = text.trim()
    if (content && !disabled) onAnswer(content)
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
      {question && <BotBubble id={questionId}>{question}</BotBubble>}
      <div className={`space-y-3 ${BUBBLE_INDENT_CLASS}`}>
        <div
          ref={groupRef}
          role="group"
          {...(question ? { 'aria-labelledby': questionId } : { 'aria-label': '답 고르기' })}
          className="flex flex-wrap gap-2"
        >
          {options.map((option) => (
            <button
              key={option}
              type="button"
              disabled={disabled}
              onClick={() => onAnswer(option)}
              className={CHIP_CLASS}
            >
              {option}
            </button>
          ))}
          <button
            ref={typeButtonRef}
            type="button"
            disabled={disabled}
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
              maxLength={CONTENT_MAX_LENGTH}
              disabled={disabled}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="원하는 것을 자유롭게 적어 주세요. 예: 이사비"
              className="min-w-0 flex-1 rounded-full border border-brand-200 px-4 py-2 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200 focus:outline-none"
            />
            <button
              type="submit"
              disabled={disabled || !text.trim()}
              className="shrink-0 rounded-full bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-brand-200"
            >
              확인
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
