# YouthLink Frontend 컨텍스트 노트

작업 중 내린 결정과 그 이유를 시간순으로 기록한다. 상세 근거는 `.omc/specs/deep-interview-youthlink-frontend.md`(스펙)와 `.omc/plans/youthlink-frontend-plan.md`(합의 계획)에 있다.

## 2026-10-17 — 기획 단계 결정 (deep-interview)
- **사용자 식별**: 로그인 없음. 브라우저 단위 익명 UUID를 localStorage에 두고 `X-Client-Id` 헤더로 보낸다. 세션·스크랩은 Spring DB에 저장.
- **채팅 응답**: SSE 스트리밍 + 종료 시 참조 정책 JSON을 카드로 렌더링. POST 본문과 헤더가 필요해 `EventSource` 대신 `fetch` 스트림을 직접 파싱한다.
- **중간시연 실연동 범위**: 세션/프로필, 스트리밍 대화, 정책 검색·상세, 대화 요약/추천. PDF·스크랩은 mock 허용.
- **마감 임박 알림**: push 없이 앱 안에서 D-day 강조와 토스트만.
- **신청 가이드 PDF**: 백엔드가 생성하고, 프론트는 링크 버튼으로 연다(`await` 뒤 `window.open`은 팝업 차단).
- **프로필 입력**: 8항목 모두 필수.
- **배포**: Vercel. 백엔드가 도메인 없는 생 IPv4(http)라 브라우저 직접 호출은 mixed content로 막힌다. 그래서 `vercel.json` rewrites로 `/api`를 프록시한다.
- **API 명세**: 백엔드가 정의할 예정. 프론트가 계약 초안을 먼저 제안하고(옵션 D) MSW로 선행 개발(옵션 A).
- **기술 스택**: Vite + React + TS, React Router, TanStack Query, Zustand, Tailwind, MSW, Vitest.
- **완료 기준**: 핵심 로직 단위 테스트 80%, 360px 반응형, Vercel 실서버 SSE 확인. E2E 자동화는 제외(수동 체크리스트로 대체).

## 2026-10-17 — 저장소 운영
- `docs/`(발표자료, 시안)는 커밋하지 않는다. 저장소 문서는 `spec/`, `qa/`에 둔다.
- 브랜치를 나누지 않고 `main`에서 바로 작업한다. push는 요청할 때만 한다.
- `.omc/`는 로컬 도구 상태라 `.gitignore`에 넣었다.

## 2026-10-17 — Step 0 구성
- **Vite 8 유지**: `@tailwindcss/vite` 4.3, `vitest` 5.0, `msw` 3.0이 모두 vite 8.3.4를 공유하고 ERESOLVE가 없었다. Vite 7로 내리지 않는다.
- **린터**: Vite 템플릿 기본값인 oxlint를 쓴다(계획 초안의 ESLint/Prettier 대신).
- **Tailwind**: v4 방식(`@tailwindcss/vite` 플러그인 + CSS `@import 'tailwindcss'`). 빌드 시에만 쓰므로 devDependencies에 둔다. 별도 `tailwind.config` 없음.
- **환경변수**: `VITE_API_BASE`(기본 `/api`), `VITE_MOCK_FEATURES`(기능 단위 mock), `DEV_API_TARGET`(개발 프록시 대상). 각자 `.env.example`을 `.env.local`로 복사해 쓴다.
- **`DEV_API_TARGET`에 `VITE_` 접두사를 붙이지 않는다**: 계획에는 `VITE_DEV_API_TARGET`이었으나 리뷰에서 바꿨다. `VITE_` 변수는 개발 중 `import.meta.env`에 노출되고, 코드가 `import.meta.env`를 통째로 참조하면 번들에도 들어갈 수 있다. `loadEnv(mode, cwd, '')`는 접두사 없는 변수도 읽는다.
- **개발 프록시**: `DEV_API_TARGET`이 없으면 프록시를 설정하지 않는다(mock만으로 개발 가능). `.env.example`에서는 이 줄을 주석으로 둔다. 플레이스홀더가 그대로 복사되면 프록시가 잘못된 주소로 켜지기 때문이다.
- **커버리지 임계값의 한계**: include 대상 파일이 아직 없으면 0/0으로 통과한다. Step 7에서 6개 파일이 리포트에 모두 나오는지 직접 확인한다.
- **테스트 구성**: `vitest.config.ts`를 Vite 설정과 분리했다(Tailwind 플러그인이 테스트에 필요 없음). 기본 환경은 jsdom. 커버리지 대상은 계획 AC-20의 6개 파일로 한정하고 lines 80%를 임계값으로 강제한다.
- **스모크 테스트**: `App.test.tsx` 1개로 jsdom, Testing Library, jest-dom 연결을 확인한다.

## 2026-10-17 — API 계약 초안 v0.2
- **멱등 재시도**: `sessionId + clientMessageId` 단위로 처리한다. 상태별 서버 동작(답변만 재생성 / 409 생성 중 / 완료 답변 재전송 / 본문이 다르면 409)을 계약 §5.3 표로 확정했다.
- **연결 끊김**: 서버도 생성을 취소하고 미완성 답변은 저장하지 않는다. 프론트는 끊은 뒤 메시지 이력을 다시 조회한다.
- **`Message` 타입**: `policies`는 계획 초안의 선택 필드(`policies?`) 대신 계약서 기준 `PolicySummary[] | null`로 통일한다. user 메시지에 `clientMessageId`를 추가해 낙관적으로 붙인 말풍선과 서버 이력을 맞춘다.
- **남용 방지**: 익명 ID와 공개 IP 구조라 LLM 엔드포인트가 남용될 수 있다. 백엔드에 IP·clientId 단위 rate limit(429)을 요청했다(R8).
- **민감정보**: 프로필의 장애·수급 여부가 PDF에 들어갈 수 있어 presigned URL 만료를 10분 이하로 요청했다(R9).
- **XSS 원칙**: `X-Client-Id`가 localStorage에 있고 답변은 LLM이 생성한 마크다운이다. `react-markdown`에 `rehype-raw`를 쓰지 않고 `dangerouslySetInnerHTML`도 쓰지 않는다.
- **오류 응답**: JSON 오류 형식을 따르지 않는 응답(Spring 기본 오류, Vercel 502·504 HTML)이 올 수 있다. `apiFetch`는 `content-type`을 보고 JSON이 아니면 상태 코드만으로 처리한다.

