// 스크랩 통합 테스트: 카드·상세 토글과 사이드바 반영, 실패 시 롤백, D-7 배지, 진입 시 임박 토스트 1회
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { addScrap } from '../../api/endpoints/scraps'
import { useToastStore } from '../../shared/ui/toastStore'
import { renderApp, server, setupMockApi } from '../../test/renderApp'

setupMockApi()

const SCRAPS_URL = 'http://localhost/api/scraps'
// mock 정책: MOCK-HOUSING-1은 5일 뒤 마감(임박), MOCK-HOUSING-3은 상시, MOCK-JOB-2는 3일 뒤 마감(임박)
const URGENT_ID = 'MOCK-HOUSING-1'
const ALWAYS_ID = 'MOCK-HOUSING-3'

function scrapSection() {
  return screen.getByRole('region', { name: '스크랩' })
}

async function searchAndGetCard(user: UserEvent, keyword: string, title: string) {
  await user.click(await screen.findByRole('button', { name: '정책 검색' }))
  const dialog = screen.getByRole('dialog', { name: '정책 검색' })
  await user.type(within(dialog).getByRole('searchbox', { name: '검색어' }), keyword)
  await user.click(within(dialog).getByRole('button', { name: '검색하기' }))
  return within(dialog).findByRole('article', { name: title })
}

describe('스크랩', () => {
  it('카드에서 스크랩하면 바로 눌린 상태가 되고 사이드바에 나타나며, 다시 누르면 빠진다', async () => {
    const { user } = renderApp()
    expect(await within(scrapSection()).findByText('스크랩한 정책이 없어요.')).toBeInTheDocument()
    const card = await searchAndGetCard(user, '도약', '청년도약계좌')
    const toggle = within(card).getByRole('button', { name: '스크랩' })
    await waitFor(() => expect(toggle).toBeEnabled())

    await user.click(toggle)

    await waitFor(() => expect(toggle).toHaveAttribute('aria-pressed', 'true'))
    expect(await within(scrapSection()).findByRole('button', { name: /청년도약계좌/ })).toBeInTheDocument()

    await user.click(toggle)

    await waitFor(() => expect(toggle).toHaveAttribute('aria-pressed', 'false'))
    await waitFor(() => expect(within(scrapSection()).queryByRole('button', { name: /청년도약계좌/ })).toBeNull())
  })

  it('저장에 실패하면 원래 상태로 되돌리고 토스트로 알린다', async () => {
    server.use(
      http.post(SCRAPS_URL, () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: '잠시 후 다시 시도해 주세요.' }, { status: 500 }),
      ),
    )
    const { user } = renderApp()
    const card = await searchAndGetCard(user, '도약', '청년도약계좌')
    const toggle = within(card).getByRole('button', { name: '스크랩' })
    await waitFor(() => expect(toggle).toBeEnabled())

    await user.click(toggle)

    expect(await screen.findByText('스크랩하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(within(scrapSection()).getByText('스크랩한 정책이 없어요.')).toBeInTheDocument()
  })

  it('해제에 실패하면 스크랩한 상태로 되돌리고 토스트로 알린다', async () => {
    await addScrap(URGENT_ID)
    server.use(
      http.delete(`${SCRAPS_URL}/:policyId`, () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: '잠시 후 다시 시도해 주세요.' }, { status: 500 }),
      ),
    )
    const { user } = renderApp()
    const card = await searchAndGetCard(user, '월세 한시', '청년 월세 한시 특별지원')
    const toggle = within(card).getByRole('button', { name: '스크랩' })
    await waitFor(() => expect(toggle).toHaveAttribute('aria-pressed', 'true'))

    await user.click(toggle)

    expect(await screen.findByText('스크랩을 해제하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeInTheDocument()
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    expect(within(scrapSection()).getByRole('button', { name: /청년 월세 한시 특별지원/ })).toBeInTheDocument()
  })

  it('모바일 드로어의 스크랩에서 상세를 열면 드로어를 닫고, 상세를 닫으면 메뉴 버튼으로 포커스가 돌아간다', async () => {
    await addScrap(URGENT_ID)
    const { user } = renderApp()
    await user.click(await screen.findByRole('button', { name: '메뉴 열기' }))
    const drawer = screen.getByRole('dialog', { name: '메뉴' })

    await user.click(await within(drawer).findByRole('button', { name: /청년 월세 한시 특별지원/ }))

    expect(screen.queryByRole('dialog', { name: '메뉴' })).not.toBeInTheDocument()
    await screen.findByRole('dialog', { name: '청년 월세 한시 특별지원' })
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: '메뉴 열기' })).toHaveFocus()
  })

  it('사이드바 항목 이름은 정책명과 D-day를 띄워 읽고, 임박이면 글로도 알린다', async () => {
    await addScrap(URGENT_ID)
    renderApp()

    expect(
      await within(scrapSection()).findByRole('button', { name: '청년 월세 한시 특별지원 마감 임박, D-5' }),
    ).toBeInTheDocument()
  })

  it('사이드바는 마감 7일 이내를 빨간 배지로 보여 주고, 누르면 상세를 연다(상세에서도 해제 가능)', async () => {
    await addScrap(ALWAYS_ID)
    await addScrap(URGENT_ID)
    const { user } = renderApp()

    const urgent = await within(scrapSection()).findByRole('button', { name: /청년 월세 한시 특별지원/ })
    expect(within(urgent).getByText('D-5')).toHaveClass('bg-red-100')
    const always = within(scrapSection()).getByRole('button', { name: /청년 전세자금 대출 이자 지원/ })
    expect(within(always).getByText('상시')).not.toHaveClass('bg-red-100')
    // 마감 임박 순(상시는 뒤)
    const [firstButton] = within(scrapSection()).getAllByRole('button')
    expect(firstButton).toHaveTextContent('청년 월세 한시 특별지원')

    await user.click(urgent)

    const detail = await screen.findByRole('dialog', { name: '청년 월세 한시 특별지원' })
    const toggle = await within(detail).findByRole('button', { name: '스크랩' })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await user.click(toggle)
    await waitFor(() =>
      expect(within(scrapSection()).queryByRole('button', { name: /청년 월세 한시 특별지원/ })).toBeNull(),
    )
  })
})

