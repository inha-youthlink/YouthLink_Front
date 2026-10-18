# YouthLink Frontend 체크리스트

계획: `.omc/plans/youthlink-frontend-plan.md` (Consensus v3) · 결정 기록: `context-notes.md`

## Step 0 — 프로젝트 기반
- [x] git init, Vite + React + TS 스캐폴딩, oxlint, `.gitignore`, 폴더 구조
- [x] 로고(`YouthLink_Logo.png`)와 파비콘 적용
- [x] 의존성 설치(Router, TanStack Query, Zustand, zod, react-markdown, Tailwind, MSW, Vitest, Testing Library, jsdom) — ERESOLVE 없음
- [x] `npx msw init public`
- [x] `vite.config.ts`: Tailwind 플러그인, `loadEnv` 기반 `/api` 프록시
- [x] `vitest.config.ts`: jsdom, setup 파일, 커버리지 include와 lines 80% 임계값
- [x] `.env.example`, npm 스크립트(`test`, `test:watch`, `coverage`)
- [x] build · lint · test 통과

## Step 1 — 계약 제안 + SSE 배포 스파이크
- [x] 1a. `spec/api-contract.md` 작성 (v0.3)
- [ ] 1a. 백엔드와 계약 합의 (기한: 9주차 2일)
- [ ] 1b. 백엔드에서 Elastic IP·포트, `POST /api/health/stream` 받기 (기한: 9주차 1일)
- [ ] 1b. `vercel.json`에 `/api` rewrite 추가(SPA fallback보다 앞) 후 Vercel 배포 — 파일 초안과 보안 헤더는 Step 7에서 작성
- [ ] 1b. `qa/sse-timing.sh`로 측정, `qa/sse-spike.md` 기록 (통과 기준 ①~④)
- [ ] 1b. 배포 경로 확정 (기한: 9주차 3일, 실패 시 대안 ①/② 팀장 결정)

## Step 2 — API 연동 레이어
- [x] `clientId.ts` + 테스트
- [x] `client.ts` (`VITE_API_BASE`, `X-Client-Id`, `ApiError`, 응답 `content-type` 확인 — 개발 서버가 `/api`에 index.html을 200으로 줄 수 있음) + 테스트
- [x] `sse.ts` (`parseSSE`, `streamChat`) + 테스트 22케이스 (node 환경)
- [x] `types.ts`, `endpoints/*.ts`
- [x] MSW 핸들러(기능 키별) + `VITE_MOCK_FEATURES` 동적 로딩 + 통합 테스트(`src/mocks/handlers.test.ts`)
- [x] 브라우저에서 mock SSE 스트리밍 육안 확인 (Step 4에서 Playwright로 확인: 답변 길이 22→142자가 50ms 간격으로 늘어남)

## Step 3 — 앱 셸 + 세션
- [x] Router, QueryClient(4xx 재시도 안 함), Zustand UI 스토어(드로어·새 채팅 모달)
- [x] `AppLayout`(사이드바 / 모바일 드로어, 포커스 트랩·ESC), Sidebar(최근 대화·새 채팅·사용자 설정)
- [x] `NewChatModal` + `profileSchema` + 테스트
- [x] `/chat/:sessionId` 라우트(형식 검사, 404 → `/` + 토스트), `ChatHeader`
- [x] 익명 ID 초기화(확인 다이얼로그 → 세션 쿼리 제거 + `resetQueries()` → `/`) — `clear()`에서 바꾼 이유는 context-notes
- [x] 브라우저 확인(Playwright): 360 / 768 / 1440 가로 스크롤 없음, 360 드로어, 새 채팅 생성, 없는 세션 리다이렉트
- [x] 정책 검색 버튼 연결(Step 5에서 완료), 사이드바 스크랩 섹션(Step 6에서 완료)

## Step 4 — 챗봇 대화
- [x] `useChatStream` (캐시 경합 방지, 재시도, abort) + 테스트
- [x] `MessageList`, `ChatInput`, `PolicyCard`, `QuickActions` + 채팅 화면 통합 테스트
- [x] `dday.ts` + 테스트
- [x] 커버리지 대상 6개 파일이 모두 리포트에 나오고 80% 이상(json으로 확인)
- [x] 브라우저 확인(Playwright): 스트리밍 점진 렌더링, 스트리밍 중 대화 요약, 360 / 768 / 1440 가로 스크롤 없음
- [x] 신청 가이드 PDF 버튼(Step 6에서 완료), 정책 카드 상세보기(Step 5에서 완료)·스크랩 토글(Step 6에서 완료)

