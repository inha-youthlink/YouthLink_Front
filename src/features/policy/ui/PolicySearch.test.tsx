// 정책 검색·상세 통합 테스트: 사이드바에서 열기, 채팅방은 세션 프로필로 검색, 결과·빈 결과·오류·재검색, 상세 모달과 원문 링크
import { screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createSession } from '../../../api/endpoints/sessions'
import type { ChatSession } from '../../../api/types'
import { renderApp, server, setupMockApi } from '../../../test/renderApp'

setupMockApi()

const POLICIES_URL = 'http://localhost/api/policies'
const POLICY_URL = 'http://localhost/api/policies/:policyId'
// mock은 토큰을 30ms 간격으로 보내므로 답변 전체를 기다릴 때는 기본값(1초)보다 길게 잡는다
const STREAM_DONE = { timeout: 5000 }

function createHousingSession(): Promise<ChatSession> {
  return createSession({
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
}

/** 정책 검색 요청의 쿼리스트링을 모은다. 테스트가 실패해도 리스너가 다음 테스트로 새지 않게 finally로 뗀다 */
async function withPolicyRequests(run: (queries: URLSearchParams[]) => Promise<void>) {
  const queries: URLSearchParams[] = []
  const listener = ({ request }: { request: Request }) => {
    const url = new URL(request.url)
    if (url.pathname === '/api/policies') queries.push(url.searchParams)
  }
  server.events.on('request:start', listener)
  try {
    await run(queries)
  } finally {
    server.events.removeListener('request:start', listener)
  }
}

async function openSearch(user: UserEvent) {
  await user.click(await screen.findByRole('button', { name: '정책 검색' }))
  return screen.getByRole('dialog', { name: '정책 검색' })
}

async function expectStatus(container: HTMLElement, text: string) {
  await waitFor(() => expect(within(container).getByRole('status')).toHaveTextContent(text))
}

describe('정책 검색', () => {
  it('처음 화면에서 열면 전체 조건이고, 키워드로 검색하면 결과 카드를 보여 준다', async () => {
    const { user } = renderApp()
    const dialog = await openSearch(user)
    const form = within(dialog)

    expect(form.getByRole('radio', { name: '전체' })).toBeChecked()
    expect(form.getByLabelText('지역 (시도)')).toHaveValue('')
    expect(form.getByLabelText('지역 (시군구)')).toBeDisabled()
    expect(form.getByRole('status')).toBeEmptyDOMElement()

    await user.type(form.getByRole('searchbox', { name: '검색어' }), '월세')
    await user.click(form.getByRole('button', { name: '검색하기' }))

    await expectStatus(dialog, '검색 결과 2건')
    const results = form.getByRole('region', { name: '검색 결과' })
    expect(within(results).getByRole('article', { name: '청년 월세 한시 특별지원' })).toBeInTheDocument()
    expect(within(results).getByRole('article', { name: '서울시 청년 월세 지원' })).toBeInTheDocument()
  })

  it('채팅 화면에서 열면 지역 선택 대신 프로필 조건 안내를 보여 주고, sessionId로 조회한다', async () => {
    const session = await createHousingSession()
    const { user } = renderApp(`/chat/${session.id}`)
    await screen.findByRole('textbox', { name: '질문 입력' })

    await withPolicyRequests(async (queries) => {
      const dialog = await openSearch(user)
      const form = within(dialog)
      expect(form.getByRole('radio', { name: '전체' })).toBeChecked()
      expect(form.getByText(/이 대화의 프로필 조건/)).toBeInTheDocument()
      // region과 sessionId는 함께 보낼 수 없어(계약 §4.4) 지역 선택을 두지 않는다
      expect(form.queryByLabelText('지역 (시도)')).not.toBeInTheDocument()

      await user.type(form.getByRole('searchbox', { name: '검색어' }), '청년')
      await user.click(form.getByRole('radio', { name: '복지·문화' }))
      await user.click(form.getByRole('button', { name: '검색하기' }))
      await expectStatus(dialog, '검색 결과 1건')

      expect(Object.fromEntries(queries[0])).toEqual({ keyword: '청년', category: 'WELFARE', sessionId: session.id })
      // mock은 세션 지역(서울 강남구)으로 걸러 경기도 정책은 빠지고 전국 정책만 남는다
      const results = form.getByRole('region', { name: '검색 결과' })
      expect(within(results).getByRole('article', { name: '청년도약계좌' })).toBeInTheDocument()
    })
  })

  it('시도만 고르면 "○○ 전체"로 찾고, 시도를 "전체"로 되돌리면 지역 조건을 뺀다', async () => {
    const { user } = renderApp()
    const dialog = await openSearch(user)
    const form = within(dialog)
    await form.findByRole('option', { name: '경기도' })

    await withPolicyRequests(async (queries) => {
      await user.selectOptions(form.getByLabelText('지역 (시도)'), '41000')
      expect(form.getByLabelText('지역 (시군구)')).toHaveValue('41000')
      await user.click(form.getByRole('button', { name: '검색하기' }))
      await expectStatus(dialog, '검색 결과')

      await user.selectOptions(form.getByLabelText('지역 (시도)'), '')
      await user.click(form.getByRole('button', { name: '검색하기' }))
      await waitFor(() => expect(queries).toHaveLength(2))

      expect(Object.fromEntries(queries[0])).toEqual({ region: '41000' })
      expect(Object.fromEntries(queries[1])).toEqual({})
    })
  })

  it('같은 조건으로 다시 검색하면 다시 조회한다', async () => {
    const { user } = renderApp()
    const dialog = await openSearch(user)

    await withPolicyRequests(async (queries) => {
      await user.click(within(dialog).getByRole('button', { name: '검색하기' }))
      await expectStatus(dialog, '검색 결과')
      await user.click(within(dialog).getByRole('button', { name: '검색하기' }))

      await waitFor(() => expect(queries).toHaveLength(2))
    })
  })

  it('결과가 없으면 안내 문구를 보여 준다', async () => {
    const { user } = renderApp()
    const dialog = await openSearch(user)
    const form = within(dialog)

    await user.type(form.getByRole('searchbox', { name: '검색어' }), '없는정책키워드')
    await user.click(form.getByRole('button', { name: '검색하기' }))

    await expectStatus(dialog, '조건에 맞는 정책이 없어요.')
    expect(form.queryByRole('article')).not.toBeInTheDocument()
  })

  it('조회에 실패하면 서버 메시지와 다시 시도 버튼을 보여 준다', async () => {
    server.use(
      http.get(POLICIES_URL, () =>
        HttpResponse.json({ code: 'VALIDATION_ERROR', message: '검색 조건이 올바르지 않습니다.' }, { status: 400 }),
      ),
    )
    const { user } = renderApp()
    const form = within(await openSearch(user))

    await user.click(form.getByRole('button', { name: '검색하기' }))

    const alert = await form.findByRole('alert')
    expect(alert).toHaveTextContent('검색 조건이 올바르지 않습니다.')
    expect(within(alert).getByRole('button', { name: '다시 시도' })).toBeInTheDocument()
  })

  it('닫았다가 다시 열면 검색어와 결과를 비운다', async () => {
    const { user } = renderApp()
    let dialog = await openSearch(user)
    await user.type(within(dialog).getByRole('searchbox', { name: '검색어' }), '월세')
    await user.click(within(dialog).getByRole('button', { name: '검색하기' }))
    await expectStatus(dialog, '검색 결과 2건')

    await user.click(within(dialog).getByRole('button', { name: '정책 검색 닫기' }))
    dialog = await openSearch(user)

    expect(within(dialog).getByRole('searchbox', { name: '검색어' })).toHaveValue('')
    expect(within(dialog).queryByRole('article')).not.toBeInTheDocument()
  })

  it('결과의 상세보기는 검색 위에 상세를 열고, 닫으면 검색 결과와 상세보기 버튼으로 돌아간다', async () => {
    const { user } = renderApp()
    const form = within(await openSearch(user))
    await user.type(form.getByRole('searchbox', { name: '검색어' }), '도약')
    await user.click(form.getByRole('button', { name: '검색하기' }))
    const card = await form.findByRole('article', { name: '청년도약계좌' })

    await user.click(within(card).getByRole('button', { name: '상세보기' }))

    const detail = await screen.findByRole('dialog', { name: '청년도약계좌' })
    expect(within(detail).getByText('지원 대상')).toBeInTheDocument()
    expect(within(detail).getByText(/연소득 7,500만 원 이하/)).toBeInTheDocument()
    // 제출 서류는 목록이 아니라 문자열 하나(계약 §3.3)
    expect(within(detail).getByText(/신분증, 주민등록등본/)).toBeInTheDocument()
    expect(within(detail).getByText(/금융위원회/)).toBeInTheDocument()
    // 절반 이상이 기관 홈페이지 첫 화면이라 "신청하기"가 아닌 중립 문구(계약 §3.2)
    const source = within(detail).getByRole('link', { name: /관련 사이트/ })
    expect(source).toHaveAttribute('href', 'https://www.youthcenter.go.kr/')
    expect(source).toHaveAttribute('target', '_blank')
    expect(source).toHaveAttribute('rel', 'noopener noreferrer')

    // ESC는 맨 위 다이얼로그(상세)만 닫는다
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: '청년도약계좌' })).not.toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: '정책 검색' })).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: '상세보기' })).toHaveFocus()
  })

  it('카드의 D-day는 신청 상태로 정하고, 담당 기관을 보여 준다', async () => {
    const { user } = renderApp()
    const dialog = await openSearch(user)
    const form = within(dialog)
    await user.click(form.getByRole('button', { name: '검색하기' }))
    const card = async (name: string) => form.findByRole('article', { name })

    // 예정은 시작일까지(mock: 3일 뒤 시작)
    expect(within(await card('청년 마음건강 지원')).getByText('시작 D-3')).toBeInTheDocument()
    expect(within(await card('청년 마음건강 지원')).getByText(/경기도/, { selector: 'p' })).toBeInTheDocument()
    // 정보 없음은 D-day 없이 기간 문구만
    const unknown = await card('청년정책 서포터즈')
    expect(within(unknown).getByText(/기간 정보 없음/)).toBeInTheDocument()
    expect(within(unknown).queryByText(/^D-|상시|마감/)).not.toBeInTheDocument()
    // 조기 마감은 기간이 남아 있어도 마감, 대분류가 없으면 분류 태그는 지역만
    const closed = await card('마포구 청년 공간 대관')
    expect(within(closed).getByText('마감')).toBeInTheDocument()
    expect(within(within(closed).getByRole('list', { name: '분류' })).getAllByRole('listitem')).toHaveLength(1)
  })

  it('다른 화면으로 이동하면 열려 있던 검색과 상세를 닫는다', async () => {
    const { user, router } = renderApp()
    const form = within(await openSearch(user))
    await user.click(form.getByRole('button', { name: '검색하기' }))
    const [card] = await form.findAllByRole('article')
    await user.click(within(card).getByRole('button', { name: '상세보기' }))
    expect(screen.getAllByRole('dialog')).toHaveLength(2)

    await router.navigate('/')

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

describe('정책 상세', () => {
  async function openDetailFromSearch(user: UserEvent) {
    const form = within(await openSearch(user))
    await user.click(form.getByRole('button', { name: '검색하기' }))
    const card = await form.findByRole('article', { name: '청년도약계좌' })
    await user.click(within(card).getByRole('button', { name: '상세보기' }))
  }

  it('없는·내려간 정책이면 "정책을 찾을 수 없음" 화면을 보여 주고 다시 시도는 두지 않는다', async () => {
    // 비활성 정책도 채팅 기록 카드에는 남아 있어 누르면 404가 온다(계약 §4.4)
    server.use(
      http.get(POLICY_URL, () =>
        HttpResponse.json({ code: 'POLICY_NOT_FOUND', message: '정책을 찾을 수 없습니다.' }, { status: 404 }),
      ),
    )
    const { user } = renderApp()
    await openDetailFromSearch(user)

    const detail = screen.getByRole('dialog', { name: '정책을 찾을 수 없음' })
    expect(await within(detail).findByRole('alert')).toHaveTextContent('정책을 찾을 수 없어요.')
    expect(within(detail).getByText(/더 이상 제공되지 않는 정책/)).toBeInTheDocument()
    expect(within(detail).queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument()
    expect(within(detail).queryByRole('button', { name: '스크랩' })).not.toBeInTheDocument()
  })

  it('서버 오류는 메시지와 다시 시도 버튼을 보여 준다', async () => {
    server.use(
      http.get(POLICY_URL, () =>
        HttpResponse.json({ code: 'INVALID_CLIENT_ID', message: '사용자 식별값이 올바르지 않습니다.' }, { status: 400 }),
      ),
    )
    const { user } = renderApp()
    await openDetailFromSearch(user)

    const detail = screen.getByRole('dialog', { name: '정책 상세' })
    expect(await within(detail).findByRole('alert')).toHaveTextContent('사용자 식별값이 올바르지 않습니다.')
    expect(within(detail).getByRole('button', { name: '다시 시도' })).toBeInTheDocument()
  })

  it('원문 주소가 http(s)가 아니면 링크를 만들지 않고, 서버 텍스트의 HTML은 글자로 보여 준다', async () => {
    server.use(
      http.get(POLICY_URL, ({ params }) =>
        HttpResponse.json({
          id: String(params.policyId),
          title: '위험한 링크 정책',
          category: 'WELFARE',
          regionLabel: '전국',
          applyStart: null,
          applyEnd: null,
          status: 'ALWAYS_OPEN',
          organization: null,
          summary: '<b>굵게</b> 요약',
          eligibility: '- 나이: 제한 없음',
          benefits: '없음',
          howToApply: '없음',
          requiredDocuments: '공고에 나와 있지 않아요. 정책을 운영하는 기관에 문의해 주세요.',
          sourceUrl: 'javascript:alert(1)',
        }),
      ),
    )
    const { user } = renderApp()
    await openDetailFromSearch(user)

    const detail = await screen.findByRole('dialog', { name: '위험한 링크 정책' })
    expect(within(detail).queryByRole('link')).not.toBeInTheDocument()
    expect(within(detail).getByText('<b>굵게</b> 요약')).toBeInTheDocument()
    expect(within(detail).getByText('상시 모집', { exact: false })).toBeInTheDocument()
  })

  it('추천 정책 패널의 카드에서도 상세를 연다', async () => {
    const session = await createHousingSession()
    const { user } = renderApp(`/chat/${session.id}`)
    await user.click(await screen.findByRole('button', { name: '추천 정책' }))

    const panel = await screen.findByRole('region', { name: '추천 정책' })
    const [card] = await within(panel).findAllByRole('article')
    await user.click(within(card).getByRole('button', { name: '상세보기' }))

    expect(await screen.findByRole('dialog', { name: card.getAttribute('aria-label') ?? '' })).toBeInTheDocument()
  })

  it('채팅 답변의 정책 카드에서도 상세를 연다', async () => {
    const session = await createHousingSession()
    const { user } = renderApp(`/chat/${session.id}`)
    await user.type(await screen.findByRole('textbox', { name: '질문 입력' }), '월세 지원{Enter}')

    const cards = await screen.findByRole('list', { name: '참조 정책' }, STREAM_DONE)
    const [first] = within(cards).getAllByRole('article')
    await user.click(within(first).getByRole('button', { name: '상세보기' }))

    expect(await screen.findByRole('dialog', { name: first.getAttribute('aria-label') ?? '' })).toBeInTheDocument()
    // 전체 실행 부하에서는 남은 스트림이 5초를 넘기도 해 테스트 제한(10초) 안에서 더 기다린다
    await waitFor(() => expect(screen.getByRole('button', { name: '보내기' })).toBeInTheDocument(), { timeout: 8000 })
    // 답변 스트림을 두 번 기다리므로 기본 5초로는 전체 실행 부하에서 모자란다(ChatPage.test의 제목 갱신 테스트와 같음)
  }, 10_000)
})