## 2026-10-17 — Step 2 API 연동 레이어
- **MSW 3 옵션 이름**: 설치된 msw 3.0.3은 `onUnhandledRequest` 대신 `onUnhandledFrame`을 쓴다. 계획 문서의 `onUnhandledRequest: 'bypass'`는 `onUnhandledFrame: 'bypass'`로 구현했다.
- **`VITE_API_BASE`는 `||`로 기본값 처리**: 빈 문자열이면 `/api`를 쓴다(계획의 `??`는 빈 값일 때 base가 `''`가 된다). 호출 시점에 읽으므로 `vi.stubEnv`로 테스트할 수 있다.
- **`apiRequest` / `apiFetch` 분리**: `apiRequest`는 헤더·네트워크 오류·비2xx를 처리해 `Response`를 돌려주고, `streamChat`이 이것을 재사용한다. `apiFetch`는 그 위에서 JSON을 해석한다. 성공 응답이 JSON이 아니면 `UNEXPECTED_RESPONSE`, 네트워크 실패는 `status 0 NETWORK_ERROR`, 사용자 중단은 AbortError를 그대로 던진다.
- **UUID 폴백(`shared/lib/uuid.ts`)**: `crypto.randomUUID`는 보안 컨텍스트에서만 있다. 휴대폰으로 `http://192.168.x.x:5173`에 접속해 반응형을 확인할 때 깨지지 않도록 `getRandomValues` 폴백을 둔다. 저장된 ID가 UUID 형식이 아니면 새로 만든다(서버가 400을 주면 앱이 계속 실패하므로).
- **SSE `error` 이벤트는 throw하지 않고 yield**: `ChatStreamEvent` 유니온에 담아 훅이 처리한다. 반면 `policies`·`done` 등 JSON이 깨진 경우는 `ApiError(INVALID_STREAM_DATA)`로 던진다. `token`만 원문 폴백이 있다.
- **청크 끝 `\r` 보류**: `\r`과 `\n`이 서로 다른 청크로 오면 빈 줄로 오인할 수 있어 마지막 `\r`은 다음 청크까지 보류한다.
- **엔드포인트 파일은 mock 기능 키에 맞춤**: `sessions`, `summary`(요약 + 추천), `policies`, `guides`, `scraps`. 채팅은 `sse.ts`의 `streamChat`.
- **mock은 메모리 저장소 + X-Client-Id별 소유권**: 새로고침하면 초기화된다. ID 초기화(Step 3) 후 이전 세션이 안 보이는 것도 mock에서 재현된다.
- **기능 단위 mock의 관대함**: chat·summary·guides mock은 mock 저장소에 없는 세션(실서버가 만든 세션)에도 응답한다. 반면 scraps mock은 mock 정책 ID만 알 수 있어 실서버 정책을 스크랩하면 404다. **정책을 실서버로 받으면 스크랩도 실서버를 써야 한다** — 계획의 기본값 `VITE_MOCK_FEATURES=guides,scraps`와 충돌하므로 Go/No-go 때 확인한다.
- **mock 실패 시나리오**: chat 요청 본문에 `__fail: 'error' | 'eof'`를 넣으면 3번째 토큰에서 error 이벤트 또는 done 없는 종료를 재현한다.
- **mock 가이드 PDF**: 핸들러에서 ASCII PDF를 만들어 blob URL로 돌려준다(Helvetica는 한글을 못 그림).
- **번들 확인**: `VITE_MOCK_FEATURES`가 비면 빌드에 MSW가 없고(모듈 17개), 켜면 `browser-*.js`(약 400kB) 별도 청크로만 나온다.
- **커버리지 텍스트 리포트는 100%인 파일을 표에서 생략한다**: Step 2 기준 `clientId.ts`는 표에 안 보이지만 `coverage/coverage-final.json`에는 18/18로 있다. Step 7에서 6개 파일 확인은 json으로 한다.
- **리뷰 반영(코드·보안 리뷰 모두 APPROVE)**
  - SSE 이벤트·줄 하나가 1MB(`MAX_SSE_EVENT_BYTES`)를 넘으면 `STREAM_TOO_LARGE`로 끊는다(오작동 서버에 의한 탭 OOM 방지).
  - `policies`는 배열, `done`은 `messageId` 문자열, `error`는 `code`·`message` 문자열인지 검사하고 아니면 `INVALID_STREAM_DATA`. TypeError가 UI의 ApiError 처리를 우회하지 않게 한다.
  - `apiFetch`에서 JSON 본문이 깨지면 SyntaxError 대신 `UNEXPECTED_RESPONSE`.
  - chat mock에 계약 §5.3 멱등 규칙 전부 구현(완료 답변 재전송, `409 STREAM_IN_PROGRESS`, `409 IDEMPOTENCY_CONFLICT`). Step 4 재시도 테스트를 mock으로 할 수 있다.
  - **반영하지 않은 것**: 프로덕션에서 mock을 막는 `import.meta.env.DEV` 조건 — 계획상 시연 빌드에서 `guides,scraps` mock을 켤 수 있어야 한다. 대신 Vercel 환경변수 `VITE_MOCK_FEATURES` 값을 배포 전에 확인한다. 여러 탭 첫 실행 시 ID 경합, 429 `Retry-After` 미사용, `mockServiceWorker.js`가 항상 dist에 포함되는 점은 시연 범위에서 수용한다.
  - **Step 4·6에서 지킬 것**: 서버 `message`는 텍스트로만 렌더링한다(마크다운·HTML 금지). `pdfUrl`은 `href`에 넣기 전 프로토콜이 `https:`(개발은 `blob:`)인지 확인한다.
- **브라우저 확인 미완료**: Playwright 브리지 확장이 연결되지 않아 Service Worker 경유 스트리밍은 육안으로 확인하지 못했다. 개발 서버가 `mockServiceWorker.js`(3.0.3)를 200으로 주는 것까지만 확인했다.

