// "채팅에서 물어보기" 통합 테스트: 채팅방 상세에서만 보임, 현재 정책 지정 PUT, 입력창 포커스·표시, 전송 시 표시 해제, 실패 처리
import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, it } from 'vitest'
import { createSession } from '../../../api/endpoints/sessions'
import { useUiStore } from '../../../shared/ui/uiStore'
import { renderApp, server, setupMockApi } from '../../../test/renderApp'
// renderApp이 VITE_API_BASE를 먼저 설정해야 핸들러 경로가 맞으므로 그 뒤에 불러온다
import { currentPolicies } from '../../../mocks/handlers/agent'

setupMockApi()

const POLICY_ID = 'MOCK-HOUSING-2'
const POLICY_TITLE = '서울시 청년 월세 지원'
const CURRENT_POLICY_URL = 'http://localhost/api/sessions/:sessionId/current-policy'
const ASK = { name: '채팅에서 물어보기' }

beforeEach(() => {
  useUiStore.setState({ talkingPolicy: null, inputFocusRequest: 0 })
  currentPolicies.clear()
})

const newSession = () =>
  createSession({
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

async function openChatDetail() {
  const session = await newSession()
  const rendered = renderApp(`/chat/${session.id}`)
  await screen.findByRole('textbox', { name: '질문 입력' })
  act(() => useUiStore.getState().openPolicyDetail(POLICY_ID))
  const detail = await screen.findByRole('dialog', { name: POLICY_TITLE })
  return { ...rendered, session, detail }
}

describe('채팅에서 물어보기', () => {
  it('채팅방 밖에서 연 상세에는 버튼이 없다', async () => {
    renderApp('/')
    act(() => useUiStore.getState().openPolicyDetail(POLICY_ID))

    const detail = await screen.findByRole('dialog', { name: POLICY_TITLE })
    expect(within(detail).queryByRole('button', ASK)).not.toBeInTheDocument()
  })

  it('누르면 현재 정책을 지정하고 상세를 닫은 뒤 빈 입력창에 포커스와 안내를 준다', async () => {
    const { user, session, detail } = await openChatDetail()

    await user.click(await within(detail).findByRole('button', ASK))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(currentPolicies.get(session.id)).toBe(POLICY_ID)
    const input = screen.getByRole('textbox', { name: '질문 입력' })
    expect(input).toHaveFocus()
    expect(input).toHaveValue('')
    expect(input).toHaveAttribute('placeholder', `${POLICY_TITLE}에 대해 물어보세요`)
    expect(screen.getByText(`이야기 중: ${POLICY_TITLE}`)).toBeInTheDocument()
  })

  it('정책 추천 에이전트를 연 채로 누르면 에이전트 창도 닫는다', async () => {
    const session = await newSession()
    const { user } = renderApp(`/chat/${session.id}`)
    await screen.findByRole('textbox', { name: '질문 입력' })
    await user.click(screen.getByRole('button', { name: '정책 추천 에이전트 열기' }))
    expect(screen.getByRole('region', { name: '정책 추천 에이전트' })).toBeInTheDocument()

    act(() => useUiStore.getState().openPolicyDetail(POLICY_ID))
    const detail = await screen.findByRole('dialog', { name: POLICY_TITLE })
    await user.click(await within(detail).findByRole('button', ASK))

    await waitFor(() => expect(screen.queryByRole('region', { name: '정책 추천 에이전트' })).not.toBeInTheDocument())
    expect(screen.getByRole('textbox', { name: '질문 입력' })).toHaveFocus()
  })

  it('지우기 버튼은 표시만 지우고 입력은 건드리지 않는다', async () => {
    const { user, detail } = await openChatDetail()
    await user.click(await within(detail).findByRole('button', ASK))
    const input = screen.getByRole('textbox', { name: '질문 입력' })
    await user.type(input, '자격이 뭐예요')

    await user.click(await screen.findByRole('button', { name: '이야기 중 표시 지우기' }))

    expect(screen.queryByText(/이야기 중:/)).not.toBeInTheDocument()
    expect(input).toHaveValue('자격이 뭐예요')
    expect(input).toHaveAttribute('placeholder', '무엇이든 물어보세요')
  })

  it('질문을 보내면 표시가 사라진다', async () => {
    const { user, detail } = await openChatDetail()
    await user.click(await within(detail).findByRole('button', ASK))
    await screen.findByText(`이야기 중: ${POLICY_TITLE}`)

    await user.type(screen.getByRole('textbox', { name: '질문 입력' }), '신청 자격이 뭐예요{Enter}')

    await waitFor(() => expect(screen.queryByText(/이야기 중:/)).not.toBeInTheDocument())
  })

  it('다른 채팅방으로 옮기면 표시가 보이지 않고 지워진다', async () => {
    const { user, detail, router } = await openChatDetail()
    await user.click(await within(detail).findByRole('button', ASK))
    await screen.findByText(`이야기 중: ${POLICY_TITLE}`)
    const other = await newSession()

    await act(() => router.navigate(`/chat/${other.id}`))
    await screen.findByRole('textbox', { name: '질문 입력' })

    expect(screen.queryByText(/이야기 중:/)).not.toBeInTheDocument()
    await waitFor(() => expect(useUiStore.getState().talkingPolicy).toBeNull())
  })

  it('지정에 실패하면 메시지를 보여 주고 상세를 열어 둔다', async () => {
    server.use(
      http.put(CURRENT_POLICY_URL, () =>
        HttpResponse.json({ code: 'POLICY_NOT_FOUND', message: '정책을 찾을 수 없습니다.' }, { status: 404 }),
      ),
    )
    const { user, detail } = await openChatDetail()

    await user.click(await within(detail).findByRole('button', ASK))

    expect(await within(detail).findByRole('alert')).toHaveTextContent('정책을 찾을 수 없습니다.')
    expect(screen.getByRole('dialog', { name: POLICY_TITLE })).toBeInTheDocument()
    expect(screen.queryByText(/이야기 중:/)).not.toBeInTheDocument()
    expect(within(detail).getByRole('button', ASK)).toBeEnabled()
  })

  it('정책 추천 에이전트의 추천 카드에서도 누를 수 있고, 누르면 에이전트를 닫고 입력창으로 보낸다', async () => {
    const session = await newSession()
    const { user } = renderApp(`/chat/${session.id}`)
    await screen.findByRole('textbox', { name: '질문 입력' })
    await user.click(screen.getByRole('button', { name: '정책 추천 에이전트 열기' }))
    const agent = screen.getByRole('region', { name: '정책 추천 에이전트' })
    const live = within(agent).getByRole('complementary', { name: '추천 정책' })
    const card = await within(live).findByRole('article', { name: '강남구 청년 인턴 직무캠프' })

    await user.click(within(card).getByRole('button', ASK))

    await waitFor(() => expect(screen.queryByRole('region', { name: '정책 추천 에이전트' })).not.toBeInTheDocument())
    expect(currentPolicies.get(session.id)).toBeDefined()
    expect(screen.getByRole('textbox', { name: '질문 입력' })).toHaveFocus()
    expect(screen.getByText('이야기 중: 강남구 청년 인턴 직무캠프')).toBeInTheDocument()
  })
})
