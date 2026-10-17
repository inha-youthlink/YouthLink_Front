import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // config 파일에서는 import.meta.env를 쓸 수 없으므로 loadEnv로 읽는다
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [react(), tailwindcss()],
    server: env.VITE_DEV_API_TARGET
      ? {
          proxy: {
            '/api': { target: env.VITE_DEV_API_TARGET, changeOrigin: true },
          },
        }
      : undefined,
  }
})
