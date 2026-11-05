// 새 채팅 모달: 필수 입력 전 버튼 비활성, 입력 오류 표시, 생성 후 이동과 실패 표시
import { screen, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { renderApp, server, setupMockApi } from '../../../test/renderApp'

setupMockApi()

async function openModal(user: UserEvent) {
  await user.click(await screen.findByRole('button', { name: '새 채팅 시작' }))
  return screen.getByRole('dialog', { name: '새 채팅' })
}

async function fillAll(user: UserEvent, dialog: HTMLElement) {
  const form = within(dialog)
  await user.type(form.getByLabelText(/나이/), '24')
  await user.type(form.getByLabelText(/연소득/), '2400')
  // 지역 목록은 서버에서 받아 오므로 시도 선택지가 생길 때까지 기다린다
  await form.findByRole('option', { name: '서울특별시' })
  await user.selectOptions(form.getByLabelText('거주 지역 (시도)'), '11000')
  await user.selectOptions(form.getByLabelText('거주 지역 (시군구)'), '11680')
  await user.selectOptions(form.getByLabelText('혼인 여부'), 'SINGLE')
  await user.selectOptions(form.getByLabelText('학력'), 'COLLEGE_ENROLLED')
  await user.selectOptions(form.getByLabelText('전공'), 'ENGINEERING')
  await user.selectOptions(form.getByLabelText('취업 상태'), 'UNEMPLOYED')
  await user.selectOptions(form.getByLabelText('특화 분야'), 'NONE')
}

describe('NewChatModal', () => {
  it('필수 항목을 모두 채우기 전에는 시작 버튼이 비활성이다', async () => {
    const { user } = renderApp()
    const dialog = await openModal(user)
    const submit = within(dialog).getByRole('button', { name: '대화 시작하기' })

    expect(submit).toBeDisabled()
    expect(submit).toHaveAccessibleDescription(/모두 입력하면 시작할 수 있어요/)

    await fillAll(user, dialog)
    expect(submit).toBeEnabled()
    expect(within(dialog).queryByText(/모두 입력하면 시작할 수 있어요/)).not.toBeInTheDocument()

    await user.selectOptions(within(dialog).getByLabelText('특화 분야'), '')
    expect(submit).toBeDisabled()
  })

  it('관심 분야는 고르지 않는다(질문마다 서버가 분야를 판단)', async () => {
    const { user } = renderApp()
    const dialog = await openModal(user)

    expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument()
    expect(within(dialog).queryByText('관심 분야')).not.toBeInTheDocument()
  })

  it('시도를 고르기 전에는 시군구를 고를 수 없고, 시도를 바꾸면 시군구 선택을 비운다', async () => {
    const { user } = renderApp()
    const dialog = await openModal(user)
    const form = within(dialog)
    await form.findByRole('option', { name: '서울특별시' })
    const sido = form.getByLabelText('거주 지역 (시도)')
    const sigungu = form.getByLabelText('거주 지역 (시군구)')

    expect(sigungu).toBeDisabled()

    await user.selectOptions(sido, '11000')
    expect(sigungu).toBeEnabled()
    // 첫 항목은 "○○ 전체"
    expect(within(sigungu).getAllByRole('option').map((option) => option.textContent)).toEqual([
      '선택하세요',
      '서울특별시 전체',
      '종로구',
      '마포구',
      '강남구',
    ])

    await user.selectOptions(sigungu, '11680')
    await user.selectOptions(sido, '41000')
    expect(sigungu).toHaveValue('')
    expect(within(sigungu).getByRole('option', { name: '수원시' })).toBeInTheDocument()
  })

  it('지역 목록을 받지 못하면 안내와 다시 시도 버튼을 보여 준다', async () => {
    // 5xx는 앱 설정상 두 번 더 자동 재시도하므로(queryClient.ts), 다시 시도를 누르기 전까지는 계속 실패시킨다
    let isServerDown = true
    server.use(
      http.get('http://localhost/api/regions', () =>
        isServerDown ? HttpResponse.json({ code: 'INTERNAL_ERROR', message: '서버 오류' }, { status: 500 }) : undefined,
      ),
    )
    const { user } = renderApp()
    const dialog = await openModal(user)

    const retry = await within(dialog).findByRole('button', { name: '다시 시도' }, { timeout: 6000 })
    expect(within(dialog).getByText(/지역 목록을 불러오지 못했어요/)).toBeInTheDocument()
    expect(within(dialog).getByLabelText('거주 지역 (시도)')).toBeDisabled()
    isServerDown = false
    await user.click(retry)

    expect(await within(dialog).findByRole('option', { name: '서울특별시' })).toBeInTheDocument()
  })

  it('범위를 벗어난 나이는 칸을 벗어날 때 오류를 보여 준다', async () => {
    const { user } = renderApp()
    const dialog = await openModal(user)
    const age = within(dialog).getByLabelText(/나이/)

    await user.type(age, '40')
    expect(within(dialog).queryByText(/만 15~39세 정수/)).not.toBeInTheDocument()

    await user.tab()
    expect(within(dialog).getByText(/만 15~39세 정수/)).toBeInTheDocument()
    expect(age).toHaveAttribute('aria-invalid', 'true')
  })

  it('세션을 만들면 모달을 닫고 대화 화면으로 이동한다', async () => {
    const { user, router } = renderApp()
    const dialog = await openModal(user)
    await fillAll(user, dialog)

    await user.click(within(dialog).getByRole('button', { name: '대화 시작하기' }))

    expect(await screen.findByRole('list', { name: '대화 조건' })).toHaveTextContent(/서울특별시 강남구.*20대/)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('새 대화')
    expect(router.state.location.pathname).toMatch(/^\/chat\/mock-session-/)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // 연 버튼이 화면 전환으로 사라지므로 포커스를 질문 입력창으로 옮겨 바로 물어볼 수 있게 한다
    expect(screen.getByRole('textbox', { name: '질문 입력' })).toHaveFocus()
    // 뒤로·앞으로 이동이나 새로고침 때 다시 포커스를 잡지 않도록 표시는 한 번 쓰고 지운다
    expect(router.state.location.state).toBeNull()
  })

  it('사이드바에서 연 경우에도 만든 뒤 질문 입력창으로 포커스를 옮긴다', async () => {
    const { user } = renderApp()
    // 사이드바 버튼은 화면 전환 뒤에도 남아 있어, 다이얼로그가 닫히며 이 버튼으로 포커스를 되돌리려 한다
    const [sidebarOpener] = await screen.findAllByRole('button', { name: '새 채팅' })
    await user.click(sidebarOpener)
    const dialog = screen.getByRole('dialog', { name: '새 채팅' })
    await fillAll(user, dialog)

    await user.click(within(dialog).getByRole('button', { name: '대화 시작하기' }))

    await screen.findByRole('list', { name: '대화 조건' })
    expect(screen.getByRole('textbox', { name: '질문 입력' })).toHaveFocus()
  })

  it('생성에 실패하면 서버 메시지를 보여 주고 모달을 유지한다', async () => {
    server.use(
      http.post('http://localhost/api/sessions', () =>
        HttpResponse.json({ code: 'RATE_LIMITED', message: '요청이 너무 많습니다.' }, { status: 429 }),
      ),
    )
    const { user, router } = renderApp()
    const dialog = await openModal(user)
    await fillAll(user, dialog)

    await user.click(within(dialog).getByRole('button', { name: '대화 시작하기' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('요청이 너무 많습니다.')
    expect(router.state.location.pathname).toBe('/')
  })

  it('ESC로 닫으면 연 버튼으로 포커스가 돌아간다', async () => {
    const { user } = renderApp()
    const opener = await screen.findByRole('button', { name: '새 채팅 시작' })
    await openModal(user)

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(opener).toHaveFocus()
  })

  it('포커스가 모달 밖(body)으로 빠져도 ESC로 닫히고 Tab은 모달 안으로 돌아온다', async () => {
    // 제출 중 버튼이 비활성화되면 브라우저가 포커스를 body로 옮기는 상황을 재현한다
    const { user } = renderApp()
    const dialog = await openModal(user)

    ;(document.activeElement as HTMLElement).blur()
    await user.tab()
    expect(dialog).toContainElement(document.activeElement as HTMLElement)

    ;(document.activeElement as HTMLElement).blur()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
