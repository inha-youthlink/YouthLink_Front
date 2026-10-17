import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    coverage: {
      provider: 'v8',
      // AC-20: 핵심 로직만 커버리지 대상으로 삼는다
      include: [
        'src/api/sse.ts',
        'src/api/client.ts',
        'src/api/clientId.ts',
        'src/shared/lib/dday.ts',
        'src/features/session/model/profileSchema.ts',
        'src/features/chat/hooks/useChatStream.ts',
      ],
      thresholds: { lines: 80 },
    },
  },
})