## 2026-10-17 — Step 3 앱 셸 + 세션
- **UI 스토어 범위 축소**: 계획의 검색 모달·상세 policyId 상태는 쓰는 곳이 생기는 Step 5에서 추가한다. 지금은 드로어와 새 채팅 모달만 둔다. 정책 검색 버튼은 그때까지 비활성.
- **새 채팅 모달을 열면 드로어를 닫는다**(`openNewChat`). 다이얼로그를 겹치지 않게 해 포커스 트랩을 하나로 유지한다.
- **ID 초기화는 `clear()` 대신 세션 쿼리 제거 + `resetQueries()`**: `clear()`는 캐시만 비워서, 구독 중인 사이드바 목록이 다시 렌더링되기 전까지 이전 ID의 대화를 계속 보여 줬다(라우트 이동으로 우연히 다시 그려질 때만 갱신됨). 떠나는 대화 화면의 `['session'|'messages', id]`는 `removeQueries`로 버린다. 남겨 두면 새 ID로 다시 조회해 404가 난다. 나머지는 `resetQueries()`로 초기화하고 활성 목록은 새 ID로 다시 받는다. Step 4·6에서 세션에 묶인 쿼리 키가 늘면 `isSessionScoped`(queries.ts)에 추가한다.
- **세션 생성 응답 경합**: 생성 요청 중에 ID를 초기화하면 이전 ID의 응답을 캐시에 넣지 않는다(`onMutate`에서 clientId를 기억해 비교).
- **생성 직후 메시지 캐시를 `[]`로 채운다**: 첫 GET과 Step 4의 send(`cancelQueries`)가 겹쳐 data가 비는 상황을 막는다.
- **ChatPage는 `key={sessionId}`로 재마운트**: 같은 라우트에서 세션을 바꿀 때 Step 4의 스트리밍 draft·status가 이전 세션에서 넘어오지 않게 한다. 언마운트 cleanup 하나로 abort를 처리할 수 있다.
- **sessionId 형식 검사**: 서버 ID 형식이 미정이라 `^[A-Za-z0-9_-]{1,64}$`로만 검사한다. `..` 같은 값이 `/sessions/{id}` API 경로를 바꾸지 못하게 한다. 형식이 다르면 404와 같이 처리한다. 서버 ID 형식이 정해지면 맞춘다.
- **4xx는 재시도하지 않는다**(`queryClient.ts`): 404면 바로 처음 화면으로 보내야 한다.
- **포커스 트랩은 document에서 듣고 스택으로 맨 위만 처리**: 제출 중 버튼이 비활성화되면 포커스가 body로 빠져 패널에 단 리스너가 ESC·Tab을 받지 못했다. 드로어 안 확인 다이얼로그처럼 겹치면 맨 위 다이얼로그만 반응한다.
- **드로어 닫기는 `location.key` 기준**: 지금 보고 있는 화면의 링크를 눌러도 닫히게 한다(pathname은 바뀌지 않음).
- **사이드바는 두 번 렌더링한다**(md 이상 aside, 미만 드로어). CSS로만 전환해 깜빡임이 없다. 쿼리는 공유된다.
- **로고**: `YouthLink_Logo.png`는 실제로 JPEG이고 위아래 여백이 크며 배경이 완전한 흰색이 아니다. `object-cover`로 글자 부분만 보이게 잘랐다. 옅은 배경 상자가 남아 있어 투명 배경 PNG로 교체가 필요하다(`mix-blend-multiply`는 효과 없음).
- **테스트 헬퍼 `src/test/renderApp.tsx`**: 앱과 같은 `routes`·`createQueryClient`로 메모리 라우터를 만들고, MSW 핸들러를 jsdom에서 node 서버로 돌린다. 테스트마다 clientId를 초기화해 mock 저장소를 분리한다.
- **리뷰(코드·보안·아키텍트 모두 APPROVE) 중 미반영**
  - 다른 탭에서 ID를 초기화해도 이 탭 목록은 그대로다(`storage` 이벤트 동기화 없음). 다음 요청은 새 ID를 쓰므로 서버 데이터가 섞이지는 않는다.
  - 연소득 상한 없음. 업무 상한이 정해지면 넣는다. 서버도 enum·범위를 재검증해야 한다.
  - 생성 중 모달을 닫으면 세션은 만들어지고 이동은 하지 않는다(목록에는 나타남).
  - 라우트 `errorElement` 없음(Step 7 품질 단계에서 검토).
  - 드로어를 연 채 md 이상으로 넓히면 드로어가 남는다.
- **백엔드 확인 요청**: `GET /sessions`가 X-Client-Id마다 다르므로 `Cache-Control: no-store` 또는 `Vary: X-Client-Id`를 보내야 한다(초기화 전 목록이 캐시로 다시 보이지 않게).

## 2026-10-18 — Step 4 챗봇 대화
- **이력을 받기 전에는 보내지 않는다**(`send`가 메시지 쿼리 status가 `success`인지 확인). 보내기 직전의 `cancelQueries`가 첫 조회를 취소하면 data가 undefined로 돌아가고, 낙관적 추가가 `[질문]`만 남긴다. 이력이 사라지고 `staleTime: Infinity`라 다시 받지도 않는다. 이력 조회가 실패한 상태도 같은 이유로 막는다.
- **done이면 invalidate하지 않고 받은 답변을 그대로 붙인다**: 서버 저장이 늦으면 다시 조회한 이력에 답변이 빠질 수 있다. 중단·언마운트일 때만 invalidate한다(서버는 사용자 메시지만 저장, 계약 §5.3).
- **재시도는 `lastRequestRef`의 같은 요청(clientMessageId·본문)을 다시 보낸다**: 사용자 말풍선은 다시 붙이지 않는다. 완료된 답변을 재전송받아도 `appendMessage`가 id로 중복을 막는다.
- **토큰은 rAF로 묶어 렌더링한다**: ref에 모으고 프레임마다 한 번 setState. 이전 답변 `AssistantMessage`는 memo해서 프레임마다 마크다운을 다시 파싱하지 않는다.
- **답변 하나는 `MAX_DRAFT_CHARS`(20만 자)까지**: 넘으면 `STREAM_TOO_LARGE` 오류. 이벤트 하나 상한(1MB)은 sse.ts.
- **`policies` 이벤트는 원소 필드 타입까지 검사한다**: 원소가 null이거나 applyEnd가 숫자면 카드 렌더링 중 TypeError로 채팅 화면이 깨진다. 모르는 region·category 코드는 코드 그대로 표시한다.
- **마크다운**: raw HTML은 렌더링하지 않고(rehype-raw 금지) **이미지도 막는다**(`disallowedElements={['img']}`). 이미지 URL은 클릭 없이 요청되어 대화·프로필 유출 통로가 된다. 링크는 새 탭 + `noopener noreferrer`.
- **입력창**: 답변을 받는 동안에도 textarea는 열어 두고 전송만 막는다(다음 질문을 적어 둘 수 있게). Enter 전송, Shift+Enter 줄바꿈. 한글 조합 중 Enter는 `isComposing`과 `keyCode === 229`(Safari)로 걸러 낸다. 보내기를 더블클릭하면 두 번째 클릭이 같은 자리의 중단 버튼에 맞으므로 `event.detail > 1` 클릭은 무시한다(브라우저마다 detail 집계가 달라 완벽하지 않음).
- **접근성**: `role="log"`는 처음부터 렌더링하고(내용과 동시에 생기면 첫 메시지가 안 읽힘) 받는 동안 `aria-busy`를 log에 둔다.
- **QuickActions는 mutation**: 누를 때마다 최신으로 다시 받는다. 대화 요약은 메시지가 없으면 비활성. 네트워크 오류의 영문 메시지는 한국어 기본 문구로 바꾼다. 신청 가이드 PDF는 Step 6.
- **D-day는 KST 기준 날짜 차이**: 7일 이하 강조, 지나면 '마감', 마감일 없으면 '상시'.
- **테스트에서 오래 붙잡힌 MSW 응답을 피한다**: MSW 3의 node 가로채기에서 수백 ms 지연된 응답(summary mock 600ms, `setTimeout` 지연 핸들러)이 실제 네트워크 오류로 끝나는 경우가 있었다. 브라우저에서는 재현되지 않는다. 해당 테스트는 바로 응답하는 핸들러나 직접 풀어 주는 Promise 게이트로 바꿨다. 근본 원인(MSW 문제인지, 이전 테스트의 끝나지 않은 스트림 때문인지)은 확인하지 못했다.
- **리뷰(보안·아키텍트·코드 모두 REQUEST CHANGES → 반영) 중 미반영**
  - 실패한 질문을 두고 새 질문을 보내면 실패한 질문은 답 없이 남는다(수용).
  - 중단 직후 다시 보내면 실서버가 끊김을 늦게 감지해 `409 STREAM_IN_PROGRESS`가 날 수 있다. 다시 시도로 해결된다.
  - abort 뒤 refetch로 마지막 사용자 메시지 객체가 바뀌면 위로 올려 둔 스크롤도 맨 아래로 내려간다. QuickActions 패널이 열려 대화 영역이 줄어도 스크롤을 보정하지 않는다.
  - 달력에 없는 날짜(`2026-02-30`)는 다음 달로 넘겨 계산하고, 모집 시작 전 정책도 마감 기준 D-n을 보여 준다('모집 예정' 표시는 제품 결정).
  - 번들 567kB(react-markdown 포함) — 코드 분할은 Step 7.
