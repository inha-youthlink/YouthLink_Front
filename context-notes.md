# YouthLink Frontend 컨텍스트 노트

지금 코드에 살아 있는 결정과 그 이유만 주제별로 둔다. 바뀐 결정은 고쳐 쓰고, 끝난 작업의 경과는 남기지 않는다(git 기록 참고).

## 전제
- **백엔드**: RAG FastAPI 하나가 공개 API(`/api/*`)를 맡는다. 계약은 `YouthLink_RAG/docs/api-contract.md` v1.0이고 코드 주석의 "계약 §n"은 이 문서의 절이다. 로그인은 없고 브라우저별 익명 UUID(localStorage)를 `X-Client-Id`로 보낸다.
- **배포**: `YouthLink_Deploy`의 k3s. Traefik Ingress가 `/api`는 RAG, `/`는 프론트 nginx(빌드 결과 + `apps/front/nginx.conf`)로 보낸다. 같은 출처라 상대 경로 `/api`, CSP `connect-src 'self'`, CORS 없음으로 동작한다.
- **HTTP로 시연한다(사용자 결정)**: HTTPS·HSTS가 없다. 그래서 배포 환경에서는 MSW Service Worker가 등록되지 않아 mock이 켜지지 않는다(`main.tsx`는 실패해도 앱을 띄움). 배포 빌드의 `VITE_MOCK_FEATURES`는 비워 두고, 실서버에 없는 가이드 PDF는 백엔드 구현을 기다린다. `createUuid`는 `randomUUID`가 없는 비보안 컨텍스트용 폴백이 있다.
- **저장소 운영**: `main`에서 바로 작업하고 push는 요청할 때만 한다. `docs/`(발표자료·시안)는 커밋하지 않는다.

## 환경변수
- `VITE_API_BASE`(기본 `/api`, 빈 값도 `/api`라 `||`로 처리), `VITE_MOCK_FEATURES`(`all` | 쉼표 목록 | 빈 값), `DEV_API_TARGET`(개발 프록시 대상).
- `DEV_API_TARGET`에는 `VITE_` 접두사를 붙이지 않는다. 클라이언트 번들에 들어가지 않게 하려는 것이고, `vite.config.ts`가 `loadEnv(mode, cwd, '')`로 읽는다. 값이 없으면 프록시를 설정하지 않는다(mock만으로 개발).
- `VITE_MOCK_FEATURES`가 비면 빌드에 MSW가 없고, 켜면 별도 청크로만 들어간다.

## API 연동 레이어
- `apiRequest`는 헤더·네트워크 오류·비2xx를 처리해 `Response`를 돌려주고(`streamChat`이 재사용), `apiFetch`가 그 위에서 JSON을 해석한다. 성공인데 JSON이 아니면 `UNEXPECTED_RESPONSE`(개발 서버가 `/api`에 index.html을 200으로 줄 수 있음), 네트워크 실패는 `status 0 NETWORK_ERROR`, 사용자 중단은 AbortError 그대로.
- 오류 본문이 계약 형식(`code`·`message`)이 아니면(프록시의 502·504 HTML 등) 상태 코드별 문구를 쓴다(계약 §1.5). 계약 형식이면 서버 `message`를 그대로 보여 준다(요약 429·502·504 포함, 테스트로 고정).
- 조회(query)는 4xx면 재시도하지 않고(404면 바로 처음 화면으로) 그 밖(5xx·네트워크 오류)은 두 번까지 재시도한다. mutation은 재시도하지 않아 429 `Retry-After`가 와도 자동으로 다시 보내지 않는다.
- SSE: `fetch` 스트림을 직접 파싱한다(POST 본문·헤더가 필요해 `EventSource`를 못 씀). 이벤트 순서는 `policies` → `token` → `done`/`error`.
  - `error` 이벤트는 throw하지 않고 이벤트로 넘겨 훅이 처리한다. `policies`·`done`의 JSON이 깨지거나 모양이 다르면 `INVALID_STREAM_DATA`로 던진다.
  - 카드 검사는 필드 타입까지 본다. `category`·`status`는 문자열이면 모르는 코드여도 받는다(카드 한 장 때문에 답변 전체를 버리지 않게, 모르는 코드는 그대로 표시).
  - 이벤트·줄 하나가 1MB(`MAX_SSE_EVENT_BYTES`)를 넘으면 `STREAM_TOO_LARGE`로 끊는다. 청크 끝의 `\r`은 다음 청크까지 보류한다(`\r\n`이 갈라지면 빈 줄로 오인).
