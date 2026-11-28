// 정책 추천 에이전트 테스트: 열고 닫기·포커스, 서버 시작 상태, 칩·직접 입력으로 답하기(진행 문구·카드 교체), 실패 뒤 다시 보내기, 끊김 확인, 새로 시작, 다시 열면 이어 보기
import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createSession } from '../../../api/endpoints/sessions'
import type { AgentMessage, AgentState } from '../../../api/types'
import { renderApp, server, setupMockApi } from '../../../test/renderApp'

setupMockApi()

const AGENT_URL = 'http://localhost/api/sessions/:sessionId/agent'
const AGENT_MESSAGES_URL = 'http://localhost/api/sessions/:sessionId/agent/messages'
// mock은 progress 하나마다 150ms를 기다리므로 답 전체를 기다릴 때는 기본값(1초)보다 길게 잡는다
const REPLY_DONE = { timeout: 3000 }
const encoder = new TextEncoder()

function sseResponse(frames: string[]) {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const frame of frames) controller.enqueue(encoder.encode(frame))
      controller.close()
    },
  })
  return new HttpResponse(stream, { headers: { 'Content-Type': 'text/event-stream' } })
}

const frame = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`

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
  await rendered.user.click(screen.getByRole('button', { name: '정책 추천 에이전트 열기' }))
  const agent = screen.getByRole('region', { name: '정책 추천 에이전트' })
  const live = within(agent).getByRole('complementary', { name: '추천 정책' })
  // 서버의 시작 상태를 받을 때까지 기다린다
  await within(agent).findByRole('group', { name: '어떤 도움이 필요하세요?' })
  return { ...rendered, input, agent, live, sessionId: session.id }
}

describe('정책 추천 에이전트', () => {
  it('로고 버튼 이름은 정책 추천 에이전트이고, 열면 창으로 포커스가 가며 모달이 아니라 채팅도 함께 쓴다', async () => {
    const { user, input, agent, live } = await openAgent()
    expect(agent).toHaveFocus()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '정책 추천 에이전트 열기' })).not.toBeInTheDocument()

    // 시작 상태는 서버가 준다: 인사 + 분야 질문 + 선택지 + 프론트가 붙인 직접 입력 + 프로필 카드
    const log = within(agent).getByRole('log', { name: '에이전트 대화' })
    expect(within(log).getByText(/서울특별시 강남구 · 만 24세 · 미취업자/)).toBeInTheDocument()
    const group = within(agent).getByRole('group', { name: '어떤 도움이 필요하세요?' })
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual([
      '일자리',
      '주거',
      '교육',
      '복지·문화',
      '참여·권리',
      '✏️ 직접 입력',
    ])
    expect(within(live).getByText(/프로필에 맞춘 추천 · \d건/)).toBeInTheDocument()
    // 처음 열 때는 반짝이지 않는다
    expect(within(live).getByRole('article', { name: '강남구 청년 인턴 직무캠프' })).not.toHaveClass(
      'motion-safe:animate-card-flash',
    )

    await user.type(input, '안녕')
    expect(input).toHaveValue('안녕')
  })

  it('칩을 누르면 글자 그대로 보내고, 진행 문구를 보인 뒤 카드를 통째로 바꾸고 다음 질문을 보인다', async () => {
    const { user, agent, live } = await openAgent()
    await user.click(within(agent).getByRole('button', { name: '주거' }))

    // 보낸 말은 응답에 오지 않으므로 바로 그린다. 기다리는 동안 칩은 사라지고 진행 문구가 보인다
    const log = within(agent).getByRole('log', { name: '에이전트 대화' })
    expect(within(log).getByText('주거')).toBeInTheDocument()
    expect(within(agent).queryByRole('group')).not.toBeInTheDocument()
    expect(within(agent).getByRole('button', { name: '새로 시작' })).toBeDisabled()
    expect(await within(agent).findByText('주거 정책 찾는 중…')).toBeInTheDocument()
    // 오른쪽 목록도 찾는 중임을 보인다
    expect(within(live).getByText('맞는 정책을 찾는 중…')).toBeInTheDocument()

    // 답 문장은 한 글자씩 나오고, 그동안 질문 칩은 아직 없다
    await waitFor(() => expect(within(log).getByText(/주거 쪽으로/, { ignore: '.sr-only' })).toBeInTheDocument(), REPLY_DONE)
    expect(within(agent).queryByRole('group')).not.toBeInTheDocument()

    expect(
      await within(agent).findByRole('group', { name: '주거 중에서 어떤 게 궁금하세요?' }, REPLY_DONE),
    ).toBeInTheDocument()
    expect(within(log).getByText(/주거 쪽으로 \d개를 골라 봤어요/)).toBeInTheDocument()
    expect(within(live).getByText(/대화로 좁힌 추천 · \d건/)).toBeInTheDocument()
    expect(within(live).queryByRole('article', { name: '강남구 청년 인턴 직무캠프' })).not.toBeInTheDocument()
    const card = within(live).getByRole('article', { name: '청년 전세자금 대출 이자 지원' })
    expect(within(card).getByText(/주거 분야이고 지금 프로필로 신청할 수 있어요/)).toBeInTheDocument()
    // 바뀐 카드는 배경이 잠깐 반짝인다
    expect(card).toHaveClass('motion-safe:animate-card-flash')
    // 이전 질문은 말풍선으로 남고 칩은 마지막 답에만 있다
    expect(within(log).getByText('어떤 도움이 필요하세요?')).toBeInTheDocument()
    expect(within(agent).getAllByRole('group')).toHaveLength(1)

    // 상세보기는 정책 상세를 연다
    await user.click(within(card).getByRole('button', { name: '상세보기' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('직접 입력으로 보내면 질문 없는 답에도 직접 입력 칩만 남는다', async () => {
    const { user, agent } = await openAgent()
    await user.click(within(agent).getByRole('button', { name: '주거' }))
    await within(agent).findByRole('group', { name: '주거 중에서 어떤 게 궁금하세요?' }, REPLY_DONE)

    await user.click(within(agent).getByRole('button', { name: '직접 입력' }))
    const field = within(agent).getByRole('textbox', { name: '직접 입력할 답' })
    expect(field).toHaveAttribute('maxLength', '1000')
    await user.type(field, '  이사비가 필요해요  {Enter}')

    const log = within(agent).getByRole('log', { name: '에이전트 대화' })
    expect(within(log).getByText('이사비가 필요해요')).toBeInTheDocument()
    expect(await within(log).findByText(/'이사비가 필요해요' 기준으로/, {}, REPLY_DONE)).toBeInTheDocument()
    // 답이 한 글자씩 다 나온 뒤에 칩이 붙는다
    const group = await within(agent).findByRole('group', { name: '답 고르기' }, REPLY_DONE)
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['✏️ 직접 입력'])
  })

  it('직접 입력칸은 ESC로 닫고 에이전트 창은 그대로 둔다', async () => {
    const { user, agent } = await openAgent()
    await user.click(within(agent).getByRole('button', { name: '직접 입력' }))
    expect(within(agent).getByRole('textbox', { name: '직접 입력할 답' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(within(agent).queryByRole('textbox')).not.toBeInTheDocument()
    expect(within(agent).getByRole('button', { name: '직접 입력' })).toHaveFocus()
    expect(screen.getByRole('region', { name: '정책 추천 에이전트' })).toBeInTheDocument()
  })

  it('error 이벤트면 메시지와 다시 보내기를 보이고, 카드는 그대로 두며 다시 보내도 말풍선이 겹치지 않는다', async () => {
    server.use(
      http.post(
        AGENT_MESSAGES_URL,
        () =>
          sseResponse([
            frame('progress', { text: '주거 정책 찾는 중…' }),
            frame('error', { code: 'RAG_UPSTREAM_ERROR', message: '추천을 만들지 못했어요.' }),
          ]),
        { once: true },
      ),
    )
    const { user, agent, live } = await openAgent()
    await user.click(within(agent).getByRole('button', { name: '주거' }))

    const alert = await within(agent).findByRole('alert')
    expect(alert).toHaveTextContent('추천을 만들지 못했어요.')
    expect(within(live).getByText(/프로필에 맞춘 추천/)).toBeInTheDocument()
    expect(within(agent).getByRole('button', { name: '새로 시작' })).toBeEnabled()

    await user.click(within(alert).getByRole('button', { name: '다시 보내기' }))
    await within(agent).findByRole('group', { name: '주거 중에서 어떤 게 궁금하세요?' }, REPLY_DONE)
    const log = within(agent).getByRole('log', { name: '에이전트 대화' })
    expect(within(log).getAllByText('주거')).toHaveLength(1)
    expect(within(agent).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('done 없이 끊기면 다시 받아 확인하고, 저장되지 않았으면 다시 보내기를 보인다', async () => {
    const { user, agent } = await openAgent()
    await user.click(within(agent).getByRole('button', { name: '직접 입력' }))
    await user.type(within(agent).getByRole('textbox', { name: '직접 입력할 답' }), '끊김 __fail_eof{Enter}')

    const alert = await within(agent).findByRole('alert', {}, REPLY_DONE)
    expect(alert).toHaveTextContent('답변을 끝까지 받지 못했습니다.')
    expect(within(alert).getByRole('button', { name: '다시 보내기' })).toBeInTheDocument()
  })

  it('done 없이 끊겼어도 다시 받은 대화에 답이 저장돼 있으면 그 답을 보인다', async () => {
    const { user, agent, sessionId } = await openAgent()
    const startMessage: AgentMessage = {
      id: 'start',
      role: 'assistant',
      content: '안녕하세요!',
      question: '어떤 도움이 필요하세요?',
      options: ['주거'],
      createdAt: null,
    }
    const sent: AgentMessage = { id: 'u1', role: 'user', content: '주거', question: null, options: [], createdAt: null }
    const reply: AgentMessage = {
      id: 'a1',
      role: 'assistant',
      content: '저장된 답이에요.',
      question: '더 궁금한 게 있나요?',
      options: ['월세 지원'],
      createdAt: null,
    }
    server.use(
      http.post(AGENT_MESSAGES_URL, () => sseResponse([frame('progress', { text: '찾는 중…' })]), { once: true }),
      http.get(AGENT_URL, ({ params }) => {
        if (params.sessionId !== sessionId) return undefined
        return HttpResponse.json<AgentState>({ messages: [startMessage, sent, reply], cards: [] })
      }),
    )
    await user.click(within(agent).getByRole('button', { name: '주거' }))

    expect(await within(agent).findByText('저장된 답이에요.', {}, REPLY_DONE)).toBeInTheDocument()
    expect(within(agent).getByRole('group', { name: '더 궁금한 게 있나요?' })).toBeInTheDocument()
    expect(within(agent).queryByRole('alert')).not.toBeInTheDocument()
    const log = within(agent).getByRole('log', { name: '에이전트 대화' })
    expect(within(log).getAllByText('주거')).toHaveLength(1)
  })

  it('보내기 전 409면 서버 메시지와 다시 보내기를 보인다', async () => {
    server.use(
      http.post(
        AGENT_MESSAGES_URL,
        () =>
          HttpResponse.json(
            { code: 'STREAM_IN_PROGRESS', message: '추천 에이전트가 답변을 만드는 중입니다.' },
            { status: 409 },
          ),
        { once: true },
      ),
    )
    const { user, agent } = await openAgent()
    await user.click(within(agent).getByRole('button', { name: '교육' }))

    const alert = await within(agent).findByRole('alert')
    expect(alert).toHaveTextContent('추천 에이전트가 답변을 만드는 중입니다.')
    await user.click(within(alert).getByRole('button', { name: '다시 보내기' }))
    expect(
      await within(agent).findByRole('group', { name: '교육 중에서 어떤 게 궁금하세요?' }, REPLY_DONE),
    ).toBeInTheDocument()
  })

  it('새로 시작하면 대화를 지우고 시작 상태로 돌아간다', async () => {
    const { user, agent, live } = await openAgent()
    await user.click(within(agent).getByRole('button', { name: '주거' }))
    await within(agent).findByRole('group', { name: '주거 중에서 어떤 게 궁금하세요?' }, REPLY_DONE)

    await user.click(within(agent).getByRole('button', { name: '새로 시작' }))

    expect(await within(agent).findByRole('group', { name: '어떤 도움이 필요하세요?' })).toBeInTheDocument()
    const log = within(agent).getByRole('log', { name: '에이전트 대화' })
    expect(within(log).queryByText(/주거 쪽으로/)).not.toBeInTheDocument()
    await waitFor(() => expect(within(live).getByText(/프로필에 맞춘 추천/)).toBeInTheDocument())
  })

  it('닫으면 로고 버튼으로 포커스가 돌아오고, 다시 열면 대화를 이어서 보여 준다', async () => {
    const { user, agent } = await openAgent()
    await user.click(within(agent).getByRole('button', { name: '주거' }))
    await within(agent).findByRole('group', { name: '주거 중에서 어떤 게 궁금하세요?' }, REPLY_DONE)
    await user.click(within(agent).getByRole('button', { name: '정책 추천 에이전트 닫기' }))

    expect(screen.queryByRole('region', { name: '정책 추천 에이전트' })).not.toBeInTheDocument()
    const launcher = screen.getByRole('button', { name: '정책 추천 에이전트 열기' })
    expect(launcher).toHaveFocus()
    // 로고 옆에 이름이 글씨로 보인다
    expect(launcher).toHaveTextContent('정책 추천 에이전트')

    await user.click(launcher)
    const reopened = screen.getByRole('region', { name: '정책 추천 에이전트' })
    expect(within(reopened).getByRole('group', { name: '주거 중에서 어떤 게 궁금하세요?' })).toBeInTheDocument()
    expect(within(reopened).getByText(/주거 쪽으로 \d개를 골라 봤어요/)).toBeInTheDocument()
  })
})
