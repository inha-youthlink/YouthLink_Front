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

## v1.0 계약 연동 (RAG FastAPI)

기준: `YouthLink_RAG/docs/api-contract.md` v1.0 (2026-11-04). 위 Step 1b의 Vercel·Elastic IP 항목은 k3s 배포로 바뀌어 아래 10단계로 대체한다(결정 이유는 context-notes 2026-11-05).

### 1. 타입 v1.0
- [x] `Category` 5개(`FINANCE` 삭제, `PARTICIPATION` 추가), `RegionCode = string`, `ApplicationStatus` 5가지
- [x] `ChatSession`·`CreateSessionRequest`에서 `category` 삭제
- [x] `PolicySummary`: `region` → `regionLabel: string | null`, `category: Category | null`, `status`·`organization`·`sourceUrl` 추가
- [x] `PolicyDetail.requiredDocuments: string`, `SidoRegions` 추가
- [x] `sse.ts`의 `isPolicySummary`를 v1.0 필드 기준으로 + 테스트(36개 통과)
- [x] 타입 변경으로 생긴 `tsc` 오류 58개(20개 파일)를 2·3·8단계와 4·6단계 일부에서 해소. 빌드가 통과한 뒤 파일 묶음별로 커밋

### 2. 지역 목록
- [x] `GET /api/regions` 엔드포인트(`api/endpoints/regions.ts`)·쿼리(`features/region/api/queries.ts`, 한 번 받으면 다시 받지 않음)
- [x] 코드 → 표시명 찾기 함수(`features/region/model/regionName.ts`) + 테스트 3개
- [x] mock 기능 키 `regions`, 핸들러·합성 고정 데이터(`mocks/regions.ts`) + 통합 테스트 1개
- [ ] 배포 시 `VITE_MOCK_FEATURES`에 기능 키 `regions`가 생긴 것을 Go/No-go 때 함께 정한다(실서버를 쓰면 빼면 됨)

### 3. 세션 생성
- [x] 새 채팅에서 관심 분야 선택 제거, 지역은 시도 → 시군구 두 단계(`features/region/ui/RegionSelect.tsx`, 6단계 검색 필터에서도 씀)
- [x] `profileSchema` v1.0(지역 5자리 형식, 연소득 상한 1,000,000) + 테스트 통과
- [x] 상단 칩: 지역 이름은 지역 목록에서 찾음, 분야 칩 삭제
- [x] 첫 질문 `done` 뒤 제목이 "새 대화"면 목록·단건을 다시 받아 갱신(`refreshNewSessionTitle`), mock이 첫 질문으로 제목을 정함
- [x] mock 세션: `category` 삭제, 목록에 없는 지역 코드는 400 + `details`
- [x] 화면 테스트(`NewChatModal`, `ChatPage` 제목 갱신)로 확인 — 8단계 mock 데이터와 6·4단계 일부(검색 지역 필터, 카드 태그)를 먼저 해서 풀었다

### 4. 정책 카드·상세
- [x] 지역은 `regionLabel` 그대로, `category: null`이면 태그 생략(`policyTags`)
- [x] 상세 `requiredDocuments`를 문자열 하나로 표시(`Section`이 이미 `whitespace-pre-wrap`이라 줄바꿈 유지)
- [x] D-day는 `status` 기준(`policyDday`: `OPEN` 마감일까지, `UPCOMING` "시작 D-n"·"오늘 시작", 상시·마감은 글자, 정보 없음·모르는 값은 없음) + 테스트
- [x] 신청기간 문구도 `status` 기준(날짜가 없으면 상시면 "상시 모집", 아니면 "기간 정보 없음")
- [x] 담당 기관 표시(카드·상세), 링크 문구 "관련 사이트"
- [x] 상세: 404면 "정책을 찾을 수 없음" 화면(다시 시도·스크랩 없음), 그 밖의 오류는 메시지 + 다시 시도
- [x] 테스트 데이터 정리: `PolicySearch.test.tsx`의 위험 링크 정책 응답을 v1.0 형식으로
- [x] 사이드바 스크랩 배지·임박 토스트를 `policyDday` 기준으로(임박은 `OPEN`만)
- [x] `npm test` 210개, `npm run coverage`(라인 99.6%), `tsc`, `lint`, `build` 통과