- 경로에 들어가는 id는 `encodeURIComponent`하고, `.`·`..`·빈 id는 요청 없이 404로 거부한다(fetch가 점 세그먼트를 정규화해 다른 경로로 감). 라우트의 sessionId는 `^[A-Za-z0-9_-]{1,64}$`만 받는다.

## 보안
- 답변은 LLM이 만든 마크다운이다. `rehype-raw`·`dangerouslySetInnerHTML`을 쓰지 않고, 이미지도 막는다(`disallowedElements={['img']}`: 클릭 없이 요청돼 대화가 새는 통로). 링크는 새 탭 + `noopener noreferrer`. 서버 `message`는 텍스트로만 렌더링한다.
- 외부 링크는 `toSafeUrl`(http·https만, `user@host` 형태 거부). 가이드 `pdfUrl`은 `toSafePdfUrl`(이 페이지와 같은 출처만, mock을 켠 빌드에서만 같은 출처 `blob:` 허용). 계약 v1.3에서 S3 presigned URL 대신 같은 출처 경로로 바뀌었고, 페이지와 같은 프로토콜이라 http 배포에서도 새로 노출되는 것이 없어 http를 막지 않는다. 다른 출처(외부 https 포함)는 막는다.
- 보안 헤더 5개(CSP 전부 `'self'`, `Referrer-Policy: same-origin`, nosniff, `X-Frame-Options: DENY`, Permissions-Policy)는 배포 저장소 `nginx.conf`가 붙인다. 빌드에 인라인 스크립트·스타일이 없어 `'self'`로 충분하다. `Referrer-Policy`는 경로에 세션 ID가 있어서다.
- `nginx.conf`는 헤더를 모두 server 단에 둔다. `location`에 `add_header`를 하나라도 쓰면 상속이 끊겨 보안 헤더가 빠진다. 캐시는 `map $uri`로 `/assets/`만 1년 immutable, 그 밖(index.html, 없는 자산의 폴백 포함)은 `no-cache`. `server_tokens off`.

## 세션·앱 셸
- 프로필 8항목 모두 필수. 지역은 `RegionSelect`(시도 → 시군구, 시도를 바꾸면 시군구를 비움). 폼은 코드 형식(5자리)만 보고 목록에 있는지는 서버가 검사한다. 연소득 상한 1,000,000(만원).
- 세션에는 분야가 없다(질문마다 서버가 판단). 상단 칩은 지역·연령대. 첫 질문 `done` 뒤 캐시 제목이 "새 대화"일 때만 세션을 다시 받아 제목을 갱신한다.
- 지역 목록(`useRegions`)은 `staleTime`·`gcTime` `Infinity`로 한 번만 받는다. 표시명은 시군구면 "서울특별시 강남구", 시도 전체면 "서울특별시". 못 찾으면 코드 그대로.
- ID 초기화: 세션 쿼리는 `removeQueries`(`isSessionScoped`), 나머지는 `resetQueries()`. `clear()`는 구독 중인 목록을 갱신하지 않아 이전 ID의 대화가 남았다. 세션에 묶인 쿼리 키가 늘면 `isSessionScoped`에 추가한다.
- `ChatPage`는 `key={sessionId}`로 재마운트해 스트리밍 상태가 다른 세션으로 넘어가지 않게 한다. 생성 직후 메시지 캐시를 `[]`로 채운다.
- 포커스 트랩은 document에서 듣고 스택 맨 위 다이얼로그만 반응한다. 새 채팅을 만든 뒤에는 질문 입력창으로 포커스를 옮긴다(`state.focusInput`을 한 번 읽고 지움, 남기면 새로고침·뒤로가기 때 모바일 키보드가 올라옴).
- 화면을 옮기면(`location.key`) 드로어·검색·상세를 모두 닫는다.
- 채팅방 삭제(계약 v1.2): 사이드바 항목마다 휴지통 버튼 → `ConfirmDialog` → `DELETE`. `404`도 지운 것으로 보고 목록에서 뺀다. 보던 대화면 **먼저 처음 화면으로 이동한 뒤** 그 세션의 단건·메시지 캐시를 버린다(반대 순서면 떠나는 화면이 지운 세션을 다시 조회해 "찾을 수 없어" 안내가 뜸). 목록은 다시 받지 않고 캐시에서 뺀다.
- 채팅방 프로필 보기: 헤더 `⋯` 버튼 → 세션 응답 `profile` 8항목을 생성 화면과 같은 한글 이름으로 보여 준다(수정 API 없음). 헤더의 `backdrop-blur`가 `position: fixed`의 기준이 되어 다이얼로그가 헤더 안에 갇히므로, 다이얼로그는 헤더 **밖**에 렌더링한다.

