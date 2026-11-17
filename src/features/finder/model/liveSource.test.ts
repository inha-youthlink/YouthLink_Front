// 오른쪽 정책 목록 기준 고르기 테스트: 채팅 최신 카드 찾기와, 마지막 활동 → 다른 쪽 → 프로필 순서
import { describe, expect, it } from 'vitest'
import type { Message, PolicySummary } from '../../../api/types'
import { latestChatPolicies, pickLiveSource } from './liveSource'
import type { FinderAnswer } from './questions'

function policy(id: string): PolicySummary {
  return {
    id,
    title: id,
    category: null,
    regionLabel: null,
    applyStart: null,
    applyEnd: null,
    status: 'UNKNOWN',
    organization: null,
    sourceUrl: null,
  }
}

function assistant(id: string, policies: PolicySummary[] | null): Message {
  return {
    id,
    clientMessageId: null,
    role: 'assistant',
    content: '',
    policies,
    createdAt: '2026-11-17T00:00:00Z',
  }
}

const HOUSING: FinderAnswer = { label: '주거', category: 'HOUSING' }

describe('latestChatPolicies', () => {
  it('받는 중인 답변에 카드가 오면 그 카드를 쓴다', () => {
    expect(latestChatPolicies([assistant('a1', [policy('old')])], [policy('new')])).toEqual([policy('new')])
  })

  it('카드 없는 답변은 건너뛰고 마지막으로 카드가 있던 답변을 쓴다', () => {
    const messages = [assistant('a1', [policy('p1')]), assistant('a2', null), assistant('a3', [])]
    expect(latestChatPolicies(messages, null)).toEqual([policy('p1')])
  })

  it('카드가 있던 답변이 없으면 null', () => {
    expect(latestChatPolicies(undefined, null)).toBeNull()
  })
})

describe('pickLiveSource', () => {
  it('마지막으로 도우미에서 답했으면 그 조건으로 찾는다', () => {
    expect(
      pickLiveSource({
        lastActivity: 'finder',
        finderAnswers: [HOUSING],
        chatPolicies: [policy('p1')],
        sessionId: 's1',
      }),
    ).toEqual({
      kind: 'finder',
      answers: [HOUSING],
      params: { sessionId: 's1', category: 'HOUSING', keyword: undefined },
    })
  })

  it('마지막으로 채팅을 보냈으면 채팅 카드를 쓴다', () => {
    expect(
      pickLiveSource({
        lastActivity: 'chat',
        finderAnswers: [HOUSING],
        chatPolicies: [policy('p1')],
        sessionId: 's1',
      }),
    ).toEqual({ kind: 'chat', policies: [policy('p1')] })
  })

  it('마지막 쪽에 보여 줄 것이 없으면 다른 쪽을 쓴다', () => {
    expect(
      pickLiveSource({
        lastActivity: 'chat',
        finderAnswers: [HOUSING],
        chatPolicies: null,
        sessionId: 's1',
      }).kind,
    ).toBe('finder')
    expect(
      pickLiveSource({
        lastActivity: 'finder',
        finderAnswers: [],
        chatPolicies: [policy('p1')],
        sessionId: 's1',
      }).kind,
    ).toBe('chat')
  })

  it('둘 다 없으면 프로필 추천', () => {
    expect(
      pickLiveSource({
        lastActivity: 'chat',
        finderAnswers: [],
        chatPolicies: null,
        sessionId: 's1',
      }),
    ).toEqual({
      kind: 'profile',
    })
  })
})
