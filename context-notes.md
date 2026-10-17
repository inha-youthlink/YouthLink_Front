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

## 가정 (백엔드 확인 필요)
- Spring 서버 Elastic IP와 포트 미정 → `vercel.json` 미작성.
- SSE 이벤트 형식(`token`/`policies`/`done`/`error`, `:ping`)은 프론트 제안안이며 미합의.