## 채팅
- 이력을 받기 전에는 보내지 않는다. 보내기 전 `cancelQueries`가 첫 조회를 취소하면 이력이 사라지기 때문이다.
- `done`이면 다시 조회하지 않고 받은 답변을 붙인다. 중단·언마운트일 때만 invalidate한다. 재시도는 같은 `clientMessageId`·본문으로 다시 보내고(서버 멱등 처리), 말풍선은 다시 붙이지 않는다.
- 토큰은 rAF로 묶어 렌더링하고, 지난 답변은 memo로 다시 파싱하지 않는다. 답변 하나는 20만 자(`MAX_DRAFT_CHARS`)까지.
- 답변 카드는 `ol`에 배열 위치 + 1 번호 배지(본문 번호와 같음, 계약 §5.3). 배지 글자는 `aria-hidden`. 검색·추천·스크랩 카드에는 번호를 달지 않는다(정렬 기준이 달라 본문과 안 이어짐).
- 질문은 1,000자(`maxLength`), 900자부터 글자 수를 보여 준다. 답변 중에도 입력창은 열어 두고 전송만 막는다. 한글 조합 중 Enter는 `isComposing`·`keyCode 229`로 거른다.
- `role="log"`·`role="status"` 같은 라이브 영역은 처음부터 렌더링하고 내용만 바꾼다(내용과 함께 생기면 안 읽힘). 로딩 스켈레톤은 라이브 영역이 아니다(sr-only 문구만).

## 디자인 테마 (2026-11-15)
- 하늘색 + 둥근 챗봇 톤. 색은 `src/index.css`의 `brand-50~900` 토큰 하나로 모은다(sky 계열, 600 이상은 흰 글자 대비 4.5:1 이상). 새 UI는 `blue-*` 대신 `brand-*`를 쓴다. 의미 색(빨강 임박·오류)과 글자 slate는 그대로.
- 글꼴: LINE Seed Sans KR(`@kfonts/line-seed-sans-kr@0.1.0`, OFL-1.1, CSS·woff2만 든 패키지, 굵기 200·400·700). 외부 CDN 없이 번들에 포함되고 쓰는 굵기만 받는다. `main.tsx`에서 `/index.css`까지 적어 import한다(패키지 이름만 쓰면 tsc TS2882).
  - 처음엔 나눔스퀘어라운드였으나 "더 young한 글꼴" 요청으로 Pretendard·배민 한나 Air·학교안심 몽글몽글과 나란히 비교한 뒤 사용자가 LINE Seed를 골랐다(2026-11-15). 한나 Air·몽글몽글은 굵기 1종이라 본문용으로 뺐다.
