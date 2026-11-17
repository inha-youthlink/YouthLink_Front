// 정책 찾기 도우미 테스트: 빠른 실행으로 열기, 칩으로 답하고 결과 카드 보기, 직접 입력(ESC 취소), 0건이면 다르게 적기·채팅으로 넘기기
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createSession } from '../../../api/endpoints/sessions'
import { renderApp, setupMockApi } from '../../../test/renderApp'

setupMockApi()

async function openFinder() {
  const session = await createSession({
    profile: {
      region: '11680',
      maritalStatus: 'SINGLE',
      age: 24,
      annualIncome: 2400,
      education: 'COLLEGE_ENROLLED',
      major: 'ENGINEERING',
      employmentStatus: 'UNEMPLOYED',
      specialField: 'NONE',
    },
  })
  const rendered = renderApp(`/chat/${session.id}`)
  await rendered.user.click(await screen.findByRole('button', { name: '정책 찾기 도우미' }))
  const dialog = screen.getByRole('dialog', { name: '정책 찾기 도우미' })
  return { ...rendered, dialog }
}

describe('정책 찾기 도우미', () => {
  it('챗봇이 먼저 분야를 묻고, 칩으로 답하면 세부를 물은 뒤 프로필 기준 정책 카드를 보여 준다', async () => {
    const { user, dialog } = await openFinder()
    const log = within(dialog).getByRole('log', { name: '도우미 대화' })
    expect(await within(log).findByText(/서울특별시 강남구 · 만 24세 · 미취업자/)).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: '주거' }))
    expect(within(log).getByText('주거', { selector: 'p' })).toBeInTheDocument()
    const detail = within(dialog).getByRole('group', { name: '주거 중에서 어떤 게 궁금하세요?' })
    await user.click(within(detail).getByRole('button', { name: '월세 지원' }))

    expect(await within(dialog).findByText(/‘주거 › 월세 지원’ 조건으로 정책 \d+건을 찾았어요/)).toBeInTheDocument()
    const results = within(dialog).getByRole('list', { name: '찾은 정책' })
    expect(within(results).getByRole('article', { name: '청년 월세 한시 특별지원' })).toBeInTheDocument()
  })

  it('이전 질문으로 마지막 답을 취소하고 다시 고른다', async () => {
    const { user, dialog } = await openFinder()
    await user.click(within(dialog).getByRole('button', { name: '주거' }))
    await user.click(within(dialog).getByRole('button', { name: '← 이전 질문' }))
    expect(within(dialog).getByRole('group', { name: '어떤 도움이 필요하세요?' })).toBeInTheDocument()
    expect(within(dialog).queryByText('주거 중에서 어떤 게 궁금하세요?')).not.toBeInTheDocument()
  })

  it('직접 입력칸은 ESC로 닫히고 도우미 창은 그대로 남는다', async () => {
    const { user, dialog } = await openFinder()
    await user.click(within(dialog).getByRole('button', { name: '직접 입력' }))
    const input = within(dialog).getByRole('textbox', { name: '직접 입력할 답' })
    expect(input).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: '정책 찾기 도우미' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: '직접 입력' })).toHaveFocus()
  })

  it('직접 적은 말로 0건이면 다르게 적기와 채팅으로 넘기기를 권하고, 채팅으로 넘기면 창을 닫고 질문을 보낸다', async () => {
    const { user, dialog } = await openFinder()
    await user.click(within(dialog).getByRole('button', { name: '주거' }))
    await user.click(within(dialog).getByRole('button', { name: '직접 입력' }))
    await user.type(within(dialog).getByRole('textbox', { name: '직접 입력할 답' }), '집세가 부담돼요{Enter}')

    expect(await within(dialog).findByText(/‘주거 › 집세가 부담돼요’ 조건으로는 정책을 찾지 못했어요/)).toBeInTheDocument()

    // 다르게 적기는 같은 질문으로 돌아가 입력칸을 바로 연다
    await user.click(within(dialog).getByRole('button', { name: '다르게 적기' }))
    expect(within(dialog).getByRole('textbox', { name: '직접 입력할 답' })).toHaveFocus()
    await user.type(within(dialog).getByRole('textbox', { name: '직접 입력할 답' }), '집세 부담{Enter}')

    await user.click(await within(dialog).findByRole('button', { name: '채팅에서 자세히 물어보기' }))
    expect(screen.queryByRole('dialog', { name: '정책 찾기 도우미' })).not.toBeInTheDocument()
    const chatLog = screen.getByRole('log', { name: '대화 내용' })
    expect(within(chatLog).getByText('주거 분야에서 집세 부담')).toBeInTheDocument()
  })
})