- **백엔드 확인 요청**: chat·summary·recommendations에 사용자별 rate limit, 응답에 CSP 헤더(배포 시 Vercel 설정 포함), `GET /messages`가 assistant 메시지의 `policies`를 함께 돌려줘야 한다(새로고침 뒤 카드 유지).

## 2026-10-18 — Step 5 정책 검색·상세
- **카테고리 칩은 계약 enum을 따른다**(전체/일자리/주거/교육/금융/복지). 시안(docs/2.png)은 '취업'이 있고 '금융'이 없지만, 세션 카테고리·`GET /policies?category`와 같은 코드를 써야 조회가 맞는다. 계약 합의 때 시안 쪽을 바꿀지 확인한다.
- **채팅 화면에서 열면 그 대화의 카테고리·지역을 미리 고른다**(시안). 레이아웃에서 `useParams`로 sessionId를 읽고 캐시의 세션을 쓴다(따로 조회하지 않음). 열자마자 자동 검색하지는 않는다(계획: 제출 시 조회).
- **제출한 조건만 쿼리 키로 쓴다**: 입력 중에는 요청하지 않는다. 검색 전에는 `skipToken`. 조건이 같으면 키가 같아 다시 조회되지 않으므로 `refetch()`를 직접 부른다. 조건을 바꿔 다시 받는 동안 `keepPreviousData`로 이전 결과를 흐리게 두고 상태 문구에 '검색하는 중…'을 보인다.
- **`role="status"`는 처음부터 렌더링**하고 문구만 바꾼다(라이브 영역이 내용과 함께 생기면 안 읽힘).
- **페이지 이동 없음**: 첫 페이지(mock 기본 20건)만 보여 주고, 더 있으면 "N건 중 M건, 조건을 좁혀 보세요"라고 안내한다.
- **모달을 닫으면 검색어·결과를 버린다**(닫히면 언마운트). 다시 열면 초기 조건으로 시작.
- **상세는 UI 스토어의 `detailPolicyId` 하나로 연다**: 답변·추천·검색 결과 카드 모두 같은 다이얼로그. 검색 위에 겹치면 포커스 트랩 스택으로 ESC는 상세만 닫고, 포커스는 누른 '상세보기'로 돌아간다. 상세 딥링크(`?policy=id`)와 뒤로가기로 모달만 닫기는 범위 밖(필요하면 Step 7 이후).
- **화면을 옮기면 드로어·검색·상세를 모두 닫는다**(`closeOverlays`, `location.key` 기준). 뒤로가기로 다른 대화로 가면서 이전 대화 기준의 검색이 남지 않게 한다.
- **모바일 상세는 풀스크린 시트**(`Dialog placement="sheet"`): 배경을 눌러 닫을 수 없어 헤더(제목·닫기)를 sticky로 고정했다. 검색 모달은 가운데 모달 그대로(90dvh 스크롤).
- **원문 링크는 `toSafeUrl`**(shared/lib): http·https만, 사용자 정보가 든 주소(`https://정상@다른도메인`)는 거부. 공공기관 원문에 http가 있을 수 있어 http도 허용한다(Step 6 pdfUrl은 http를 막고 https와 mock blob만 — Step 6 항목 참고). 서버 텍스트는 그대로 텍스트로만 렌더링.
- **`getPolicy`는 `.`·`..`·빈 id를 요청 없이 404로 거부**: `encodeURIComponent`가 점 세그먼트를 그대로 두어 fetch가 경로를 `/api/`로 정규화한다.
- **표시 규칙 공용화**(`features/policy/model/labels.ts`): 지역(NATIONWIDE→전국, 모르는 코드는 그대로), 분류, D-day 색(임박 빨강·마감 흐림). D-day 글자는 줄바꿈하지 않는다(360에서 'D-'/'3'으로 갈라졌음).
- **테스트 메모**: 첫 실행에서 첫 테스트가 5초 타임아웃으로 실패했는데, 기록된 소요 시간이 약 64분이라 실행 중 기기 일시정지로 보인다. 다시 돌린 전체 실행은 매번 통과했다.
- **리뷰(아키텍트·보안·코드 모두 APPROVE) 중 미반영**: 상세 딥링크와 뒤로가기 연동, 미리 선택이 마운트 시점 캐시에 의존(세션을 받기 전에 열면 '전체'), 풀스크린 시트의 safe-area 여백(실기기 확인 필요).
- **백엔드 확인 요청**: 키워드 길이와 category·region enum 서버 검증, `/policies` rate limit, 정책 id 형식.

