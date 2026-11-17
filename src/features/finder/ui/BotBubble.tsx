// 도우미 창의 챗봇 말풍선: 채팅 답변과 같은 아바타·모양에 짧은 문구를 담는다
import type { ReactNode } from 'react'
import { Avatar } from '../../chat/ui/MessageList'

/** 말풍선 아래 칩·카드를 아바타 폭(40px) + 간격(12px)만큼 들여 말풍선과 줄을 맞춘다 */
export const BUBBLE_INDENT_CLASS = 'pl-13'

export function BotBubble({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <Avatar />
      <p
        id={id}
        className="min-w-0 rounded-[1.75rem] rounded-tl-lg border border-brand-100 bg-white px-4 py-3 text-sm leading-relaxed break-keep whitespace-pre-wrap text-slate-800 shadow-sm shadow-brand-100"
      >
        {children}
      </p>
    </div>
  )
}
