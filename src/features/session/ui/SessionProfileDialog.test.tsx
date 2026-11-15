// 채팅방 프로필 보기 테스트: 헤더 버튼으로 열어 8항목을 한글 이름으로 보여 주고 닫는다
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createSession } from '../../../api/endpoints/sessions'
import { renderApp, setupMockApi } from '../../../test/renderApp'

setupMockApi()

describe('채팅방 프로필 보기', () => {
  it('헤더의 프로필 보기 버튼으로 세션 프로필 8항목을 한글로 보여 준다', async () => {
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
    const { user } = renderApp(`/chat/${session.id}`)
    // 지역 이름을 쓰려면 지역 목록을 받은 뒤여야 한다(칩이 그려지면 받은 것)
    await screen.findByText('서울특별시 강남구')

    await user.click(screen.getByRole('button', { name: '프로필 보기' }))
    const dialog = screen.getByRole('dialog', { name: '이 대화의 프로필' })

    const rows = within(dialog)
      .getAllByRole('term')
      .map((term) => `${term.textContent}:${term.nextElementSibling?.textContent}`)
    expect(rows).toEqual([
      '지역:서울특별시 강남구',
      '나이:만 24세',
      '혼인 여부:미혼',
      '연소득:2,400만원',
      '학력:대학 재학',
      '전공:공학',
      '취업 상태:미취업자',
      '특화 분야:해당 없음',
    ])

    await user.click(within(dialog).getByRole('button', { name: '프로필 닫기' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
