// 5자리 지역 코드를 GET /regions 목록에서 찾아 화면 표시명으로 바꾼다
import type { RegionCode, SidoRegions } from '../../../api/types'

/** 시군구는 "서울특별시 강남구", 시도 전체는 "서울특별시". 목록에 없으면 undefined(호출하는 쪽이 코드로 대신 표시) */
export function regionName(regions: SidoRegions[] | undefined, code: RegionCode): string | undefined {
  for (const sido of regions ?? []) {
    if (sido.code === code) return sido.name
    const sigungu = sido.sigungu.find((item) => item.code === code)
    if (sigungu) return `${sido.name} ${sigungu.name}`
  }
  return undefined
}