## Step 5 — 정책 검색·상세
- [x] UI 스토어에 정책 검색 모달·상세 policyId 상태 추가, 정책 쿼리 훅(`['policies', params]`, `['policy', id]`)
- [x] `PolicySearchModal`(키워드, 카테고리 칩, 지역 select, 로딩·빈 결과·에러) — 채팅 화면에서 열면 세션의 카테고리·지역을 미리 고른다
- [x] `PolicyDetail`(데스크톱 모달, 모바일 풀스크린 + 고정 헤더, 원문 링크 http(s)만 새 탭)
- [x] 연결: 사이드바 정책 검색 버튼, 답변·추천·검색 결과 카드의 상세보기
- [x] 테스트 + 브라우저 확인(Playwright): 검색 → 상세 → ESC로 검색 복귀(포커스 복귀), 360 / 768 / 1440 가로 스크롤 없음, 360 상세 풀스크린
- [x] 상세의 스크랩 토글(Step 6에서 완료)
- [ ] 검색 결과 페이지 이동(지금은 첫 페이지 20건만)

## Step 6 — 신청 가이드 PDF + 스크랩
- [x] 신청 가이드 PDF: 빠른 실행 패널에서 대상 정책 선택(정책을 참조한 마지막 답변의 policies, 1개면 미리 선택) → 생성 → "PDF 열기" 링크 버튼(AC-14), 실패 시 토스트, 만료되면 링크를 거둠, pdfUrl은 https 또는 (mock 빌드의) 같은 출처 blob만
- [x] `useScraps` + 스크랩 토글(낙관적 업데이트, 정책별 순서 보장, 실패 시 그 정책만 롤백·토스트): 정책 카드와 상세
- [x] 사이드바 '스크랩' 섹션(D-7 이하 빨간 배지, 누르면 상세)
- [x] 진입 시 마감 임박 토스트 1회(sessionStorage, 익명 ID별)
- [x] mock 스크랩이 실서버 정책 ID도 받도록(`bypass`로 실서버 정책 조회) — 배포 기본값 `guides,scraps` 대응
- [x] 테스트 + 브라우저 확인(Playwright): PDF 생성·링크(blob PDF 내용 확인, 새 탭 commit), 패널 재오픈 시 링크 유지, 스크랩 토글·사이드바 배지, 드로어 → 상세, 360 / 768 / 1440 가로 스크롤 없음
- [ ] 새로고침 뒤 임박 토스트 브라우저 확인(mock 저장소가 메모리라 불가, 테스트로 대체) — 실서버 연동 때 확인

## Step 7 — 반응형·품질·배포
- [x] 로딩 스켈레톤('불러오는 중…' 글자 대신 자리표시 블록, 스크린리더에는 상태 문구)
- [x] `vercel.json` 초안: SPA fallback + 보안 헤더(CSP, Referrer-Policy 등). `/api` rewrite는 Elastic IP를 받으면 추가
- [x] 보안 헤더를 적용한 프로덕션 빌드로 앱이 CSP 위반 없이 동작하는지 확인(mock 켠 빌드 포함, blob PDF 표시)
- [x] 360 / 768 / 1440 전체 점검, 키보드만으로 시연 흐름 끝까지(모달 포커스, ESC) — 새 채팅 생성 뒤 포커스 유실 발견·수정
- [x] `npm run coverage` 80% 이상 — 6개 파일 모두 json-summary에 있음(텍스트 표는 100% 파일을 생략), 라인 99.57%
- [x] `qa/demo-checklist.md` 작성(AC-1~22, mock 기준 결과 기록)
- [ ] mock 새로고침 뒤 끊김(간헐) 원인 확인 — 지금은 시연 절차로 우회(새 탭)
- [ ] Vercel 프로덕션 배포, `mockServiceWorker.js` 서빙 확인 — Step 1b(Elastic IP·배포 경로) 이후
- [ ] `qa/demo-checklist.md` 실서버 리허설 — 실연동 이후

## 체크포인트
- [ ] 10주차 1일: 첫 실연동(세션 생성 + chat SSE)
- [ ] 10주차 2일: Go/No-go (기능별 `VITE_MOCK_FEATURES` 결정, 팀장)
