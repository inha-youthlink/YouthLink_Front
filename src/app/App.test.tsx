// 앱 셸 통합 테스트: 라우팅, 최근 대화 목록, 없는 세션 처리, 익명 ID 초기화, 모바일 드로어
import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { createSession } from '../api/endpoints/sessions'
import type { CreateSessionRequest } from '../api/types'
import { renderApp, setupMockApi } from '../test/renderApp'

setupMockApi()

const housingRequest: CreateSessionRequest = {
  category: 'HOUSING',
  profile: {
    region: 'SEOUL',
    maritalStatus: 'SINGLE',
    age: 24,
    annualIncome: 2400,
    education: 'COLLEGE_ENROLLED',
    major: 'ENGINEERING',
    employmentStatus: 'UNEMPLOYED',
    specialField: 'NONE',
  },
}

describe('앱 셸', () => {
  it('처음 화면에서 빈 대화 목록과 새 채팅 유도 문구를 보여 준다', async () => {
    renderApp()

    expect(await screen.findByText('아직 대화가 없어요.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '나에게 맞는 청년 정책을 찾아보세요' })).toBeInTheDocument()
  })

  it('최근 대화를 고르면 해당 대화 화면으로 이동하고 항목을 활성 표시한다', async () => {
    const session = await createSession(housingRequest)
    const { user, router } = renderApp()

    const link = await screen.findByRole('link', { name: session.title })
    await user.click(link)

    expect(router.state.location.pathname).toBe(`/chat/${session.id}`)
    expect(await screen.findByRole('heading', { level: 1, name: session.title })).toBeInTheDocument()
    expect(link).toHaveAttribute('aria-current', 'page')
  })

  it.each([
    ['서버에 없는 세션', '/chat/unknown-session'],
    ['허용하지 않는 문자가 든 ID', '/chat/bad%20id'],
  ])('%s 주소로 들어오면 처음 화면으로 보내고 한 번 안내한다', async (_case, path) => {
    const { router } = renderApp(path)

    expect(await screen.findByText('대화를 찾을 수 없어 처음 화면으로 이동했어요.')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(screen.getAllByText('대화를 찾을 수 없어 처음 화면으로 이동했어요.')).toHaveLength(1)
  })

  it('정의되지 않은 경로는 처음 화면으로 보낸다', async () => {
    const { router } = renderApp('/nowhere')

    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })

  it('익명 ID를 초기화하면 확인 후 이전 대화가 목록에서 사라지고 처음 화면으로 간다', async () => {
    const session = await createSession(housingRequest)
    const { user, router } = renderApp(`/chat/${session.id}`)
    await screen.findByRole('link', { name: session.title })

    await user.click(screen.getByRole('button', { name: '사용자 설정' }))
    await user.click(screen.getByRole('button', { name: '익명 ID 초기화' }))
    const confirm = screen.getByRole('alertdialog', { name: '익명 ID를 초기화할까요?' })
    await user.click(within(confirm).getByRole('button', { name: '초기화' }))

    expect(await screen.findByText('아직 대화가 없어요.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: session.title })).not.toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(screen.getByText('새 익명 ID로 시작합니다.')).toBeInTheDocument()
    // 떠나는 대화 화면의 쿼리를 새 ID로 다시 조회해 404 안내가 덧붙지 않아야 한다
    expect(screen.queryByText(/찾을 수 없어/)).not.toBeInTheDocument()
  })

  it('처음 화면에서 초기화해도 목록을 새 ID 기준으로 다시 받는다', async () => {
    const session = await createSession(housingRequest)
    const { user } = renderApp()
    await screen.findByRole('link', { name: session.title })

    await user.click(screen.getByRole('button', { name: '사용자 설정' }))
    await user.click(screen.getByRole('button', { name: '익명 ID 초기화' }))
    await user.click(screen.getByRole('button', { name: '초기화' }))

    expect(await screen.findByText('아직 대화가 없어요.')).toBeInTheDocument()
  })

  it('익명 ID 초기화를 취소하면 아무것도 바뀌지 않는다', async () => {
    const session = await createSession(housingRequest)
    const { user } = renderApp()
    await screen.findByRole('link', { name: session.title })

    await user.click(screen.getByRole('button', { name: '사용자 설정' }))
    await user.click(screen.getByRole('button', { name: '익명 ID 초기화' }))
    await user.click(screen.getByRole('button', { name: '취소' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: session.title })).toBeInTheDocument()
  })

  it('모바일 드로어는 메뉴 버튼으로 열고 ESC로 닫으며, 대화를 고르면 닫힌다', async () => {
    const session = await createSession(housingRequest)
    const { user } = renderApp()
    const menuButton = screen.getByRole('button', { name: '메뉴 열기' })

    await user.click(menuButton)
    expect(screen.getByRole('dialog', { name: '메뉴' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: '메뉴' })).not.toBeInTheDocument()
    expect(menuButton).toHaveFocus()

    await user.click(menuButton)
    const drawer = screen.getByRole('dialog', { name: '메뉴' })
    await user.click(await within(drawer).findByRole('link', { name: session.title }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '메뉴' })).not.toBeInTheDocument())
  })

  it('드로어에서 지금 보고 있는 화면의 링크를 눌러도 드로어가 닫힌다', async () => {
    const { user } = renderApp()
    await user.click(screen.getByRole('button', { name: '메뉴 열기' }))
    const drawer = screen.getByRole('dialog', { name: '메뉴' })

    await user.click(within(drawer).getByRole('link', { name: 'YouthLink 홈' }))

    await waitFor(() => expect(screen.queryByRole('dialog', { name: '메뉴' })).not.toBeInTheDocument())
  })

  it('드로어 안에서 Tab 포커스가 순환한다', async () => {
    const { user } = renderApp()
    await user.click(screen.getByRole('button', { name: '메뉴 열기' }))
    const drawer = screen.getByRole('dialog', { name: '메뉴' })
    const closeButton = within(drawer).getByRole('button', { name: '메뉴 닫기' })
    const lastButton = within(drawer).getByRole('button', { name: '사용자 설정' })

    expect(closeButton).toHaveFocus()
    await user.tab({ shift: true })
    expect(lastButton).toHaveFocus()
    await user.tab()
    expect(closeButton).toHaveFocus()
  })
})
