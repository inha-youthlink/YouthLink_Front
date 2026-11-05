// 시도 → 시군구 두 단계로 5자리 지역 코드를 고르는 선택 상자 한 쌍(목록은 GET /regions)
import { useState } from 'react'
import type { RegionCode, SidoRegions } from '../../../api/types'
import { useRegions } from '../api/queries'

interface RegionSelectProps {
  idPrefix: string
  /** "거주 지역"이면 라벨은 "거주 지역 (시도)", "거주 지역 (시군구)" */
  label: string
  /** 고른 시군구 코드. 시군구까지 고르기 전에는 '' */
  value: RegionCode | ''
  onChange: (code: RegionCode | '') => void
  /**
   * 검색 필터용. 시도 첫 항목이 "전체"(지역 조건 없음)이고, 시도를 고르면 바로 그 시도 전체 코드를 값으로 삼는다.
   * false(새 채팅)면 시도를 고른 뒤 시군구까지 직접 골라야 한다
   */
  allowAll?: boolean
  onBlur?: () => void
  error?: string
  selectClassName: string
  labelClassName: string
}

function sidoContaining(regions: SidoRegions[] | undefined, code: string): SidoRegions | undefined {
  if (!code) return undefined
  return regions?.find((sido) => sido.code === code || sido.sigungu.some((item) => item.code === code))
}

export function RegionSelect({
  idPrefix,
  label,
  value,
  onChange,
  allowAll = false,
  onBlur,
  error,
  selectClassName,
  labelClassName,
}: RegionSelectProps) {
  const regions = useRegions()
  // 시도만 고른 상태는 value에 담기지 않으므로 따로 기억한다. 고르기 전에는 value가 속한 시도(미리 선택)를 쓴다
  const [pickedSido, setPickedSido] = useState<RegionCode | null>(null)
  const sidoCode = pickedSido ?? sidoContaining(regions.data, value)?.code ?? ''
  const sido = regions.data?.find((item) => item.code === sidoCode)

  const sidoId = `${idPrefix}-sido`
  const sigunguId = `${idPrefix}-sigungu`
  const errorId = `${sigunguId}-error`

  function pickSido(code: RegionCode) {
    setPickedSido(code)
    // 검색 필터는 시도만 골라도 "○○ 전체"로 찾는다(시도 전체 코드 = 시도 코드, 계약 §2.2).
    // 새 채팅은 다른 시도의 시군구가 남지 않게 비운다. "○○ 전체"를 대신 골라 두면 의도와 다른 범위로 찾을 수 있다
    onChange(allowAll ? code : '')
  }

  return (
    <>
      <div>
        <label htmlFor={sidoId} className={labelClassName}>
          {label} (시도)
        </label>
        <select
          id={sidoId}
          value={sidoCode}
          onChange={(event) => pickSido(event.target.value)}
          disabled={!regions.data}
          className={selectClassName}
        >
          <option value="">{regions.isPending ? '불러오는 중…' : allowAll ? '전체' : '선택하세요'}</option>
          {regions.data?.map((item) => (
            <option key={item.code} value={item.code}>
              {item.name}
            </option>
          ))}
        </select>
        {regions.isError && (
          <p className="mt-1 text-xs text-red-600">
            지역 목록을 불러오지 못했어요.{' '}
            <button type="button" onClick={() => void regions.refetch()} className="font-medium underline">
              다시 시도
            </button>
          </p>
        )}
      </div>
      <div>
        <label htmlFor={sigunguId} className={labelClassName}>
          {label} (시군구)
        </label>
        <select
          id={sigunguId}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          disabled={!sido}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={selectClassName}
        >
          {/* 검색 필터는 시도를 고르면 "○○ 전체"가 선택되므로 빈 항목이 필요 없다 */}
          {!(allowAll && sido) && <option value="">{allowAll ? '전체' : '선택하세요'}</option>}
          {sido?.sigungu.map((item) => (
            <option key={item.code} value={item.code}>
              {item.name}
            </option>
          ))}
        </select>
        {error && (
          <p id={errorId} className="mt-1 text-xs text-red-600">
            {error}
          </p>
        )}
      </div>
    </>
  )
}
