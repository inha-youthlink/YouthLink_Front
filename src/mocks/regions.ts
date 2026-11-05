// mock 지역 목록(합성 데이터). 실서버 GET /regions의 일부 시도만 계약 §4.5 형식으로 흉내 낸다
import type { SidoRegions } from '../api/types'

export const regions: SidoRegions[] = [
  {
    code: '11000',
    name: '서울특별시',
    sigungu: [
      { code: '11000', name: '서울특별시 전체' },
      { code: '11110', name: '종로구' },
      { code: '11440', name: '마포구' },
      { code: '11680', name: '강남구' },
    ],
  },
  {
    code: '41000',
    name: '경기도',
    sigungu: [
      { code: '41000', name: '경기도 전체' },
      { code: '41110', name: '수원시' },
      { code: '41130', name: '성남시' },
    ],
  },
  {
    code: '28000',
    name: '인천광역시',
    sigungu: [
      { code: '28000', name: '인천광역시 전체' },
      { code: '28185', name: '연수구' },
    ],
  },
  // 정책 데이터에서 광주광역시와 전라남도는 하나의 시도다(계약 §2.2). 옛 광주의 구가 "동구"처럼 보인다
  {
    code: '12000',
    name: '전남광주통합특별시',
    sigungu: [
      { code: '12000', name: '전남광주통합특별시 전체' },
      { code: '12110', name: '동구' },
      { code: '12130', name: '여수시' },
    ],
  },
  { code: '36000', name: '세종특별자치시', sigungu: [{ code: '36000', name: '세종특별자치시 전체' }] },
]
