// 둥근 질문 입력창: Enter 전송, Shift+Enter 줄바꿈(한글 조합 중 Enter는 무시), 1,000자 상한, 답변 중에는 중단 버튼
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useMatch } from 'react-router'
import { useUiStore } from '../../../shared/ui/uiStore'
import type { ChatStreamStatus } from '../hooks/useChatStream'

const MAX_HEIGHT_PX = 160
/** 질문 상한(계약 §5.1: 앞뒤 공백을 지운 뒤 1~1,000자). 입력 그대로를 막으면 지운 값도 넘지 않는다 */
const QUESTION_MAX_LENGTH = 1000
/** 이 글자 수부터 남은 양을 보여 준다(붙여 넣은 글이 잘린 것을 알 수 있게) */
const COUNTER_FROM_LENGTH = 900

const formatCount = (count: number) => count.toLocaleString('ko-KR')

interface ChatInputProps {
  status: ChatStreamStatus
  /** 보냈으면 true. 입력창은 그때만 비운다 */
  onSend: (content: string) => boolean
  onStop: () => void
  /** 처음 그릴 때 입력창에 포커스를 줄지(새 채팅을 막 만든 경우) */
  autoFocus?: boolean
}

export function ChatInput({ status, onSend, onStop, autoFocus = false }: ChatInputProps) {
  const [value, setValue] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const inputId = useId()
  const counterId = useId()
  const isStreaming = status === 'streaming'
  const routeSessionId = useMatch('/chat/:sessionId')?.params.sessionId
  const storedTalking = useUiStore((state) => state.talkingPolicy)
  const focusRequest = useUiStore((state) => state.inputFocusRequest)
  const clearTalkingPolicy = useUiStore((state) => state.clearTalkingPolicy)
  // 표시는 누른 채팅방에서만. 다른 방으로 옮기면 아래 효과가 지운다
  const talking = storedTalking && storedTalking.sessionId === routeSessionId ? storedTalking : null
  const showCounter = value.length >= COUNTER_FROM_LENGTH

  // 내용에 맞춰 높이를 늘리되 일정 높이부터는 스크롤한다
  useLayoutEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`
  }, [value])

  useEffect(() => {
    if (focusRequest > 0) textareaRef.current?.focus()
  }, [focusRequest])

  useEffect(() => {
    if (storedTalking && storedTalking.sessionId !== routeSessionId) clearTalkingPolicy()
  }, [storedTalking, routeSessionId, clearTalkingPolicy])

  function submit() {
    if (isStreaming) return
    if (onSend(value)) {
      setValue('')
      clearTalkingPolicy()
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    // 한글 입력은 조합이 끝날 때 Enter keydown이 한 번 더 오므로 조합 중에는 보내지 않는다.
    // Safari는 조합 확정 Enter를 isComposing=false, keyCode=229로 보내서 keyCode도 함께 본다
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return
    event.preventDefault()
    submit()
  }

  return (
    <div>
      {talking && (
        <div className="mb-2 flex items-center gap-1 pl-3 text-xs text-brand-700">
          <span className="rounded-full bg-brand-50 px-3 py-1">이야기 중: {talking.title}</span>
          <button
            type="button"
            onClick={clearTalkingPolicy}
            aria-label="이야기 중 표시 지우기"
            className="rounded-full px-1.5 py-0.5 text-slate-500 hover:bg-brand-50"
          >
            ✕
          </button>
        </div>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
        className="flex items-end gap-2 rounded-[1.75rem] border border-brand-200 bg-white py-2.5 pr-2.5 pl-5 shadow-md shadow-brand-100 focus-within:border-brand-400 focus-within:ring-4 focus-within:ring-brand-100"
      >
        <label htmlFor={inputId} className="sr-only">
          질문 입력
        </label>
        {/* 답변을 받는 동안에도 다음 질문은 적어 둘 수 있게 입력창은 열어 두고 전송만 막는다 */}
        <textarea
          id={inputId}
          ref={textareaRef}
          autoFocus={autoFocus}
          rows={1}
          value={value}
          maxLength={QUESTION_MAX_LENGTH}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={handleKeyDown}
          aria-describedby={showCounter ? counterId : undefined}
          placeholder={talking ? `${talking.title}에 대해 물어보세요` : '무엇이든 물어보세요'}
          className="min-h-6 flex-1 resize-none bg-transparent py-1.5 text-sm outline-none placeholder:text-slate-400"
        />
        {showCounter && (
          <span
            id={counterId}
            className={`shrink-0 self-center text-xs whitespace-nowrap ${
              value.length >= QUESTION_MAX_LENGTH ? 'font-semibold text-red-600' : 'text-slate-400'
            }`}
          >
            {formatCount(value.length)} / {formatCount(QUESTION_MAX_LENGTH)}자
          </span>
        )}
        {isStreaming ? (
          <button
            type="button"
            // 보내기를 더블클릭하면 두 번째 클릭이 같은 자리에 나타난 중단 버튼에 맞으므로 연속 클릭은 무시한다
            onClick={(event) => {
              if (event.detail <= 1) onStop()
            }}
            aria-label="답변 중단"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-700 text-white hover:bg-slate-800"
          >
            <span aria-hidden="true" className="size-3 rounded-sm bg-white" />
          </button>
        ) : (
          <button
            type="submit"
            aria-label="보내기"
            disabled={!value.trim()}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white hover:bg-brand-700 disabled:bg-slate-200 disabled:text-slate-400"
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden="true"
            >
              <path d="M12 19V5M5 12l7-7 7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
      </form>
    </div>
  )
}
