// 신청 가이드 PDF 통합 테스트: 대상 정책 선택, 생성 후 'PDF 열기' 링크(새 탭), 실패 토스트, 안전하지 않은 주소 차단
import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { createSession } from '../../../api/endpoints/sessions'
import type { Message, PolicySummary } from '../../../api/types'
import { renderApp, server, setupMockApi } from '../../../test/renderApp'

setupMockApi()

const MESSAGES_URL = 'http://localhost/api/sessions/:sessionId/messages'
const GUIDES_URL = 'http://localhost/api/sessions/:sessionId/guides'
// 계약 4.7: 같은 출처 경로로 온다. 링크에는 절대 주소로 들어간다
const PDF_URL = '/api/guides/Xk3Qz.pdf'
const PDF_HREF = `${window.location.origin}${PDF_URL}`
const OUTSIDE_PROFILE_NOTICE = /프로필 조건\(지역·나이 등\)으로 찾은 정책이 아니에요/

const MONTHLY_RENT: PolicySummary = {
  id: 'MOCK-HOUSING-2',
  title: '서울시 청년 월세 지원',
  category: 'HOUSING',
  regionLabel: '서울특별시',
  applyStart: '2026-10-08',
  applyEnd: '2026-11-07',
  status: 'OPEN',
  organization: '서울특별시',
  sourceUrl: null,
}
const DEPOSIT_LOAN: PolicySummary = {
  id: 'MOCK-HOUSING-3',
  title: '청년 전세자금 대출 이자 지원',
  category: 'HOUSING',
  regionLabel: '서울특별시',
  applyStart: null,
  applyEnd: null,
  status: 'ALWAYS_OPEN',
  organization: '서울특별시',
  sourceUrl: null,
}

/** 이미 답변을 받은 대화를 연다. 마지막 답변이 policies를 참조한다 */
async function openChatWithAnswer(policies: PolicySummary[]) {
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
  const history: Message[] = [
    { id: 'm1', clientMessageId: 'c1', role: 'user', content: '월세 지원', policies: null, createdAt: '2026-10-18T10:00:00+09:00' },
    { id: 'm2', clientMessageId: null, role: 'assistant', content: '안내드려요', policies, createdAt: '2026-10-18T10:00:05+09:00' },
  ]
  server.use(http.get(MESSAGES_URL, () => HttpResponse.json(history)))
  const rendered = renderApp(`/chat/${session.id}`)
  await screen.findByText('안내드려요')
  await rendered.user.click(screen.getByRole('button', { name: '신청 가이드 PDF' }))
  return { ...rendered, panel: screen.getByRole('region', { name: '신청 가이드 PDF' }) }
}

