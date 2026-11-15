// 채팅방 삭제 통합 테스트: 확인 후 삭제, 보던 대화면 처음 화면으로 이동, 404도 목록에서 제거, 실패 안내, 취소
import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createSession } from '../../../api/endpoints/sessions'
import type { CreateSessionRequest } from '../../../api/types'
import { renderApp, server, setupMockApi } from '../../../test/renderApp'

setupMockApi()

const SESSION_URL = 'http://localhost/api/sessions/:sessionId'

const request: CreateSessionRequest = {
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
}

/** 목록에 대화 두 개를 두고 path를 연다. 둘 다 제목이 '새 대화'라 삭제 버튼은 순서로 고른다(목록은 최신순) */
async function renderWithTwoSessions(path?: (ids: { older: string; newer: string }) => string) {
  const older = await createSession(request)
  const newer = await createSession(request)
  const rendered = renderApp(path?.({ older: older.id, newer: newer.id }))
  await screen.findAllByRole('link', { name: newer.title })
  const deleteButtons = () => screen.getAllByRole('button', { name: `'${newer.title}' 대화 삭제` })
  return { ...rendered, older, newer, deleteButtons }
}

async function confirmDelete(user: ReturnType<typeof renderApp>['user']) {
  const dialog = screen.getByRole('alertdialog', { name: '이 대화를 삭제할까요?' })
  await user.click(within(dialog).getByRole('button', { name: '삭제' }))
}

describe('채팅방 삭제', () => {
  it('보던 대화를 지우면 목록에서 빼고 처음 화면으로 옮긴다(404 안내 없이)', async () => {
    const { user, router, newer, deleteButtons } = await renderWithTwoSessions(({ newer: id }) => `/chat/${id}`)
    expect(screen.getAllByRole('link', { name: newer.title })).toHaveLength(2)

    await user.click(deleteButtons()[0])
    await confirmDelete(user)

    expect(await screen.findByText('대화를 삭제했어요.')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(screen.getAllByRole('link', { name: newer.title })).toHaveLength(1)
    expect(screen.queryByText(/찾을 수 없어/)).not.toBeInTheDocument()
  })

  it('다른 대화를 지우면 보던 화면에 그대로 있는다', async () => {
    const { user, router, older, deleteButtons } = await renderWithTwoSessions(({ newer: id }) => `/chat/${id}`)
    const path = router.state.location.pathname

    // 목록 두 번째 항목이 먼저 만든 대화다
    await user.click(deleteButtons()[1])
    await confirmDelete(user)

    expect(await screen.findByText('대화를 삭제했어요.')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe(path)
    expect(screen.getAllByRole('link', { name: older.title })).toHaveLength(1)
  })

  it('서버가 404(이미 지움)를 줘도 목록에서 뺀다', async () => {
    server.use(
      http.delete(SESSION_URL, () =>
        HttpResponse.json({ code: 'SESSION_NOT_FOUND', message: '세션을 찾을 수 없습니다.' }, { status: 404 }),
      ),
    )
    const { user, newer, deleteButtons } = await renderWithTwoSessions()

    await user.click(deleteButtons()[0])
    await confirmDelete(user)

    expect(await screen.findByText('대화를 삭제했어요.')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: newer.title })).toHaveLength(1)
  })

  it('지우지 못하면 서버 message를 보여 주고 목록은 그대로 둔다', async () => {
    server.use(
      http.delete(SESSION_URL, () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: '잠시 후 다시 시도해 주세요.' }, { status: 500 }),
      ),
    )
    const { user, newer, deleteButtons } = await renderWithTwoSessions()

    await user.click(deleteButtons()[0])
    await confirmDelete(user)

    expect(await screen.findByText('잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: newer.title })).toHaveLength(2)
  })

  it('취소하면 아무것도 지우지 않는다', async () => {
    let calls = 0
    server.use(
      http.delete(SESSION_URL, () => {
        calls += 1
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const { user, newer, deleteButtons } = await renderWithTwoSessions()

    await user.click(deleteButtons()[0])
    await user.click(screen.getByRole('button', { name: '취소' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: newer.title })).toHaveLength(2)
    expect(calls).toBe(0)
  })
})
