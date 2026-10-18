// 정책 검색 모달: 키워드·카테고리·지역으로 검색하고 결과 카드에서 상세를 연다
import { useQueryClient } from '@tanstack/react-query'
import { useId, useState, type FormEvent } from 'react'
import { useParams } from 'react-router'
import { ApiError } from '../../../api/client'
import type { Category, ChatSession, PolicySearchParams, Region } from '../../../api/types'
import { Dialog } from '../../../shared/ui/Dialog'
import { CloseIcon } from '../../../shared/ui/icons'
import { useUiStore } from '../../../shared/ui/uiStore'
import { sessionKeys } from '../../session/api/queries'
import { CATEGORY_LABEL, REGION_LABEL, toOptions } from '../../session/model/options'
import { usePolicySearch } from '../api/queries'
import { PolicyCard } from './PolicyCard'

const KEYWORD_MAX_LENGTH = 100
const CATEGORY_OPTIONS = toOptions(CATEGORY_LABEL)
const REGION_OPTIONS = toOptions(REGION_LABEL)

export function PolicySearchModal() {
  const isOpen = useUiStore((state) => state.isPolicySearchOpen)
  const close = useUiStore((state) => state.closePolicySearch)
  const titleId = useId()

  return (
    <Dialog open={isOpen} onClose={close} labelledBy={titleId} className="p-6">
      <div className="mb-4 flex items-center justify-between">
        <h2 id={titleId} className="text-lg font-semibold">
          정책 검색
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label="정책 검색 닫기"
          className="rounded-md p-1 text-slate-500 hover:bg-slate-100"
        >
          <CloseIcon />
        </button>
      </div>
      <PolicySearch />
    </Dialog>
  )
}

/** 채팅 화면에서 열면 그 대화의 카테고리·지역을 미리 고른다(시안). 처음 화면에서는 전체 */
function useInitialFilters(): { category: Category | ''; region: Region | '' } {
  const { sessionId } = useParams()
  const queryClient = useQueryClient()
  const session = sessionId ? queryClient.getQueryData<ChatSession>(sessionKeys.detail(sessionId)) : undefined
  return { category: session?.category ?? '', region: session?.profile.region ?? '' }
}

function PolicySearch() {
  const openPolicyDetail = useUiStore((state) => state.openPolicyDetail)
  const initial = useInitialFilters()
  const [keyword, setKeyword] = useState('')
  const [category, setCategory] = useState<Category | ''>(initial.category)
  const [region, setRegion] = useState<Region | ''>(initial.region)
  // 제출한 조건만 조회한다. 입력하는 동안에는 요청하지 않는다
  const [params, setParams] = useState<PolicySearchParams | null>(null)
  const search = usePolicySearch(params)
  const idPrefix = useId()

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const next: PolicySearchParams = {
      keyword: keyword.trim() || undefined,
      category: category || undefined,
      region: region || undefined,
    }
    // 조건이 같으면 쿼리 키도 같아 setParams만으로는 다시 조회하지 않으므로 직접 다시 받는다
    const isSame =
      params !== null &&
      params.keyword === next.keyword &&
      params.category === next.category &&
      params.region === next.region
    if (isSame) void search.refetch()
    else setParams(next)
  }

  const statusText = !params
    ? ''
    : search.isFetching
      ? '검색하는 중…'
      : search.isSuccess
        ? resultSummary(search.data.items.length, search.data.totalElements)
        : ''

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor={`${idPrefix}-keyword`} className="sr-only">
            검색어
          </label>
          <input
            id={`${idPrefix}-keyword`}
            type="search"
            value={keyword}
            maxLength={KEYWORD_MAX_LENGTH}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="원하는 정책을 직접 검색하세요."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200 focus:outline-none"
          />
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700">카테고리</legend>
          <div className="flex flex-wrap gap-2">
            {[{ value: '' as const, label: '전체' }, ...CATEGORY_OPTIONS].map((option) => (
              <label
                key={option.value || 'ALL'}
                className="cursor-pointer rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-sm text-slate-600 has-checked:border-blue-500 has-checked:bg-blue-50 has-checked:text-blue-700 has-focus-visible:ring-2 has-focus-visible:ring-blue-300"
              >
                <input
                  type="radio"
                  name={`${idPrefix}-category`}
                  value={option.value}
                  checked={category === option.value}
                  onChange={() => setCategory(option.value)}
                  className="sr-only"
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor={`${idPrefix}-region`} className="mb-2 block text-sm font-medium text-slate-700">
            지역
          </label>
          <select
            id={`${idPrefix}-region`}
            value={region}
            onChange={(event) => setRegion(event.target.value as Region | '')}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200 focus:outline-none sm:w-48"
          >
            <option value="">전체</option>
            {REGION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          className="mx-auto block rounded-lg bg-blue-600 px-6 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          검색하기
        </button>
      </form>

      <div className={params ? 'mt-5 border-t border-slate-200 pt-4' : ''}>
        {/* 라이브 영역은 처음부터 두어야 결과 문구가 바뀔 때 읽힌다 */}
        <p role="status" className="text-xs text-slate-500 empty:hidden">
          {statusText}
        </p>
        {search.isError && !search.isFetching && (
          <div role="alert" className="mt-2 text-sm text-red-600">
            <p>{search.error instanceof ApiError ? search.error.message : '검색하지 못했어요. 다시 시도해 주세요.'}</p>
            <button type="button" onClick={() => search.refetch()} className="mt-1 underline">
              다시 시도
            </button>
          </div>
        )}
        {params && search.data && search.data.items.length > 0 && (
          <section
            aria-label="검색 결과"
            aria-busy={search.isFetching}
            // 조건을 바꿔 다시 받는 동안 이전 결과임을 알 수 있게 흐리게 둔다
            className={`mt-2 transition-opacity ${search.isFetching ? 'opacity-60' : ''}`}
          >
            <ul className="grid gap-2">
              {search.data.items.map((policy) => (
                <li key={policy.id}>
                  <PolicyCard policy={policy} onOpenDetail={openPolicyDetail} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  )
}

// 페이지 이동은 아직 없어 첫 페이지만 보여 준다
function resultSummary(shown: number, total: number): string {
  if (shown === 0) return '조건에 맞는 정책이 없어요.'
  if (total > shown) return `검색 결과 ${total}건 중 ${shown}건을 보여 줘요. 조건을 좁혀 보세요.`
  return `검색 결과 ${total}건`
}