## 2026-10-18 — Step 6 신청 가이드 PDF + 스크랩
- **가이드는 빠른 실행 패널 안에서 만든다**(`GuideMaker`): 대상은 정책을 참조한 마지막 답변의 policies(`ChatPage.lastReferencedPolicies`). 가장 최근 답변에 정책이 없으면 그 전 답변의 정책을 쓴다(일부러 정한 동작: 후속 질문 답변에 카드가 없어도 가이드를 만들 수 있게). 1개면 미리 고르기만 하고 생성은 버튼을 눌러야 한다(누르자마자 만들면 LLM 호출이 의도 없이 나감). 대상이 없으면 안내 문구.
- **생성 결과는 채팅 화면(QuickActions)이 갖는다**(`useCreateGuide`): 패널을 닫거나 다른 패널로 바꾸거나 새 답변이 와도 받은 링크가 남는다. 10분짜리 링크를 다시 받으려고 rate limit 대상인 생성(R8)을 또 부르지 않게 한다. 대상 정책이 바뀌면 사라진 선택만 버린다(재마운트하지 않음).
- **만료되면 링크를 거둔다**: `expiresAt`까지 타이머를 걸고, 지나면 '만료됐어요' 문구와 '다시 만들기'만 남긴다(만료 링크를 누르면 S3 AccessDenied XML이 뜨고, 공유되는 것도 막음). 시각 표시는 `hourCycle: 'h23'`(자정이 '24:10'으로 보이는 엔진이 있음).
- **가이드 접근성**: `role="status"`는 처음부터 두고 문구만 바꾼다(Step 5 규칙). 완료되면 'PDF 열기'로, '다시 만들기'를 누르면 '가이드 만들기'로 포커스를 옮긴다(누른 버튼이 사라지므로).
- **AC-14 링크 버튼**: 완료되면 `<a target="_blank" rel="noopener noreferrer">PDF 열기</a>`. `await` 뒤 `window.open`은 쓰지 않는다(팝업 차단). 만료 시각(`expiresAt`)을 KST 'HH:MM'으로 보여 주고, 만료되면 '다시 만들기'로 같은 요청을 다시 보낸다(계약 §4.4).
- **pdfUrl 검사는 `toSafePdfUrl`**: https, 또는 **mock을 켠 빌드에서만** 이 페이지와 같은 출처의 `blob:`을 허용한다. mock은 핸들러(브라우저 MSW는 페이지에서 실행)가 만든 blob URL을 돌려주고, 시연 빌드도 `VITE_MOCK_FEATURES=guides`일 수 있어 개발 모드만으로 묶을 수는 없다. 실서버 전용 빌드에서 blob을 막아, 나중에 페이지가 blob을 만드는 기능이 생겨도 서버 응답으로 그 blob을 열 수 없게 한다. 원문 링크(`toSafeUrl`)와 달리 http는 막는다(presigned URL에 민감정보 PDF, R9). 버킷 호스트 허용 목록은 버킷 도메인이 정해지면 검토.
- **가이드 실패는 토스트**(계획). 서버 메시지(ApiError)를 그대로, 그 밖은 기본 문구. 폼은 남겨 다시 시도할 수 있다.
- **스크랩 토글은 낙관적 업데이트**(`useToggleScrap(policy)`): `onMutate`에서 목록을 바로 바꾸고, 실패하면 **그 정책만** 되돌리고 토스트(목록 스냅샷 전체를 되돌리면 그사이 다른 정책에 한 변경까지 지움). 캐시에는 상세를 넘겨도 요약 필드만 넣는다. 같은 정책은 mutation `scope`(`scrap:<id>`)로 차례대로 보낸다(POST·DELETE가 뒤바뀐 순서로 서버에 닿아 마지막 의도와 다른 상태가 남는 것 방지). 연달아 누르면 마지막 요청이 끝났을 때만 invalidate한다(`isMutating > 1`이면 생략, 깜빡임 방지). 목록을 한 번도 받지 못했으면 토글을 막고, 다시 받다 실패한 경우에는 이전 목록 기준으로 쓴다(사이드바도 이전 목록을 유지).
- **스크랩 정렬**: 진행 중(마감 임박 순) → 상시 → 마감. 클라이언트 낙관적 정렬과 mock이 같은 규칙. 계약 §4.5의 '마감 임박 순'을 이렇게 해석했다(백엔드 확인 필요).
- **스크랩 여부는 `useIsScrapped`의 `select`**: 카드마다 목록 쿼리를 구독하지만 요청은 하나다.
- **스크랩 토글 위치**: 모든 정책 카드(답변·추천·검색 결과) 하단과 상세 헤더. 버튼 이름은 '스크랩', 상태는 `aria-pressed`.
- **사이드바 '스크랩' 섹션**: 최근 대화 아래, 같은 스크롤 영역. D-7 이하(D-Day 포함)는 빨간 배지, 마감은 흐리게. 누르면 상세를 열고, 모바일 드로어는 닫는다(`openPolicyDetail`이 드로어도 닫음).
- **진입 시 임박 안내**(`useUrgentScrapToast`, AppLayout에서 한 번): 처음 받은 스크랩 목록으로만 판단하고(이후 임박 정책을 스크랩해도 다시 띄우지 않음), sessionStorage `youthlink.urgentScrapToast.<익명ID>`로 같은 탭 새로고침 때 중복을 막는다. ID를 초기화하면 키가 달라 새 ID 기준으로 다시 판단한다. 저장소가 막혀 있으면 ref로 이번 화면에서만 한 번.
- **브라우저 확인 메모**: mock 저장소는 메모리라 새로고침하면 스크랩이 사라져, 새로고침 뒤 임박 토스트는 브라우저에서 재현할 수 없었다(테스트로 확인). PDF 링크 클릭은 새 탭의 blob 이동이 commit되는 것까지 확인했고, headless Chrome의 PDF 뷰어는 load 이벤트가 오지 않아 화면은 보지 못했다. blob 내용은 `application/pdf`, `%PDF-1.4`로 확인.
- **실서버 정책 + mock 스크랩**(Step 2 메모 해결): 배포 기본값 `guides,scraps`에서 정책은 실서버라 mock 스크랩이 모르는 ID가 온다. mock POST가 모르는 ID를 받으면 MSW `bypass`로 실서버 `GET /policies/{id}`를 조회해 요약으로 저장한다(계약 본문은 그대로). 실서버도 모르면 404 → 토글을 되돌리고 서버 메시지를 토스트로 보여 준다. 개발 서버에서 실서버가 없으면 index.html이 와서 404로 처리되는 것까지 확인했다.
- **스크랩 삭제도 점 세그먼트 id를 거부**(`removeScrap`, Step 5 `getPolicy`와 같은 규칙).
- **사이드바 항목 이름**: '정책명 마감 임박, D-5'처럼 띄워 읽히게 하고, 빨간 배지의 임박 의미를 sr-only 글로도 전한다.
- **드로어에서 상세를 열면** 드로어를 닫고(같은 커밋에서 드로어 정리가 먼저 돌아 포커스가 메뉴 버튼으로 감), 상세를 닫으면 메뉴 버튼으로 포커스가 돌아온다(테스트로 확인).
- **리뷰**: 보안·코드 APPROVE, 아키텍트 REQUEST CHANGES(실서버 정책 + mock 스크랩 HIGH, 같은 정책 연타 순서·가이드 결과 유실·만료 처리 MEDIUM) → 모두 반영. 미반영: 가이드 PDF 버킷 호스트 허용 목록(도메인 미정), 전역 Referrer-Policy·CSP(Step 7 배포), mock blob URL `revokeObjectURL` 안 함(mock 전용 메모리).
- **백엔드 확인 요청**: presigned PDF 응답에 `Cache-Control: no-store`와 `Content-Type: application/pdf`(공용 PC 디스크 캐시에 민감정보 PDF가 남지 않게), 스크랩 목록 정렬 규칙(마감 지난 항목 위치, 같은 마감일의 순서).

