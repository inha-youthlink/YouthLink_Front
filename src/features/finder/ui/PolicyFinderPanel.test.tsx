// 정책 찾기 도우미 패널 테스트: 포커스를 뺏지 않고 채팅과 함께 쓰기, 답할 때마다 오른쪽 목록 갱신, 접기, 직접 입력(ESC), 0건이면 다르게 적기·채팅으로 넘기기
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createSession } from '../../../api/endpoints/sessions'
import { renderApp, setupMockApi } from '../../../test/renderApp'

setupMockApi()

async function openChat() {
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
  const toggle = screen.getByRole('button', { name: '정책 찾기 도우미' })
  const live = screen.getByRole('complementary', { name: '지금 맞는 정책' })
  return { ...rendered, input, toggle, live }
}

async function openFinder() {
  const opened = await openChat()
  await opened.user.click(opened.toggle)
  const panel = screen.getByRole('region', { name: '정책 찾기 도우미' })
  return { ...opened, panel }
}

describe('정책 찾기 도우미 패널', () => {
  it('열어도 포커스를 옮기지 않고, 모달이 아니라 채팅 입력을 함께 쓸 수 있다', async () => {
    const { user, toggle, input, panel } = await openFinder()
    expect(toggle).toHaveFocus()
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await within(panel).findByText(/서울특별시 강남구 · 만 24세 · 미취업자/)).toBeInTheDocument()

    await user.type(input, '안녕')
    expect(input).toHaveValue('안녕')
  })

  it('오른쪽 목록은 처음에 프로필 추천이고, 도우미에서 답할 때마다 그 조건으로 바뀐다', async () => {
    const { user, toggle, live } = await openChat()
    expect(await within(live).findByText(/프로필에 맞춘 추천/)).toBeInTheDocument()

    await user.click(toggle)
    const panel = screen.getByRole('region', { name: '정책 찾기 도우미' })
    await user.click(within(panel).getByRole('button', { name: '주거' }))
    expect(await within(live).findByText(/도우미 조건: 주거 ·/)).toBeInTheDocument()
    expect(
      await within(live).findByRole('article', {
        name: '청년 전세자금 대출 이자 지원',
      }),
    ).toBeInTheDocument()

    await user.click(within(panel).getByRole('button', { name: '월세 지원' }))
    expect(await within(live).findByText(/도우미 조건: 주거 › 월세 지원 ·/)).toBeInTheDocument()
    await waitFor(() =>
      expect(
        within(live).queryByRole('article', {
          name: '청년 전세자금 대출 이자 지원',
        }),
      ).not.toBeInTheDocument(),
    )
    expect(within(live).getByRole('article', { name: '청년 월세 한시 특별지원' })).toBeInTheDocument()
  })

  it('접어도 답은 남고, 펼치면 이어서 진행한다', async () => {
    const { user, panel } = await openFinder()
    await user.click(within(panel).getByRole('button', { name: '주거' }))

    await user.click(within(panel).getByRole('button', { name: '정책 찾기 도우미 접기' }))
    expect(within(panel).queryByRole('log')).not.toBeInTheDocument()

    await user.click(within(panel).getByRole('button', { name: '정책 찾기 도우미 펼치기' }))
    expect(
      within(panel).getByRole('group', {
        name: '주거 중에서 어떤 게 궁금하세요?',
      }),
    ).toBeInTheDocument()
  })

  it('직접 입력칸은 ESC로 닫고 패널은 그대로 둔다', async () => {
    const { user, panel } = await openFinder()
    await user.click(within(panel).getByRole('button', { name: '직접 입력' }))
    expect(within(panel).getByRole('textbox', { name: '직접 입력할 답' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(within(panel).queryByRole('textbox')).not.toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: '직접 입력' })).toHaveFocus()
    expect(screen.getByRole('region', { name: '정책 찾기 도우미' })).toBeInTheDocument()
  })

  it('직접 적은 말로 0건이면 다르게 적기를 권하고, 채팅으로 넘기면 패널을 접고 오른쪽 목록은 채팅 답변 기준이 된다', async () => {
    const { user, panel, live } = await openFinder()
    await user.click(within(panel).getByRole('button', { name: '주거' }))
    await user.click(within(panel).getByRole('button', { name: '직접 입력' }))
    await user.type(within(panel).getByRole('textbox', { name: '직접 입력할 답' }), '집세가 부담돼요{Enter}')
    expect(
      await within(panel).findByText(/‘주거 › 집세가 부담돼요’ 조건으로는 정책을 찾지 못했어요/),
    ).toBeInTheDocument()

    // 다르게 적기는 같은 질문으로 돌아가 입력칸을 바로 연다
    await user.click(within(panel).getByRole('button', { name: '다르게 적기' }))
    expect(within(panel).getByRole('textbox', { name: '직접 입력할 답' })).toHaveFocus()
    await user.type(within(panel).getByRole('textbox', { name: '직접 입력할 답' }), '집세 부담{Enter}')

    await user.click(
      await within(panel).findByRole('button', {
        name: '채팅에서 자세히 물어보기',
      }),
    )
    expect(within(panel).getByRole('button', { name: '정책 찾기 도우미 펼치기' })).toBeInTheDocument()
    const chatLog = screen.getByRole('log', { name: '대화 내용' })
    expect(within(chatLog).getByText('주거 분야에서 집세 부담')).toBeInTheDocument()
    expect(await within(live).findByText(/최근 채팅 답변에 나온 정책/, {}, { timeout: 3000 })).toBeInTheDocument()
  }, 10_000)
})