describe('마감 임박 안내', () => {
  it('들어왔을 때 마감 7일 이내 스크랩이 있으면 토스트를 한 번만 띄운다', async () => {
    await addScrap(URGENT_ID)
    renderApp()

    expect(await screen.findByText("스크랩한 '청년 월세 한시 특별지원' 신청 마감이 D-5예요.")).toBeInTheDocument()

    // 같은 탭에서 다시 들어오면(새로고침과 같은 상황) 띄우지 않는다. 새로고침처럼 화면과 토스트를 비운다
    cleanup()
    useToastStore.setState({ toasts: [] })
    renderApp()
    await within(await screen.findByRole('region', { name: '스크랩' })).findByRole('button', {
      name: /청년 월세 한시 특별지원/,
    })
    expect(screen.queryByText(/신청 마감이 D-5예요/)).not.toBeInTheDocument()
  })

  it('임박한 스크랩이 여러 건이면 건수로 알린다', async () => {
    await addScrap(URGENT_ID)
    await addScrap('MOCK-JOB-2')
    renderApp()

    expect(await screen.findByText('신청 마감이 7일 이내인 스크랩 정책이 2건 있어요.')).toBeInTheDocument()
  })

  it('임박한 스크랩이 없으면 띄우지 않는다', async () => {
    await addScrap(ALWAYS_ID)
    renderApp()

    await within(scrapSection()).findByRole('button', { name: /청년 전세자금 대출 이자 지원/ })
    expect(screen.queryByText(/신청 마감/)).not.toBeInTheDocument()
  })
})
