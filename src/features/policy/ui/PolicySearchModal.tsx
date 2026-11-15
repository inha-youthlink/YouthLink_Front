// 정책 검색 모달: 키워드·카테고리(처음 화면은 지역, 채팅방은 세션 프로필)로 검색하고 결과 카드에서 상세를 연다
import { useId, useState, type FormEvent } from 'react'
import { useParams } from 'react-router'
import { ApiError } from '../../../api/client'
import type { Category, PolicySearchParams, RegionCode } from '../../../api/types'
import { Dialog } from '../../../shared/ui/Dialog'
import { CloseIcon, SearchIcon } from '../../../shared/ui/icons'
import { useUiStore } from '../../../shared/ui/uiStore'
import { RegionSelect } from '../../region/ui/RegionSelect'
import { CATEGORY_LABEL, toOptions } from '../../session/model/options'
import { usePolicySearch } from '../api/queries'
import { PolicyCard } from './PolicyCard'

/** 계약 §4.4: 앞뒤 공백을 뺀 50자 이하 */
const KEYWORD_MAX_LENGTH = 50
const CATEGORY_OPTIONS = toOptions(CATEGORY_LABEL)
const SELECT_CLASS =
  'w-full rounded-2xl border border-brand-200 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200 focus:outline-none disabled:bg-brand-50 disabled:text-slate-400'
const LABEL_CLASS = 'mb-2 block text-sm font-medium text-slate-700'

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
          className="rounded-xl p-1 text-slate-500 hover:bg-brand-50"
        >
          <CloseIcon />
        </button>
      </div>
      <PolicySearch />
    </Dialog>
  )
}

/**
 * 채팅 화면에서 열면 sessionId로 조회해 서버가 그 대화의 프로필(지역·나이·소득 등)로 거른다(계약 §4.4).
 * 이때 region은 함께 보낼 수 없어(400) 지역 선택을 숨긴다. 카테고리는 항상 전체로 시작한다
 */
function PolicySearch() {
  const openPolicyDetail = useUiStore((state) => state.openPolicyDetail)
  const { sessionId } = useParams()
  const [keyword, setKeyword] = useState('')
  const [category, setCategory] = useState<Category | ''>('')
  const [region, setRegion] = useState<RegionCode | ''>('')
  // 제출한 조건만 조회한다. 입력하는 동안에는 요청하지 않는다
  const [params, setParams] = useState<PolicySearchParams | null>(null)
  const search = usePolicySearch(params)
  const idPrefix = useId()

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const next: PolicySearchParams = {
      keyword: keyword.trim() || undefined,
      category: category || undefined,
      ...(sessionId ? { sessionId } : { region: region || undefined }),
    }
    // 조건이 같으면 쿼리 키도 같아 setParams만으로는 다시 조회하지 않으므로 직접 다시 받는다
    const isSame =
      params !== null &&
      params.keyword === next.keyword &&
      params.category === next.category &&
      params.region === next.region &&
      params.sessionId === next.sessionId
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
        <div className="flex gap-2">
          <label htmlFor={`${idPrefix}-keyword`} className="sr-only">
            검색어
          </label>
          <div className="relative min-w-0 flex-1">
            <SearchIcon
              width={18}
              height={18}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-brand-500"
            />
            <input
              id={`${idPrefix}-keyword`}
              type="search"
              value={keyword}
              maxLength={KEYWORD_MAX_LENGTH}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="정책 이름, 키워드"
              className="w-full rounded-full border border-brand-200 py-2.5 pr-4 pl-10 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200 focus:outline-none"
            />
          </div>
          {/* 입력칸 바로 옆에 두어 검색어를 쓰고 곧바로 누를 수 있게 한다 */}
          <button
            type="submit"
            className="shrink-0 rounded-full bg-brand-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-brand-700"
          >
            검색하기
          </button>
        </div>

        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700">카테고리</legend>
          <div className="flex flex-wrap gap-2">
            {[{ value: '' as const, label: '전체' }, ...CATEGORY_OPTIONS].map((option) => (
              <label
                key={option.value || 'ALL'}
                className="cursor-pointer rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-sm text-slate-600 hover:border-brand-300 has-checked:border-brand-600 has-checked:bg-brand-600 has-checked:font-medium has-checked:text-white has-focus-visible:ring-2 has-focus-visible:ring-brand-300"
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

        {sessionId ? (
          <p className="rounded-2xl bg-brand-50 px-3 py-2 text-sm text-brand-700">
            이 대화의 프로필 조건(지역·나이·소득 등)에 맞는 정책만 찾아요.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <RegionSelect
              idPrefix={`${idPrefix}-region`}
              label="지역"
              value={region}
              onChange={setRegion}
              allowAll
              selectClassName={SELECT_CLASS}
              labelClassName={LABEL_CLASS}
            />
          </div>
        )}
      </form>

      <div className={params ? 'mt-5 border-t border-brand-100 pt-4' : ''}>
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
