// 지역 목록(시도 → 시군구) API
import { apiFetch } from '../client'
import type { SidoRegions } from '../types'

export function listRegions(): Promise<SidoRegions[]> {
  return apiFetch('/regions')
}
