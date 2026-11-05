// 지역 목록 서버 상태. 사용자마다 같고 거의 바뀌지 않아 한 번 받으면 다시 받지 않는다
import { useQuery } from '@tanstack/react-query'
import { listRegions } from '../../../api/endpoints/regions'

export const regionKeys = {
  list: ['regions'] as const,
}

export function useRegions() {
  return useQuery({ queryKey: regionKeys.list, queryFn: listRegions, staleTime: Infinity, gcTime: Infinity })
}