## 2026-10-18 — Step 7 반응형·품질·배포 준비
- **범위**: 백엔드 없이 되는 것만 했다. Vercel 프로덕션 배포와 실서버 리허설은 Step 1b(Elastic IP·배포 경로)가 정해진 뒤로 미룬다.
- **로딩 스켈레톤**(`shared/ui/Skeleton`): 회색 줄은 `aria-hidden`, 그 자리에 sr-only 문구('대화를 불러오는 중…' 등 무엇을 기다리는지)를 둔다. **라이브 영역(`role="status"`)으로 두지 않는다**: 문구와 함께 생겼다 사라지는 영역은 Step 5 규칙대로 잘 읽히지 않고, 첫 화면에서는 세 곳(최근 대화·스크랩·대화)이 한꺼번에 알림을 쌓는다. 처음엔 status로 넣었다가 코드 리뷰 지적으로 바꿨다. 로딩 알림이 꼭 필요하면 미리 둔 라이브 영역이나 `aria-busy`로 따로 한다. `motion-reduce`면 깜빡임을 끈다. 검색 모달은 자체 상태 문구(라이브 영역)가 있어 그대로 둔다.
- **새 채팅을 만든 뒤 포커스는 질문 입력창**: 모달을 연 '새 채팅 시작' 버튼이 화면 전환으로 사라져 포커스가 body로 빠졌다(키보드 점검에서 발견). `navigate(..., { state: { focusInput: true } })`로 넘기고 `ChatInput`의 `autoFocus`로 받는다. 사이드바 '새 채팅'으로 연 경우(연 버튼이 남아 다이얼로그가 그쪽으로 포커스를 되돌리려 함)도 입력창이 이기는 것을 테스트로 고정했다. 표시는 `ChatView`가 처음 마운트할 때 한 번만 읽고 기록에서 지운다(`replace`, state null). 남겨 두면 뒤로·앞으로 이동이나 새로고침 때(`history.state`는 새로고침에도 남음) 다시 포커스를 잡아 모바일 키보드가 올라온다. 사이드바에서 기존 대화를 열 때는 옮기지 않는다.
- **`vercel.json`**: SPA fallback(`/(.*)` → `/index.html`)과 보안 헤더만 둔다. Vercel은 정적 파일을 rewrites보다 먼저 찾으므로 `/mockServiceWorker.js`와 `/assets/*`는 fallback에 가로채이지 않는다. `/api` rewrite는 Elastic IP를 받으면 **fallback보다 앞에** 추가한다(없으면 `/api` 요청이 index.html 200을 받아 `client.ts`가 형식 오류로 처리).
- **CSP는 모두 `'self'`**: 빌드 결과에 인라인 스크립트·스타일이 없고(Tailwind는 CSS 파일, React `style` 속성 없음), 답변 마크다운 이미지는 이미 막았다. `object-src 'none'`이어도 mock blob PDF가 PDF 뷰어로 열리는 것을 창 있는 Chromium으로 확인했다. 대안 ①(sslip.io 절대 주소)로 가면 `connect-src`에 그 출처를 더해야 한다.
- **`Referrer-Policy: same-origin`**: 경로에 세션 ID(`/chat/:id`)가 있어 다른 출처(정책 원문 사이트, S3)로는 리퍼러를 보내지 않는다. 링크의 `noreferrer`와 겹치지만 전역 기본값으로 둔다.
- **검증 방법**: Vercel CLI 없이 `vercel.json`의 헤더와 fallback을 흉내 낸 정적 서버로 `VITE_MOCK_FEATURES=all` 빌드를 띄워 Playwright로 확인했다(CSP 위반 0, 360/768/1440 가로 스크롤 없음, 키보드만으로 시연 흐름).
- **시간에 따라 깨지던 테스트**: 가이드 테스트가 만료 시각을 오늘 18:10으로 고정해 그 뒤로는 링크가 '만료'로 보여 실패했다. 2099년으로 옮겼다.
- **커버리지**: 텍스트 표는 100%인 파일(`clientId.ts`, `dday.ts`)을 생략한다. json-summary로 6개 파일이 모두 들어 있는 것을 확인했다(라인 99.57%).
- **알려진 문제 — mock 새로고침**: 같은 탭에서 새로고침하고 약 40초 뒤 mock이 끊기고 `/api`가 실서버로 나간 경우가 있었다(10회 중 2회, 헤더 유무와의 차이는 통계적으로 의미 없음). 이전 페이지의 `CLIENT_CLOSE`에서 워커가 등록을 해제하는 경쟁 조건 뒤, 페이지를 제어하던 워커가 유휴 종료되고 재시작하며 메모리의 활성 클라이언트 목록을 잃는 것으로 추정(아키텍트 분석), 원인 미확정. msw 3.0.3이 최신이라 올려서 고칠 수 없고 워커 파일은 `msw init`이 덮어쓰므로 고치지 않았다. 시연에서는 새로고침 대신 새 탭(`qa/demo-checklist.md` §4).
- **번들 크기**: 메인 청크 585KB(gzip 182KB)로 Vite 500KB 경고. 시연 범위에서는 두고, 필요하면 마크다운 렌더러를 동적 import로 나눈다.
- **리뷰**: 아키텍트·보안·코드 모두 APPROVE. 반영: 스켈레톤 라이브 영역 제거(코드 MEDIUM), `focusInput` 한 번 쓰고 지우기·사이드바 경로 테스트(코드 LOW), mock 끊김 설명을 워커 유휴 종료 원리로 고치고 헤더 상관 삭제(아키텍트 MEDIUM), 시연 전 점검에 대안 ①의 `connect-src`·프로덕션 주소에서 CSP 확인·HSTS·브라우저별 blob PDF 확인 추가.
- **미반영**: SPA fallback을 `/((?!api/|assets/).*)`로 좁히기(실제 Vercel에서 검증할 수 없어 보류, `/api` rewrite를 넣을 때 함께 판단), 워커 시작 전 남은 등록 해제(효과 미검증), `Cross-Origin-Opener-Policy`·`require-trusted-types-for`(시연 뒤 Report-Only로 시험), S3 호스트 허용 목록·PDF `no-store`(Step 6에서 이월).

