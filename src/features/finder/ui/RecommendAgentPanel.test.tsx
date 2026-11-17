// 추천 에이전트 테스트: 로고 버튼으로 열고 닫기, 채팅과 함께 쓰기, 답·채팅 질문마다 창 안 목록 갱신, 직접 입력(ESC), 0건이면 다르게 적기·채팅으로 넘기기
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createSession } from '../../../api/endpoints/sessions'
import { renderApp, setupMockApi } from '../../../test/renderApp'

setupMockApi()

async function openAgent() {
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
  const input = await screen.findByRole('textbox', { name: '질문 입력' })
  await rendered.user.click(screen.getByRole('button', { name: '추천 에이전트 열기' }))
  const agent = screen.getByRole('region', { name: '추천 에이전트' })
  const live = within(agent).getByRole('complementary', { name: '지금 맞는 정책' })
  return { ...rendered, input, agent, live }
}

describe('추천 에이전트', () => {
  it('로고 버튼으로 열면 에이전트 창으로 포커스가 가고, 모달이 아니라 채팅도 함께 쓴다', async () => {
    const { user, input, agent } = await openAgent()
    expect(agent).toHaveFocus()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '추천 에이전트 열기' })).not.toBeInTheDocument()
    expect(await within(agent).findByText(/서울특별시 강남구 · 만 24세 · 미취업자/)).toBeInTheDocument()

    await user.type(input, '안녕')
    expect(input).toHaveValue('안녕')
  })

  it('닫으면 로고 버튼으로 포커스가 돌아오고, 다시 열면 처음부터 묻는다', async () => {
    const { user, agent } = await openAgent()
    await user.click(within(agent).getByRole('button', { name: '주거' }))
    await user.click(within(agent).getByRole('button', { name: '추천 에이전트 닫기' }))

    expect(screen.queryByRole('region', { name: '추천 에이전트' })).not.toBeInTheDocument()
    const launcher = screen.getByRole('button', { name: '추천 에이전트 열기' })
    expect(launcher).toHaveFocus()

    await user.click(launcher)
    expect(screen.getByRole('group', { name: '어떤 도움이 필요하세요?' })).toBeInTheDocument()
  })

  it('창 안 목록은 처음에 프로필 추천이고, 에이전트에 답하거나 채팅으로 질문할 때마다 바뀐다', async () => {
    const { user, input, agent, live } = await openAgent()
    expect(await within(live).findByText(/프로필에 맞춘 추천/)).toBeInTheDocument()

    await user.click(within(agent).getByRole('button', { name: '주거' }))
    expect(await within(live).findByText(/에이전트 조건: 주거 ·/)).toBeInTheDocument()
    expect(await within(live).findByRole('article', { name: '청년 전세자금 대출 이자 지원' })).toBeInTheDocument()

    await user.click(within(agent).getByRole('button', { name: '월세 지원' }))
    expect(await within(live).findByText(/에이전트 조건: 주거 › 월세 지원 ·/)).toBeInTheDocument()
    await waitFor(() =>
      expect(within(live).queryByRole('article', { name: '청년 전세자금 대출 이자 지원' })).not.toBeInTheDocument(),
    )

    // 에이전트를 연 채로 채팅에서 질문하면 그 답변의 카드로 바뀐다
    await user.type(input, '월세{Enter}')
    expect(await within(live).findByText(/최근 채팅 답변에 나온 정책/, {}, { timeout: 3000 })).toBeInTheDocument()
  }, 10_000)

  it('직접 입력칸은 ESC로 닫고 에이전트 창은 그대로 둔다', async () => {
    const { user, agent } = await openAgent()
    await user.click(within(agent).getByRole('button', { name: '직접 입력' }))
    expect(within(agent).getByRole('textbox', { name: '직접 입력할 답' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(within(agent).queryByRole('textbox')).not.toBeInTheDocument()
    expect(within(agent).getByRole('button', { name: '직접 입력' })).toHaveFocus()
    expect(screen.getByRole('region', { name: '추천 에이전트' })).toBeInTheDocument()
  })

  it('직접 적은 말로 0건이면 다르게 적기를 권하고, 채팅으로 넘기면 좁은 화면에서는 창을 닫고 질문을 보낸다', async () => {
    const { user, agent } = await openAgent()
    await user.click(within(agent).getByRole('button', { name: '주거' }))
    await user.click(within(agent).getByRole('button', { name: '직접 입력' }))
    await user.type(within(agent).getByRole('textbox', { name: '직접 입력할 답' }), '집세가 부담돼요{Enter}')
    expect(
      await within(agent).findByText(/‘주거 › 집세가 부담돼요’ 조건으로는 정책을 찾지 못했어요/),
    ).toBeInTheDocument()

    // 다르게 적기는 같은 질문으로 돌아가 입력칸을 바로 연다
    await user.click(within(agent).getByRole('button', { name: '다르게 적기' }))
    expect(within(agent).getByRole('textbox', { name: '직접 입력할 답' })).toHaveFocus()
    await user.type(within(agent).getByRole('textbox', { name: '직접 입력할 답' }), '집세 부담{Enter}')

    // jsdom에는 matchMedia가 없어 좁은 화면으로 본다
    await user.click(await within(agent).findByRole('button', { name: '채팅에서 자세히 물어보기' }))
    expect(screen.queryByRole('region', { name: '추천 에이전트' })).not.toBeInTheDocument()
    const chatLog = screen.getByRole('log', { name: '대화 내용' })
    expect(within(chatLog).getByText('주거 분야에서 집세 부담')).toBeInTheDocument()
  })
})