describe('신청 가이드 PDF', () => {
  it('대상 정책을 골라 만들면 새 탭으로 여는 PDF 링크 버튼을 보여 준다', async () => {
    let requested: unknown = null
    server.use(
      http.post(GUIDES_URL, async ({ request }) => {
        requested = await request.json()
        return HttpResponse.json(
          // 실행 시각에 따라 만료로 바뀌지 않게 먼 미래 시각을 쓴다
          { policyId: DEPOSIT_LOAN.id, pdfUrl: PDF_URL, expiresAt: '2099-10-18T18:10:00+09:00', outsideProfile: false },
          { status: 201 },
        )
      }),
    )
    const { user, panel } = await openChatWithAnswer([MONTHLY_RENT, DEPOSIT_LOAN])
    const make = within(panel).getByRole('button', { name: '가이드 만들기' })
    expect(make).toBeDisabled()

    await user.click(within(panel).getByRole('radio', { name: DEPOSIT_LOAN.title }))
    await user.click(make)

    const link = await within(panel).findByRole('link', { name: /PDF 열기/ })
    expect(requested).toEqual({ policyId: DEPOSIT_LOAN.id })
    expect(link).toHaveAttribute('href', PDF_HREF)
    expect(within(panel).queryByText(OUTSIDE_PROFILE_NOTICE)).not.toBeInTheDocument()
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(within(panel).getByText(/18:10까지 열 수 있어요/)).toBeInTheDocument()
    expect(within(panel).getByRole('status')).toHaveTextContent('신청 가이드가 준비됐어요.')
    // 누른 버튼이 사라지므로 포커스를 결과 링크로 옮긴다
    expect(link).toHaveFocus()

    // 다시 만들면 생성 버튼으로 포커스가 돌아간다
    await user.click(within(panel).getByRole('button', { name: '다시 만들기' }))
    const makeAgain = within(panel).getByRole('button', { name: '가이드 만들기' })
    expect(makeAgain).toBeEnabled()
    expect(makeAgain).toHaveFocus()
  })

  it('패널을 닫았다 열어도 만든 PDF 링크를 다시 만들지 않고 보여 준다', async () => {
    let calls = 0
    server.use(
      http.post(GUIDES_URL, () => {
        calls += 1
        return HttpResponse.json(
          { policyId: MONTHLY_RENT.id, pdfUrl: PDF_URL, expiresAt: '2099-01-01T00:00:00+09:00', outsideProfile: false },
          { status: 201 },
        )
      }),
    )
    const { user, panel } = await openChatWithAnswer([MONTHLY_RENT])
    await user.click(within(panel).getByRole('button', { name: '가이드 만들기' }))
    await within(panel).findByRole('link', { name: /PDF 열기/ })

    await user.click(within(panel).getByRole('button', { name: '신청 가이드 PDF 닫기' }))
    await user.click(screen.getByRole('button', { name: '신청 가이드 PDF' }))

    const reopened = screen.getByRole('region', { name: '신청 가이드 PDF' })
    expect(within(reopened).getByRole('link', { name: /PDF 열기/ })).toHaveAttribute('href', PDF_HREF)
    expect(calls).toBe(1)
  })

  it('프로필 조건 밖 정책이면 PDF 링크와 함께 확인 안내를 보여 준다', async () => {
    server.use(
      http.post(GUIDES_URL, () =>
        HttpResponse.json(
          { policyId: MONTHLY_RENT.id, pdfUrl: PDF_URL, expiresAt: '2099-01-01T00:00:00+09:00', outsideProfile: true },
          { status: 201 },
        ),
      ),
    )
    const { user, panel } = await openChatWithAnswer([MONTHLY_RENT])

    await user.click(within(panel).getByRole('button', { name: '가이드 만들기' }))

    expect(await within(panel).findByRole('link', { name: /PDF 열기/ })).toHaveAttribute('href', PDF_HREF)
    expect(within(panel).getByText(OUTSIDE_PROFILE_NOTICE)).toBeInTheDocument()
  })

  it('만료 시각이 지난 링크는 거두고 다시 만들도록 안내한다', async () => {
    server.use(
      http.post(GUIDES_URL, () =>
        HttpResponse.json(
          { policyId: MONTHLY_RENT.id, pdfUrl: PDF_URL, expiresAt: '2020-01-01T00:00:00+09:00', outsideProfile: false },
          { status: 201 },
        ),
      ),
    )
    const { user, panel } = await openChatWithAnswer([MONTHLY_RENT])

    await user.click(within(panel).getByRole('button', { name: '가이드 만들기' }))

    expect(await within(panel).findByText('PDF 링크가 만료됐어요. 다시 만들어 주세요.')).toBeInTheDocument()
    expect(within(panel).queryByRole('link')).not.toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: '다시 만들기' })).toBeInTheDocument()
  })

  it('대상 정책이 하나면 미리 골라 둔다', async () => {
    const { panel } = await openChatWithAnswer([MONTHLY_RENT])

    expect(within(panel).getByRole('radio', { name: MONTHLY_RENT.title })).toBeChecked()
    expect(within(panel).getByRole('button', { name: '가이드 만들기' })).toBeEnabled()
  })

  it('답변에 나온 정책이 없으면 만들 수 없다고 안내한다', async () => {
    const { panel } = await openChatWithAnswer([])

    expect(within(panel).getByText('답변에 나온 정책이 있어야 신청 가이드를 만들 수 있어요.')).toBeInTheDocument()
  })

  it('만들지 못하면 토스트로 알리고 다시 시도할 수 있게 둔다', async () => {
    server.use(
      http.post(GUIDES_URL, () =>
        HttpResponse.json({ code: 'RATE_LIMITED', message: '요청이 많아 잠시 후 다시 시도해 주세요.' }, { status: 429 }),
      ),
    )
    const { user, panel } = await openChatWithAnswer([MONTHLY_RENT])

    await user.click(within(panel).getByRole('button', { name: '가이드 만들기' }))

    expect(await screen.findByText('요청이 많아 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: '가이드 만들기' })).toBeEnabled()
    expect(within(panel).queryByRole('link')).not.toBeInTheDocument()
  })

  it('PDF 주소가 이 페이지와 같은 출처가 아니면 링크를 만들지 않는다', async () => {
    server.use(
      http.post(GUIDES_URL, () =>
        HttpResponse.json(
          {
            policyId: MONTHLY_RENT.id,
            pdfUrl: 'javascript:alert(1)',
            expiresAt: '2099-10-18T18:10:00+09:00',
            outsideProfile: false,
          },
          { status: 201 },
        ),
      ),
    )
    const { user, panel } = await openChatWithAnswer([MONTHLY_RENT])

    await user.click(within(panel).getByRole('button', { name: '가이드 만들기' }))

    expect(await within(panel).findByRole('alert')).toHaveTextContent('PDF 주소가 올바르지 않아 열 수 없어요.')
    expect(within(panel).queryByRole('link')).not.toBeInTheDocument()
  })
})