## 2026-11-05 — v1.0 계약 연동 계획
- **기준 문서가 바뀌었다**: 백엔드가 `YouthLink_RAG/docs/api-contract.md` v1.0을 단일 계약으로 확정했다. 프론트 초안 `spec/api-contract.md`(v0.3)는 더 이상 기준이 아니다. 백엔드는 Spring이 아니라 FastAPI다.
- **배포는 Vercel이 아니라 k3s**: 배포 저장소(`YouthLink_Deploy`)에서 Traefik Ingress가 `/api/*`는 RAG(FastAPI), `/*`는 프론트(nginx + 빌드 결과)로 보낸다. 같은 출처라 상대 경로 `/api`, CSP `connect-src 'self'`를 그대로 쓴다. 보안 헤더는 배포 저장소의 `apps/front/nginx.conf`가 맡는다. 그래서 계약 6.2의 `X-Origin-Secret`(Vercel이 헤더를 붙이는지) 확인은 필요 없고, 대안 ①(sslip.io 직접 연결)도 해당 없다.
- **순서: 타입·mock을 먼저 v1.0으로, 실서버는 그다음**: 서버가 v0.3 요청도 받아 주지만, 응답의 `regionLabel`·`status`를 지금 화면은 쓰지 않아 반만 맞는다. 타입부터 바꾸면 컴파일 오류가 작업 목록이 된다.
- **1단계 범위(바꿈)**: 처음에는 타입 오류를 컴파일만 되게 최소로 막으려 했다. 실제로는 `tsc` 오류가 58개(20개 파일)였고, 대부분이 2~8단계 작업 자체였다(mock 고정 데이터, 지역 선택, 카드 지역 표시, 스크랩 정렬). 최소로 막으려면 옛 `Region` enum을 임시로 되살리는 버릴 코드가 필요해서 그만뒀다. 대신 2~8단계를 작업 트리에서 이어서 하고, 빌드·테스트가 통과한 뒤 파일 묶음별로 커밋을 나눈다(타입+SSE, 지역, 세션, 카드·상세, 채팅, 정렬, mock).
- **지역 목록(2단계)**: `useRegions`는 `staleTime`·`gcTime`을 `Infinity`로 둔다. 사용자마다 같고 데이터 적재 때만 바뀌므로 앱을 쓰는 동안 한 번만 받는다. ID를 초기화할 때 부르는 `resetQueries()`는 이 쿼리도 다시 받지만, 한 번 더 받는 것뿐이라 그대로 둔다. 표시명 규칙은 이렇다. 시군구는 "서울특별시 강남구"로 보이고, 시도 전체 코드는 목록 항목 이름("서울특별시 전체") 대신 시도 이름("서울특별시")만 보인다. 상단 칩처럼 좁은 자리에서 "전체"가 군더더기라서다. 목록에 없거나 아직 못 받았으면 `undefined`를 돌려주고, 부르는 쪽이 코드로 대신 표시한다. mock 기능 키 `regions`는 따로 둔다. 실서버 지역 목록은 다른 기능과 무관하게 먼저 붙일 수 있어서다.
- **세션 생성(3단계)**
  - 지역은 `RegionSelect`(시도 → 시군구)로 고른다. 시도를 바꾸면 시군구를 비운다. "○○ 전체"를 대신 골라 두면 사용자가 모르는 사이 다른 범위로 찾게 되기 때문이다. 시도만 고른 상태는 폼 값에 담지 않고 컴포넌트가 기억한다. 값이 미리 주어지면(6단계 검색 필터에서 세션 지역으로 미리 고르기) 그 코드가 속한 시도를 스스로 찾는다.
  - 폼 검사는 지역 코드 형식(5자리 숫자)만 본다. 목록에 있는 코드인지는 서버가 검사한다(`400 VALIDATION_FAILED`, `details[].field = "profile.region"`). 계약 §2.3의 연소득 상한 1,000,000(만원)을 폼에도 넣었다(전에는 상한이 없었음, Step 3 미반영 항목 해소).
  - 상단 칩은 지역·연령대만 둔다. 지역 목록을 받는 동안에는 지역 칩을 생략한다. 받았는데 목록에 없는 코드면 코드를 그대로 보인다.
  - 제목 갱신은 `done` 때 캐시 제목이 "새 대화"인 경우에만 단건·목록을 다시 받는다. 답변마다 다시 받지 않으려는 것이다. 첫 질문이 중단·실패로 끝나면(서버는 질문을 저장하며 제목을 바꿨을 수 있음) 다음 답변의 `done`까지 "새 대화"로 보일 수 있는데, 그대로 받아들인다.
  - mock 제목 규칙은 공백을 정리한 질문의 앞 30자이고, 넘으면 "…"를 붙인다. 계약의 "30자까지(넘으면 …)"를 이렇게 읽었다.
- **순서를 바꿨다(3단계 확인 중)**: 3단계 화면 테스트는 앱이 떠야 돌릴 수 있다. 그런데 정책 검색 창이 지운 `REGION_LABEL`을 파일을 불러올 때 써서 앱이 뜨지 않았고, mock 정책이 옛 형식이라 엄격해진 카드 검사에 걸렸다. 그래서 순서를 8단계(mock) → 6단계 중 검색 지역 필터 → 4단계 중 카드 태그·제출 서류로 바꿔 먼저 했다. 이후 4·5·6(나머지)·7을 이어 간다.
- **mock 데이터(8단계)**
  - 정책마다 대상 지역 코드(`regionCodes`, 비면 전국)를 mock 안에만 두고, 응답에는 계약대로 `regionLabel` 문구만 보낸다. 문구 규칙은 `regionLabelOf`, 필터 범위는 `matchesRegion`(계약 §2.2)이다.
  - 상시·정보 없음·조기 마감을 화면에서 확인할 수 있게 정책을 더했다. 정보 없음은 `MOCK-PART-1`, 대분류 없음 + 기간이 남은 조기 마감은 `MOCK-ETC-1`이다. "청년도약계좌"는 금융이라 계약 §2.1대로 `WELFARE`이고, id는 `MOCK-WELFARE-3`이다.
  - 기존 테스트가 기대는 id·이름·마감일(`MOCK-HOUSING-1` 5일 뒤, `MOCK-HOUSING-3` 상시, `MOCK-JOB-2` 3일 뒤)은 그대로 두었다. `MOCK-JOB-2`는 시군구 필터 확인용으로 강남구 전용으로 바꿨다.
  - 추천 정렬(진행 중 → 상시 → 예정 → 정보 없음)은 검색 정렬(진행 중 → 예정 → 상시 → 정보 없음 → 마감)과 다르다(계약 §4.2·§4.4). mock은 답변의 첫 카드 분야를 그 답변의 분야로 본다.
  - `byAvailability`는 6단계에서 공용 정렬 함수(`compareByAvailability`)로 옮겼다.
- **정책 카드·상세(4단계)**
  - D-day는 `policyDday(policy)`로 정한다. 날짜만으로는 상시·정보 없음·조기 마감을 구분할 수 없어서다(계약 §3.2). `OPEN`인데 마감일이 없거나 이미 지난 경우는 표시하지 않고 서버 `status`를 믿는다. `UPCOMING`은 "시작 D-n"이고 임박으로 보지 않는다(잠정 결정 그대로). 그래서 임박 배지·토스트는 신청 중인 정책에만 뜬다.
  - 신청기간 문구도 `status`로 정한다. 전에는 마감일이 없으면 모두 "상시 모집"이었는데, v1.0에서는 날짜가 없는 정책 중 일부가 '정보 없음'이라 그렇게 쓰면 틀린 안내가 된다.
  - 404 상세는 오류가 아니라 "찾을 수 없음" 화면으로 보인다. 다시 받아도 결과가 같아 다시 시도는 두지 않는다. 비활성 정책도 채팅 기록 카드에는 남아 있어(계약 §4.4) 누르면 이 화면이 뜬다. 그 밖의 오류는 서버 `message`와 다시 시도를 보여 준다.
  - 카드의 원문 링크는 넣지 않았다(계약은 문구만 정함). 상세의 링크 문구만 "관련 사이트"로 바꿨다.
  - `getDday`는 6단계에서 공용 정렬로 바꾸며 지웠다.
  - 테스트 메모: 3단계 제목 갱신 테스트가 커버리지 계측 중 5초를 넘었다. 8단계에서 mock 답변이 길어졌고(카드 3개, 번호 목록), 답변이 질문을 인용해서다. 질문을 짧게 바꾸고 테스트 제한을 10초로 늘렸다. 전체 커버리지 2회 연속 통과를 확인했다.
- **채팅(5단계)**
  - 번호 배지는 채팅 답변 카드에만 단다(잠정 결정 그대로). 검색·추천·스크랩 카드는 정렬 기준이 달라 번호가 본문과 이어지지 않는다(계약 §5.3 "카드 순서는 질문 관련도 기준이라 검색·스크랩 정렬과 다름").
  - 답변 카드 목록을 `ol`로 바꿨다. 순서가 본문 번호와 같다는 뜻을 화면 읽기 프로그램에도 전하려는 것이다. 보이는 배지 글자는 `aria-hidden`으로 숨겨 번호를 두 번 읽지 않게 한다. Tailwind 기본 스타일이 목록 기호를 없애서 `ol`의 번호와 배지가 겹쳐 보이지 않는다.
  - `policies`가 먼저 와도 카드를 바로 그리는 동작은 기존 draft 렌더링이 이미 했다(본문이 비어도 카드를 그림). 코드는 바꾸지 않았고, 순서가 깨지지 않게 테스트만 더했다.
  - 질문 상한은 입력 그대로에 `maxLength=1000`을 건다. 보낼 때 앞뒤 공백을 지우므로(`useChatStream.send`) 지운 값도 1,000자를 넘지 않는다. 붙여 넣은 글이 잘리면 모를 수 있어 900자부터 글자 수를 보여 주고, 그때 입력창이 `aria-describedby`로 그 글을 가리킨다.
