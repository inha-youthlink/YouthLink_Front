// VITE_MOCK_FEATURES 값을 mock 기능 키 목록으로 해석한다

export const MOCK_FEATURES = ['sessions', 'chat', 'agent', 'policies', 'regions', 'summary', 'guides', 'scraps'] as const

export type MockFeature = (typeof MOCK_FEATURES)[number]

function isMockFeature(value: string): value is MockFeature {
  return (MOCK_FEATURES as readonly string[]).includes(value)
}

/** 'all' | 쉼표 구분 목록 | 빈 값. 알 수 없는 키는 따로 돌려줘 경고할 수 있게 한다. */
export function parseMockFeatures(raw: string | undefined): {
  features: MockFeature[]
  unknown: string[]
} {
  const tokens = (raw ?? '')
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean)

  if (tokens.includes('all')) return { features: [...MOCK_FEATURES], unknown: [] }

  return {
    features: [...new Set(tokens.filter(isMockFeature))],
    unknown: tokens.filter((token) => !isMockFeature(token)),
  }
}
