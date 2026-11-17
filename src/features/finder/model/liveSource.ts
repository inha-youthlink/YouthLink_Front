// 채팅 화면 오른쪽 정책 목록의 기준을 고른다: 마지막으로 움직인 쪽(도우미 답/채팅 질문) → 다른 쪽 → 프로필 추천
import type { Message, PolicySearchParams, PolicySummary } from '../../../api/types'
import { toSearchParams, type FinderAnswer } from './questions'

export type LastActivity = 'finder' | 'chat'

export type LiveSource =
  | { kind: 'chat'; policies: PolicySummary[] }
  | {
      kind: 'finder'
      answers: readonly FinderAnswer[]
      params: PolicySearchParams
    }
  | { kind: 'profile' }

/** 받는 중인 답변의 카드가 있으면 그것, 없으면 마지막으로 카드가 있던 답변의 카드. 카드 없는 답변(인사·되묻기)은 건너뛴다 */
export function latestChatPolicies(
  messages: readonly Message[] | undefined,
  draftPolicies: PolicySummary[] | null | undefined,
): PolicySummary[] | null {
  if (draftPolicies?.length) return draftPolicies
  const last = (messages ?? []).findLast((message) => message.role === 'assistant' && message.policies?.length)
  return last?.policies ?? null
}

interface LiveSourceInput {
  lastActivity: LastActivity
  finderAnswers: readonly FinderAnswer[]
  chatPolicies: PolicySummary[] | null
  sessionId: string
}

export function pickLiveSource({ lastActivity, finderAnswers, chatPolicies, sessionId }: LiveSourceInput): LiveSource {
  const finder: LiveSource | null =
    finderAnswers.length > 0
      ? {
          kind: 'finder',
          answers: finderAnswers,
          params: toSearchParams(finderAnswers, sessionId),
        }
      : null
  const chat: LiveSource | null = chatPolicies ? { kind: 'chat', policies: chatPolicies } : null
  const [first, second] = lastActivity === 'finder' ? [finder, chat] : [chat, finder]
  return first ?? second ?? { kind: 'profile' }
}
