// 정책 찾기 도우미의 질문 트리(분야 → 세부)와, 답으로 검색 조건·조건 표시·채팅 질문 문장을 만드는 순수 함수
import type { Category, PolicySearchParams } from '../../../api/types'
import { CATEGORY_LABEL } from '../../session/model/options'

/** 계약 §4.4: 검색어는 앞뒤 공백을 뺀 50자 이하 */
export const FREE_TEXT_MAX_LENGTH = 50

export interface FinderChoice {
  label: string
  category?: Category
  /** 띄어쓰기로 나눈 낱말이 모두 정책 이름·설명·키워드에 있어야 걸리므로(§4.4) 짧은 낱말 하나로 둔다 */
  keyword?: string
}

/** 사용자가 고르거나 직접 적은 답 */
export interface FinderAnswer extends FinderChoice {
  isFreeText?: boolean
}

export interface FinderQuestion {
  id: string
  text: string
  choices: FinderChoice[]
}

const UNSURE: FinderChoice = { label: '잘 모르겠어요' }

const DETAIL_CHOICES: Record<Category, FinderChoice[]> = {
  JOB: [
    { label: '취업 지원', keyword: '취업' },
    { label: '인턴·일경험', keyword: '인턴' },
    { label: '창업', keyword: '창업' },
    { label: '직업훈련', keyword: '훈련' },
  ],
  HOUSING: [
    { label: '월세 지원', keyword: '월세' },
    { label: '전세·보증금 대출', keyword: '전세' },
    { label: '청년 주택 입주', keyword: '주택' },
  ],
  EDUCATION: [
    { label: '장학금', keyword: '장학금' },
    { label: '자격증·어학', keyword: '자격증' },
    { label: '교육비 지원', keyword: '교육비' },
  ],
  WELFARE: [
    { label: '저축·자산 형성', keyword: '저축' },
    { label: '마음 건강', keyword: '심리' },
    { label: '문화·여가', keyword: '문화' },
  ],
  PARTICIPATION: [
    { label: '정책 참여 활동', keyword: '참여' },
    { label: '청년 공간', keyword: '공간' },
    { label: '대외활동', keyword: '활동' },
  ],
}

const CATEGORY_QUESTION: FinderQuestion = {
  id: 'category',
  text: '어떤 도움이 필요하세요?',
  choices: (Object.keys(CATEGORY_LABEL) as Category[]).map((category) => ({
    label: CATEGORY_LABEL[category],
    category,
  })),
}

function detailQuestion(category: Category): FinderQuestion {
  return {
    id: `detail-${category}`,
    text: `${CATEGORY_LABEL[category]} 중에서 어떤 게 궁금하세요?`,
    choices: [...DETAIL_CHOICES[category], UNSURE],
  }
}

export function freeTextAnswer(text: string): FinderAnswer {
  const value = text.trim()
  return { label: value, keyword: value, isFreeText: true }
}

/** 다음에 물을 질문. 다 물었으면 null */
export function nextQuestion(answers: readonly FinderAnswer[]): FinderQuestion | null {
  const [first, second] = answers
  if (!first) return CATEGORY_QUESTION
  // 첫 질문에 직접 적었으면 분야를 모르므로 그 말로 바로 찾는다
  if (!first.category || second) return null
  return detailQuestion(first.category)
}

export function toSearchParams(answers: readonly FinderAnswer[], sessionId: string): PolicySearchParams {
  return {
    sessionId,
    category: answers.find((answer) => answer.category)?.category,
    keyword: answers.find((answer) => answer.keyword)?.keyword,
  }
}

function conditionLabels(answers: readonly FinderAnswer[]): string[] {
  // '잘 모르겠어요'처럼 조건이 되지 않은 답은 뺀다
  return answers.filter((answer) => answer.category || answer.keyword).map((answer) => answer.label)
}

/** 결과 안내에 쓰는 조건 표시("주거 › 월세 지원") */
export function answerPath(answers: readonly FinderAnswer[]): string {
  return conditionLabels(answers).join(' › ')
}

/** 채팅방에 보낼 질문 문장. 직접 적은 말은 RAG가 해석하도록 그대로 보낸다 */
export function chatQuestion(answers: readonly FinderAnswer[]): string {
  const freeText = answers.find((answer) => answer.isFreeText)
  if (!freeText) return `${conditionLabels(answers).join(' ')} 정책 알려줘`
  const category = answers.find((answer) => answer.category)?.category
  return category ? `${CATEGORY_LABEL[category]} 분야에서 ${freeText.label}` : freeText.label
}