- 모양: 바탕은 하늘색 그라데이션, 사이드바는 떠 있는 둥근 흰 패널. 카드 rounded-3xl, 말풍선·입력창 1.75rem, 모달 rounded-3xl, 버튼·칩 rounded-full. 첫 화면 로고는 흰 배경 PNG라 `mix-blend-multiply`로 바탕에 섞는다.
- 채팅: 사용자 말풍선은 brand-600→700 그라데이션 흰 글자에 오른쪽 아래 말꼬리, 답변은 왼쪽 원형 챗봇 아바타 + 흰 말풍선(왼쪽 위 말꼬리).
- 경과: "푸릇한"을 처음엔 초록으로 잘못 알았고, 정정 뒤 원래와 거의 같은 파랑(#1769d1)으로 바꿔 사용자가 차이를 못 느꼈다. 그래서 원래 blue-600과 확실히 구분되는 sky 계열 + 둥근 글꼴 + 그라데이션으로 다시 잡았다.

## 정책 표시·정렬
- D-day와 신청기간 문구는 `status`로 정한다(`policyDday`, `formatApplyPeriod`). 날짜만으로는 상시·정보 없음·조기 마감을 구분할 수 없다(계약 §3.2). `OPEN`은 마감일까지 D-n(7일 이하 임박), `UPCOMING`은 "시작 D-n"(임박 아님), 상시·마감은 글자, 정보 없음·모르는 값은 표시 없음. KST 자정 기준. 서버 `status`와 날짜가 어긋나면 표시하지 않는다.
- 지역은 `regionLabel` 그대로, `category: null`이면 분류 태그 생략. 상세 404는 "정책을 찾을 수 없음" 화면(다시 시도 없음, 비활성 정책도 기록 카드에는 남아 있음).
- 공용 정렬 `policyOrder.ts`: 진행 중 → 예정 → 상시 → 정보 없음 → 마감, 그룹 안은 마감 임박·시작 임박·최근 마감 순, 모르는 status는 마감 앞. 스크랩은 같으면 최근 스크랩 먼저(`Date.parse`로 비교, 서버 +09:00과 낙관적 갱신 Z 표기가 달라서). 앱의 낙관적 갱신과 mock이 함께 쓴다. 추천 정렬(§4.2)은 달라 mock `summary.ts`에만 있다.
- 검색: 제출한 조건만 쿼리 키로 쓴다(입력 중 요청 없음). 검색어 50자. 첫 페이지 20건만.
  - 처음 화면: 지역은 `RegionSelect allowAll`("○○ 전체" 가능), 기본 전체.
  - 채팅방(2026-11-15, 계약 v1.1 §4.4): `sessionId`로 조회해 서버가 세션 프로필 전체(지역·나이·취업·학력·전공·특화·혼인·소득)로 거른다. `region`과 함께 보내면 400이라 지역 선택을 숨기고 "이 대화의 프로필 조건…" 안내를 둔다. 예전처럼 지역만 미리 골라 보내면 나이·소득 같은 조건이 빠져서 바꿨다. 지역을 바꿔 일반 검색으로 돌리는 안(2번)은 고르지 않았다.
  - mock은 추천 mock처럼 세션 지역만 본다. 남의 세션 404, `region`과 함께 오면 400.

## 스크랩·가이드
- 스크랩 토글은 낙관적 업데이트. 실패하면 그 정책만 되돌린다(스냅샷 전체를 되돌리면 다른 정책 변경까지 지움). 같은 정책은 mutation `scope`로 차례대로 보내고, 연달아 누르면 마지막 요청이 끝났을 때만 invalidate한다.
- 진입 시 마감 임박 토스트는 처음 받은 목록으로 한 번만, sessionStorage `youthlink.urgentScrapToast.<익명ID>`로 새로고침 중복을 막는다. 임박은 `OPEN`만.
- 가이드 PDF는 두 곳에서 만든다(RAG 제안, 2026-11-15). ① 정책 상세: 주소가 `/chat/:sessionId`일 때만 "신청 가이드 만들기"를 보인다(채팅방 밖 상세는 sessionId가 없어 못 만듦). 채팅방 안에서 연 스크랩·검색 상세도 보이며, 프로필 밖 정책이면 `outsideProfile` 안내가 붙는다. 상세를 닫으면 결과는 버린다. ② 빠른 실행 패널: 대상은 이 채팅방 답변에 나온 카드 전체(최신 답변부터, 중복 제거). 생성 결과는 `QuickActions`가 갖고(패널을 닫아도 링크 유지, rate limit 대상인 생성을 다시 부르지 않게), `expiresAt`이 지나면 링크를 거둔다. 결과는 `<a target="_blank">`로 연다(`await` 뒤 `window.open`은 팝업 차단).

## 정책 찾기 도우미 (2026-11-17)
- 채팅방 대화와 별도인 창에서 챗봇이 먼저 묻고(분야 → 세부 2단계) 사용자는 칩을 고르거나 직접 적는다. 진입은 채팅방 안에서만(빠른 실행 줄). 프로필 8항목은 세션에 이미 있어 다시 묻지 않고 "무엇이 필요한지"만 묻는다.
- 결과는 백엔드 변경 없이 `GET /policies?sessionId&category&keyword`(계약 §4.4)로 찾는다. 서버가 세션 프로필로 1차 필터한다. LLM이 다음 질문을 만드는 방식은 새 API가 필요해 1차에서 뺐다.
- 직접 입력은 그대로 `keyword`로 쓴다. 계약상 낱말이 **모두** 정책 이름·설명·키워드에 있어야 걸려서 문장으로 적으면 0건이 나오기 쉽다. 그래서 0건이면 "다르게 적기"와 "채팅에서 물어보기"(그 문장을 채팅방에 보내 RAG가 해석)를 권한다. 첫 질문에서 직접 적으면 분야 없이 그 말로 바로 찾는다.
- "지금 신청 가능한 것만" 질문은 뺐다. 검색 API에 신청 상태 필터가 없어 받은 페이지만 거르면 건수가 맞지 않는다.
- 상태는 저장하지 않는다. 창을 닫았다 열면 처음부터다(Dialog가 닫히면 내용을 언마운트).
- 채팅으로 넘길 때 `chat.send`가 false(답변 받는 중 등)면 창을 닫지 않고 안내를 띄운다.

## mock·테스트
- mock은 메모리 저장소 + X-Client-Id별 소유권이라 새로고침하면 초기화된다. 기능 키는 `sessions, chat, policies, regions, summary, guides, scraps`. 모든 값은 합성 데이터.
- chat 요청 본문에 `__fail: 'error' | 'eof'`를 넣으면 실패를 재현한다. 멱등 규칙(완료 답변 재전송, 409 두 가지)도 구현돼 있다.
- scraps mock은 모르는 정책 ID를 받으면 `bypass`로 실서버 상세를 조회해 저장한다(정책은 실서버, 스크랩만 mock일 때).
- mock 가이드 PDF는 ASCII PDF를 blob URL로 돌려준다(Helvetica는 한글을 못 그림).
- 커버리지 대상은 핵심 6개 파일, 라인 80% 임계값(`vitest.config.ts`). 텍스트 표는 100%인 파일을 생략하므로 빠짐 여부는 json으로 본다.
- 테스트에서 수백 ms 지연된 MSW 응답이 실제 네트워크 오류로 끝나는 경우가 있어(브라우저에서는 재현 안 됨, 원인 미확정) 바로 응답하는 핸들러나 Promise 게이트를 쓴다. 날짜가 걸린 테스트는 가짜 시계나 먼 미래 날짜로 고정한다.

## 알려진 문제
- 개발 중 mock을 켜고 같은 탭을 새로고침하면 약 40초 뒤 mock이 끊기는 경우가 있다(10회 중 2회, msw 3.0.3 워커의 클라이언트 목록 유실로 추정). 새 탭으로 열면 된다. 배포는 mock을 쓰지 않아 해당 없다.
- 메인 청크가 Vite 500KB 경고를 넘는다(react-markdown 포함).

## 백엔드에 확인할 것
- ~~가이드 PDF: presigned URL·버킷 도메인~~ → 계약 v1.3에서 해결. 같은 출처 `/api/guides/{token}.pdf`, 10분 만료, `Cache-Control: no-store`, 만료 시 `404 GUIDE_NOT_FOUND`.

## 실서버 연동에서 알게 된 것
- 뼈대 모드(`CHAT_SKELETON_ENABLED=true`)는 질문도 저장하지 않는다. 그래서 답변 중단 뒤 이력을 다시 받으면 질문 말풍선까지 사라진다. 실제 모드는 질문을 저장하므로(계약 §5.3) 정상이다.
- 지역 목록의 시군구 첫 항목은 "○○ 전체"(시도 코드)이고 서버는 이 코드로도 세션을 만든다(계약 §2.2). 새 채팅에서도 고를 수 있게 그대로 둔다.
- Windows Git Bash의 `curl -d`로 한글 본문을 보내면 UTF-8이 아니어서 400(`HTTP_ERROR`)이 난다. 수동 확인은 Node `fetch`나 브라우저로 한다.
