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

## 가정 (백엔드 확인 필요)
- Spring 서버 Elastic IP와 포트 미정 → `vercel.json` 미작성.
- SSE 이벤트 형식(`token`/`policies`/`done`/`error`, `:ping`)은 프론트 제안안이며 미합의.