### 5. 채팅
- [x] 답변 카드 번호 배지(배열 위치 + 1, `PolicyCard badgeNumber`), 카드 목록은 번호 목록(`ol`), 배지 글자는 `aria-hidden`
- [x] `policies`가 첫 `token` 앞에 와도 바로 그리기(기존 구현이 이미 그렇게 동작, 회귀 방지 테스트 추가), mock 이벤트 순서는 8단계에서 맞춤
- [x] 질문 입력 상한 1,000자(`maxLength`), 900자부터 "n / 1,000자" 표시(상한이면 빨간 글씨)
- [x] `npm test` 213개, `npm run coverage`(라인 99.6%), `tsc`, `lint`, `build` 통과

### 6. 스크랩·검색 정렬
- [x] 정렬 공용 함수 `policy/model/policyOrder.ts`(진행 중 → 예정 → 상시 → 정보 없음 → 마감, 그룹 안 순서 포함) + 테스트 7개
- [x] 스크랩 낙관적 갱신과 mock(검색·채팅·스크랩)이 공용 함수 사용, mock `byAvailability`·`getDday` 삭제
- [x] 검색 필터: 두 단계 지역(`RegionSelect allowAll`, 시도만 고르면 "○○ 전체"), 카테고리 5개, 세션 카테고리 미리 고르기 삭제(지역은 세션 프로필로 미리 고름)
- [x] 검색어 상한을 계약대로 50자로
- [x] `npm test` 216개, coverage(라인 99.59%), `tsc`, `lint`, `build` 통과

### 7. 오류 표시
- [x] 요약 `429`·`502`·`504`에서 `message` 그대로 표시 확인(코드 변경 없음, 화면 테스트 추가. JSON이 아닌 502는 상태별 문구)
- [x] `npm test` 217개, coverage(라인 99.59%), `tsc`, `lint` 통과

### 8. mock 전체 v1.0
- [x] 고정 데이터·핸들러 v1.0 형식(세션 제목 "새 대화", 상태 5가지, 지역 코드·필터 범위, `regionLabel` 문구, 조기 마감·정보 없음·대분류 없음 정책)
- [x] 채팅 mock: `policies`를 첫 `token` 앞에, 재전송도 같은 순서, 본문 번호 목록, 카드 없는 답변은 `[]`, 카드 3개
- [x] 요약 mock: 대화 없으면 "아직 나눈 대화가 없습니다.", 추천은 프로필 지역 + 최근 답변 분야, 마감 제외, 최대 10개
- [x] 스크랩 mock: 검색과 같은 정렬 + 같으면 최근 스크랩 먼저, `policyId` 1~30자 검증
- [x] `npm test`(202개), `npm run build`, `npm run lint`, `tsc` 통과 (2026-11-05)

### 9. 로컬 실서버 연동
> 대기(2026-11-05): 운영 DB 적재 전이고 임베딩 권한이 없음. 로컬 도커 DB(`youthlink-pg`)는 정책·임베딩은 있으나 `region`·지역 뷰·`policy_scrap`·`chat_current_policy`가 없어(ETL 마이그레이션 미적용) 그대로는 못 붙음. 운영 적재가 끝나면 진행
- [ ] `DEV_API_TARGET`으로 로컬 FastAPI에 붙이고 기능별로 mock을 끄며 확인(가이드 PDF는 mock 유지)
- [ ] 세션 · 채팅 · 검색 · 상세 · 스크랩 · 추천 · 요약 화면 확인
- [ ] 백엔드에 "v1.0 반영 완료" 알림 → 과도기 호환 삭제

### 10. k3s 배포·SSE 확인
- [x] 배포 저장소 `apps/front/nginx.conf`의 보안 헤더가 `vercel.json`과 같은지 대조(CSP, Referrer-Policy 등): 5개 모두 같음, 배포용 nginx 이미지로 띄워 `/`·SPA 경로·자산·없는 자산·MSW 워커 응답 모두 5개 헤더 확인
- [x] 배포 저장소 `nginx.conf`에 캐시 정책(`/assets/` 1년 immutable, 그 밖 no-cache)과 `server_tokens off` (배포 저장소 로컬 커밋, push 전)
- [x] HTTPS는 하지 않음(시연용이라 HTTP로 진행, 사용자 결정)
- [ ] Traefik → RAG 경로로 SSE 확인: 뼈대(`CHAT_SKELETON_ENABLED=true`) → 실제 RAG (계약 6.3), 결과를 백엔드에 알림
- [ ] `vercel.json` 삭제 여부 결정
- [ ] `qa/demo-checklist.md` 실서버 열 채우기

### 11. 문서
- [ ] `spec/api-contract.md`(v0.3)에 v1.0으로 대체됐다고 표시, `types.ts` 첫 줄 주석
- [ ] `docs/progress.md`·context-notes의 Spring·Vercel 전제를 FastAPI·k3s로