- **정렬(6단계)**
  - 공용 정렬은 `features/policy/model/policyOrder.ts`에 두고 앱(스크랩 낙관적 갱신)과 mock(검색·채팅·스크랩)이 함께 쓴다. 낙관적으로 끼워 넣은 자리가 서버 순서와 같아야 목록을 다시 받을 때 깜빡이지 않아서다.
  - 그룹 안 순서는 진행 중이면 마감 임박, 예정이면 시작 임박, 마감이면 최근 마감 순이다. 날짜가 없으면 뒤로 보낸다. 서버의 마지막 기준인 "최신 정책 먼저"는 카드에 등록 시각이 없어 0을 돌려 원래 순서를 지킨다(안정 정렬).
  - 모르는 `status`는 정보 없음 다음, 마감 앞에 둔다. 신청 가능할지도 모르는 정책을 마감 뒤로 숨기지 않으려는 것이다.
  - 스크랩 시각은 서버(+09:00)와 낙관적 갱신(`toISOString`, Z)의 표기가 달라 글자가 아니라 `Date.parse`로 비교한다.
  - 추천 정렬(§4.2)은 순서가 달라 공용 함수에 넣지 않고 mock `summary.ts`에 그대로 둔다.
  - `getDday`를 지웠다. KST 자정 테스트는 `policyDday` 쪽으로 옮겼다.
  - 검색어 상한은 50자다(계약 §4.4). mock의 검색어 검사(50자 초과 400, 단어별 모두 일치)는 넣지 않았다. 입력이 이미 50자로 막히고, 실서버 연동(9단계)에서 확인한다.
- **오류 표시(7단계)**
  - 요약 패널은 이미 `ApiError.message`를 그대로 보여 주고 있어 코드를 바꾸지 않았다. 429·502·504 JSON 응답과 JSON이 아닌 502(프록시 HTML)를 화면 테스트로 고정했다.
  - mutation은 재시도하지 않는다(TanStack 기본값, `queryClient`는 queries만 재시도 설정). 그래서 429에 `Retry-After`가 와도 자동으로 다시 보내지 않고, 사용자가 다시 누르면 새로 요청한다. 남은 초를 따로 표시하지 않는 이유는 서버 `message`가 이미 안내하기 때문이다.
- **배포 헤더 대조(10단계)**
  - `YouthLink_Deploy/apps/front/nginx.conf`의 헤더 5개(CSP, Referrer-Policy, X-Content-Type-Options, X-Frame-Options, Permissions-Policy)는 `vercel.json`과 글자까지 같다. `always`가 붙어 오류 응답에도 붙는다. `location`에 `add_header`가 없어 server 단 헤더가 그대로 상속된다(location에 하나라도 추가하면 상속이 끊기므로 그때는 5개를 다시 적어야 한다).
  - 배포 이미지(`nginx-unprivileged:1.27-alpine`)에 빌드 결과를 올려 확인했다. `/`, `/chat/abc`(SPA 폴백), 해시 자산, 없는 자산, `mockServiceWorker.js` 모두 200이고 5개 헤더가 붙는다. 없는 자산도 `index.html`(200, text/html)로 가는 것은 Vercel rewrite와 같다.
  - `/api` 응답은 Traefik이 RAG로 바로 보내 nginx를 거치지 않는다. 그래서 SSE 버퍼링 설정은 nginx에 필요 없고, API 응답 헤더는 RAG `SecurityHeadersMiddleware`가 맡는다.
  - Vercel과 다른 점은 세 가지다. ① Ingress가 80(HTTP)만 연다. Vercel의 자동 HTTPS·HSTS가 없고, 배포 저장소에 "이후 과제"로 잡혀 있다. ② `Cache-Control`이 없어 배포 직후 브라우저가 이전 `index.html`을 휴리스틱 캐시로 쓸 수 있다(Vercel은 HTML에 `max-age=0, must-revalidate`). ③ `Server: nginx/1.27.5`로 버전이 드러난다. ②·③은 사용자 승인 뒤 배포 저장소에 넣었다. `map $uri $cache_control`로 `/assets/`만 `public, max-age=31536000, immutable`, 그 밖은 `no-cache`를 server 단 `add_header` 한 줄로 붙인다(location에 넣으면 보안 헤더 상속이 끊김). 없는 자산은 `try_files`가 `/index.html`로 넘겨 `$uri`가 바뀌므로 no-cache가 되어, 잘못된 폴백 HTML이 1년 캐시되지 않는다. 같은 이미지로 띄워 경로별 헤더와 400 오류 페이지의 버전 숨김을 확인했다.
  - **HTTP로 간다(사용자 결정, 2026-11-05)**: 시연용이라 HTTPS를 붙이지 않는다. 그래서 배포 환경에서는 MSW가 켜지지 않는다. 가이드 PDF처럼 실서버에 없는 기능을 mock으로 대신할 수 없으므로 GitHub 변수 `VITE_MOCK_FEATURES`는 비워 두고, 가이드 PDF는 RAG 구현을 기다린다.
  - HTTP에서 영향을 받는 프론트 기능을 확인했다. `createUuid`는 `randomUUID`가 없을 때를 대비한 폴백이 있다. MSW Service Worker는 보안 컨텍스트에서만 등록되므로 HTTP IP 주소에서 `VITE_MOCK_FEATURES`를 켜면 mock이 시작되지 않고 실서버로 요청한다(`main.tsx`가 실패해도 앱은 띄움). 가이드 PDF를 mock으로 두려면 HTTPS가 먼저다.
- **SSE 카드 검사**: `category`·`status`는 문자열이면 모르는 코드여도 받는다. 카드 한 장의 낯선 값 때문에 답변 전체를 `INVALID_STREAM_DATA`로 버리지 않게 하려는 것이다(기존 "모르는 코드는 그대로 표시" 원칙과 같음). 그 밖의 nullable 필드는 문자열이나 null인지 확인한다.
- **잠정 결정(사용자 확인 전)**: `UPCOMING` D-day는 마감 D-day와 구분되게 "시작 D-n"으로 표시한다. 번호 배지는 계약대로 채팅 답변 카드에만 단다(검색·스크랩 카드에는 없음).

## 가정 (백엔드 확인 필요)
- Spring 서버 Elastic IP와 포트 미정 → `vercel.json`에 `/api` rewrite 미작성.
- SSE 이벤트 형식(`token`/`policies`/`done`/`error`, `:ping`)은 프론트 제안안이며 미합의.
