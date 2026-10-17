// 클라이언트에서 쓰는 VITE_ 환경변수 타입 선언

interface ImportMetaEnv {
  readonly VITE_API_BASE?: string
  readonly VITE_MOCK_FEATURES?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
