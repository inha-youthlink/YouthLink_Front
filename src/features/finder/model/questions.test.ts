// 정책 찾기 도우미 질문 트리 테스트: 다음 질문, 검색 조건, 조건 표시, 채팅으로 넘길 문장
import { describe, expect, it } from 'vitest'
import { answerPath, chatQuestion, freeTextAnswer, nextQuestion, toSearchParams, type FinderAnswer } from './questions'

const HOUSING: FinderAnswer = { label: '주거', category: 'HOUSING' }
const MONTHLY_RENT: FinderAnswer = { label: '월세 지원', keyword: '월세' }
const UNSURE: FinderAnswer = { label: '잘 모르겠어요' }

describe('nextQuestion', () => {
  it('처음에는 분야 5개를 묻는다', () => {
    const question = nextQuestion([])
    expect(question?.choices.map((choice) => choice.label)).toEqual(['일자리', '주거', '교육', '복지·문화', '참여·권리'])
  })

  it('분야를 고르면 그 분야의 세부 질문을 묻고, 마지막 선택지는 잘 모르겠어요다', () => {
    const question = nextQuestion([HOUSING])
    expect(question?.text).toBe('주거 중에서 어떤 게 궁금하세요?')
    expect(question?.choices.at(-1)).toEqual({ label: '잘 모르겠어요' })
    expect(question?.choices[0]).toEqual({ label: '월세 지원', keyword: '월세' })
  })

  it('세부까지 답하면 더 묻지 않는다', () => {
    expect(nextQuestion([HOUSING, MONTHLY_RENT])).toBeNull()
  })

  it('첫 질문에 직접 적으면 분야를 모르므로 더 묻지 않는다', () => {
    expect(nextQuestion([freeTextAnswer('이사비')])).toBeNull()
  })
})

describe('toSearchParams', () => {
  it('세션 ID와 고른 분야·검색어로 조건을 만든다', () => {
    expect(toSearchParams([HOUSING, MONTHLY_RENT], 's1')).toEqual({ sessionId: 's1', category: 'HOUSING', keyword: '월세' })
  })

  it('잘 모르겠어요면 검색어 없이 분야만 쓴다', () => {
    expect(toSearchParams([HOUSING, UNSURE], 's1')).toEqual({ sessionId: 's1', category: 'HOUSING', keyword: undefined })
  })

  it('직접 적은 말은 앞뒤 공백을 빼고 검색어로 쓴다', () => {
    expect(toSearchParams([freeTextAnswer('  이사비 지원 ')], 's1')).toEqual({
      sessionId: 's1',
      category: undefined,
      keyword: '이사비 지원',
    })
  })
})

describe('answerPath', () => {
  it('조건이 된 답만 이어 붙인다', () => {
    expect(answerPath([HOUSING, MONTHLY_RENT])).toBe('주거 › 월세 지원')
    expect(answerPath([HOUSING, UNSURE])).toBe('주거')
  })
})

describe('chatQuestion', () => {
  it('칩으로 고른 답은 정책을 묻는 문장으로 만든다', () => {
    expect(chatQuestion([HOUSING, MONTHLY_RENT])).toBe('주거 월세 지원 정책 알려줘')
    expect(chatQuestion([HOUSING, UNSURE])).toBe('주거 정책 알려줘')
  })

  it('직접 적은 말은 그대로 보내고, 고른 분야가 있으면 앞에 붙인다', () => {
    expect(chatQuestion([freeTextAnswer('집세가 부담돼요')])).toBe('집세가 부담돼요')
    expect(chatQuestion([HOUSING, freeTextAnswer('집세가 부담돼요')])).toBe('주거 분야에서 집세가 부담돼요')
  })
})
