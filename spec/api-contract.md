# YouthLink API 계약 초안 (Frontend 제안)

- 상태: **DRAFT v0.3 — 백엔드 합의 전**
- 작성: Frontend, 2026-10-17
- 합의 목표일: 9주차 2일
- 범위: React ↔ Spring Main API. FastAPI(LLM/RAG)는 Spring 뒤에 있으므로 이 문서에서 다루지 않는다.

> 이 문서는 프론트가 필요로 하는 형태를 **제안**한 것이다. 백엔드 사정에 맞게 고쳐도 되며, 바뀐 내용은 이 문서에 반영한 뒤 프론트 타입(`src/api/types.ts`)과 mock(`src/mocks/`)을 맞춘다.

## 0. 백엔드 요청 요약

| # | 요청 | 기한 | 이유 |
|---|---|---|---|
| R1 | Spring 서버 **Elastic IP와 포트** | 9주차 1일 | Vercel rewrites 대상 주소(§6) |
| R2 | SSE 검증 대상: **채팅 API 뼈대**(`POST /api/sessions/{id}/chat`, RAG 없이 고정 문장을 천천히 스트리밍) 또는 더미 `POST /api/health/stream` 중 **먼저 되는 것** | 9주차 1일 | Vercel 경유 SSE 동작 검증(§5.4). 뼈대를 권장(나중에 실제 API로 발전시킬 수 있어 버리는 코드가 없음) |
| R3 | 이 문서 검토와 합의 | 9주차 2일 | 프론트 타입·mock 확정 |
| R4 | SSE 설정: `SseEmitter` 타임아웃 0 또는 120초 이상, 15초 `:ping`, 응답 헤더 `Cache-Control: no-cache`, `X-Accel-Buffering: no` | 9주차 3일 | 긴 RAG 응답 중 연결이 끊기지 않게 |
| R5 | 모든 세션·스크랩 API에서 `X-Client-Id` **소유권 검증** | 연동 전 | 다른 사용자의 세션 열람 방지 |
| R6 | `clientMessageId` 기준 **멱등 처리** | 연동 전 | 재시도 시 사용자 메시지 중복 저장 방지 |
| R7 | 프로필·카테고리 **코드 값 확정**(§2) | 9주차 2일 | ETL 정책 데이터의 분류 코드와 일치해야 필터링이 동작 |
| R8 | **요청 빈도 제한**: IP(`X-Forwarded-For` 첫 값)와 `X-Client-Id` 단위, 특히 chat·summary·guides. 초과 시 `429 RATE_LIMITED` | 시연 전 | `X-Client-Id`는 누구나 새로 만들 수 있고 Spring이 공개 IP로 열려 있어, LLM 호출을 무제한으로 남용할 수 있음 |
| R9 | 가이드 PDF의 **presigned URL 만료 10분 이하**, PDF에 넣을 프로필 항목 합의 | 연동 전 | 장애·수급 여부 등 민감정보가 담길 수 있음(§4.4) |

## 1. 공통 규칙

### 1.1 기본 경로와 호출 방식
- 모든 엔드포인트는 `/api`로 시작한다. 프론트는 항상 상대경로로 호출하고, 개발 환경에서는 Vite 프록시가, 배포 환경에서는 Vercel rewrites가 Spring으로 전달한다.
- 요청과 응답 본문은 `application/json; charset=utf-8`이다. 단, 채팅 응답(§5)은 `text/event-stream`이다.

### 1.2 사용자 식별 헤더
| 헤더 | 필수 | 값 | 설명 |
|---|---|---|---|
| `X-Client-Id` | 모든 요청 | UUID v4 | 로그인이 없으므로 브라우저 단위 익명 사용자 ID. 서버는 이 값으로 세션·스크랩 소유자를 구분하고 검증한다(R5). |

- 헤더가 없거나 UUID 형식이 아니면 `400 INVALID_CLIENT_ID`를 반환한다.
- 다른 `X-Client-Id`가 소유한 세션에 접근하면 존재 여부를 숨기기 위해 `404 SESSION_NOT_FOUND`를 반환한다.

### 1.3 날짜와 시간
- 날짜: `YYYY-MM-DD` (예: `2026-09-30`). 신청기간 같은 날짜 값에 쓴다.
- 일시: ISO 8601, 오프셋 포함 (예: `2026-10-17T18:00:00+09:00`).
- 신청 마감일이 없는 상시 모집은 `applyEnd: null`이다. 시작일이 공고에 없으면 `applyStart: null`이며, 이미 신청 가능한 것으로 본다. D-day 계산은 프론트가 KST 기준으로 한다.

### 1.4 에러 형식
2xx가 아닌 모든 JSON 응답은 아래 형식을 따른다.
```json
{ "code": "SESSION_NOT_FOUND", "message": "세션을 찾을 수 없습니다." }
```

| HTTP | code 예시 | 상황 |
|---|---|---|
| 400 | `INVALID_CLIENT_ID`, `VALIDATION_FAILED` | 헤더 누락, 필수값 누락, 형식 오류 |
| 404 | `SESSION_NOT_FOUND`, `POLICY_NOT_FOUND` | 대상 없음 또는 소유자가 아님 |
| 409 | `STREAM_IN_PROGRESS`, `IDEMPOTENCY_CONFLICT` | 같은 세션에서 이미 답변 생성 중 / 같은 `clientMessageId`에 다른 본문(§5.3) |
| 429 | `RATE_LIMITED` | 요청 빈도 초과(R8). `Retry-After` 헤더(초)를 함께 보낸다 |
| 502 | `RAG_UPSTREAM_ERROR` | FastAPI 호출 실패 |
| 500 | `INTERNAL_ERROR` | 그 외 |

- `message`는 사용자에게 그대로 보여 줄 수 있는 한국어 문장으로 작성한다. 스택트레이스 등 내부 정보는 넣지 않는다.
- `VALIDATION_FAILED`는 필드별 오류를 `details`로 함께 준다: `{ "code": "VALIDATION_FAILED", "message": "입력값을 확인해 주세요.", "details": [{ "field": "profile.age", "reason": "15~39 사이여야 합니다." }] }`
- 이 형식을 따르지 않는 응답도 올 수 있다. Spring 기본 오류(405, 415, whitelabel 페이지)와 Vercel 프록시 오류(502·504 HTML)가 그렇다. 프론트는 `content-type`이 JSON이 아니면 HTTP 상태 코드만으로 처리한다.

### 1.5 목록 페이지네이션
검색처럼 결과가 많을 수 있는 목록에만 쓴다.
- 요청: `?page=0&size=20` (page는 0부터)
- 응답: `{ "items": [...], "page": 0, "size": 20, "totalElements": 134, "totalPages": 7 }`

## 2. 코드 값 (R7, 합의 필요)

> 아래 값은 온통청년 정책 분류를 참고한 **제안값**이다. ETL 팀이 정책 데이터에 저장하는 코드와 반드시 같아야 하므로, 다르면 ETL 기준으로 이 표를 고친다.

### 2.1 정책 카테고리 `Category`
| 코드 | 표시명 |
|---|---|
| `JOB` | 일자리 |
| `HOUSING` | 주거 |
| `EDUCATION` | 교육 |
| `FINANCE` | 금융 |
| `WELFARE` | 복지 |

- **확인 필요**: 발표자료의 세션 카테고리는 일자리/주거/교육/**금융**/복지이고, 검색 시안(`2.png`)의 칩은 전체/일자리/주거/교육/**취업**/복지다. 프론트는 위 5개로 통일할 것을 제안한다(검색의 '전체'는 카테고리 파라미터를 생략하는 것으로 처리).

### 2.2 지역 `Region` (광역 시·도 17개)
`SEOUL` 서울, `BUSAN` 부산, `DAEGU` 대구, `INCHEON` 인천, `GWANGJU` 광주, `DAEJEON` 대전, `ULSAN` 울산, `SEJONG` 세종, `GYEONGGI` 경기, `GANGWON` 강원, `CHUNGBUK` 충북, `CHUNGNAM` 충남, `JEONBUK` 전북, `JEONNAM` 전남, `GYEONGBUK` 경북, `GYEONGNAM` 경남, `JEJU` 제주

- 정책 데이터의 지역이 '전국'이면 `NATIONWIDE`로 표기하고, 지역 필터와 무관하게 항상 포함한다(스펙의 "포괄 정책도 검색" 요구).

### 2.3 프로필 `Profile` (8항목 모두 필수)
| 필드 | 타입 | 값 |
|---|---|---|
| `region` | `Region` | §2.2 |
| `maritalStatus` | enum | `SINGLE` 미혼, `MARRIED` 기혼 |
| `age` | integer | 만 나이, 15~39 |
| `annualIncome` | integer | 연소득, 단위 **만원**, 0 이상 |
| `education` | enum | `BELOW_HIGH_SCHOOL` 고졸 미만, `HIGH_SCHOOL_ENROLLED` 고교 재학, `HIGH_SCHOOL_GRADUATED` 고교 졸업, `COLLEGE_ENROLLED` 대학 재학, `COLLEGE_EXPECTED` 대졸 예정, `COLLEGE_GRADUATED` 대학 졸업, `GRADUATE_SCHOOL` 석·박사, `OTHER` 기타 |
| `major` | enum | `HUMANITIES` 인문, `SOCIAL` 사회, `BUSINESS` 상경, `NATURAL_SCIENCE` 이학, `ENGINEERING` 공학, `ARTS` 예체능, `AGRICULTURE` 농산업, `OTHER` 기타, `NONE` 해당 없음 |
| `employmentStatus` | enum | `EMPLOYED` 재직자, `SELF_EMPLOYED` 자영업자, `UNEMPLOYED` 미취업자, `FREELANCER` 프리랜서, `DAILY_WORKER` 일용근로자, `STARTUP` (예비)창업자, `SHORT_TERM_WORKER` 단기근로자, `FARMER` 영농종사자, `OTHER` 기타 |
| `specialField` | enum | `SME` 중소기업, `WOMEN` 여성, `BASIC_LIVELIHOOD` 기초생활수급자, `SINGLE_PARENT` 한부모가정, `DISABLED` 장애인, `FARMER` 농업인, `SOLDIER` 군인, `LOCAL_TALENT` 지역인재, `NONE` 해당 없음 |

- **확인 필요**: `annualIncome`을 숫자로 받을지 구간 코드로 받을지. 정책 자격 조건이 '중위소득 ○%' 형태라면 백엔드가 숫자를 받아 계산하는 편이 정확하다고 보고 숫자를 제안한다.

## 3. 공통 타입

```ts
type ISODate = string      // 'YYYY-MM-DD'
type ISODateTime = string  // '2026-10-17T18:00:00+09:00'

interface ChatSession {
  id: string
  title: string            // 서버가 카테고리·지역 등으로 생성. 예: '서울 청년 주거 정책'
  category: Category
  profile: Profile
  createdAt: ISODateTime
}

interface PolicySummary {
  id: string
  title: string
  category: Category
  region: Region | 'NATIONWIDE'
  applyStart: ISODate | null
  applyEnd: ISODate | null // null = 상시 모집
}

interface PolicyDetail extends PolicySummary {
  summary: string          // 한두 문단 요약
  eligibility: string      // 자격 요건
  benefits: string         // 지원 내용
  howToApply: string       // 신청 방법
  requiredDocuments: string[]
  sourceUrl: string | null // 원문 공고 링크
}

interface Message {
  id: string
  clientMessageId: string | null // user 메시지에만 존재(§5.1). 낙관적으로 붙인 말풍선과 서버 이력을 맞추는 데 쓴다
  role: 'user' | 'assistant'
  content: string          // assistant는 마크다운
  policies: PolicySummary[] | null // assistant 답변이 참조한 정책. user는 null
  createdAt: ISODateTime
}

interface Scrap {
  policy: PolicySummary
  createdAt: ISODateTime
}
```

## 4. REST 엔드포인트

### 4.1 세션

#### `POST /api/sessions` — 새 채팅 세션 생성
요청
```json
{
  "category": "HOUSING",
  "profile": {
    "region": "SEOUL", "maritalStatus": "SINGLE", "age": 24, "annualIncome": 2400,
    "education": "COLLEGE_ENROLLED", "major": "ENGINEERING",
    "employmentStatus": "UNEMPLOYED", "specialField": "NONE"
  }
}
```
응답 `201` — `ChatSession`

#### `GET /api/sessions` — 내 세션 목록(최근 대화)
응답 `200` — `ChatSession[]`, `createdAt` 내림차순. 페이지네이션 없음(세션 수가 적다고 가정).

#### `GET /api/sessions/{sessionId}` — 세션 단건
응답 `200` — `ChatSession`. 새로고침이나 링크로 바로 들어왔을 때 상단 프로필 칩을 그리는 데 쓴다.

#### `GET /api/sessions/{sessionId}/messages` — 메시지 이력
응답 `200` — `Message[]`, 오래된 순. assistant 메시지에는 답변 당시의 `policies`가 함께 있어야 한다(재진입 시 카드 복원).

### 4.2 대화 보조

#### `POST /api/sessions/{sessionId}/summary` — 대화 요약
요청 본문 없음. 응답 `200`
```json
{ "summary": "서울 거주 20대 미취업 청년 기준으로 월세 지원 정책 2건을 확인했습니다. ..." }
```

#### `GET /api/sessions/{sessionId}/recommendations` — 추천 정책
세션 프로필과 카테고리 기준. 응답 `200` — `PolicySummary[]`(최대 10개, 신청 가능한 정책 우선).

### 4.3 정책

#### `GET /api/policies` — 정책 검색
| 쿼리 | 필수 | 설명 |
|---|---|---|
| `keyword` | X | 제목·요약 키워드 |
| `category` | X | `Category`. 생략하면 전체 |
| `region` | X | `Region`. 지정해도 `NATIONWIDE` 정책은 포함 |
| `page`, `size` | X | 기본 0, 20 |

응답 `200` — `Page<PolicySummary>`(§1.5). 정렬: 신청 가능(진행 중) → 상시 → 마감 순, 같은 그룹은 마감 임박 순.

#### `GET /api/policies/{policyId}` — 정책 상세
응답 `200` — `PolicyDetail`

### 4.4 신청 가이드 PDF

#### `POST /api/sessions/{sessionId}/guides` — 맞춤 신청 가이드 생성
요청
```json
{ "policyId": "R2026091512345" }
```
응답 `201`
```json
{ "policyId": "R2026091512345", "pdfUrl": "https://<bucket>.s3.ap-northeast-2.amazonaws.com/guides/....pdf", "expiresAt": "2026-10-17T18:10:00+09:00" }
```
- PDF 생성이 오래 걸리면(10초 이상) 비동기 방식(`202` + 상태 조회)으로 바꿀지 논의 필요.
- `pdfUrl`은 presigned URL이고 **만료는 10분 이하**로 한다(R9). 링크가 공유되면 누구나 열 수 있는데, PDF에 장애·기초생활수급 여부 같은 민감정보가 들어갈 수 있기 때문이다. 만료 후에는 같은 요청으로 다시 발급받는다.
- PDF에 넣을 프로필 항목은 백엔드와 따로 합의한다. 프론트 제안은 신청 절차와 서류 안내에 필요한 항목만 넣고 `specialField`는 정책 자격 판단 결과(해당/비해당)로만 표기하는 것이다.

### 4.5 스크랩
| 메서드 | 경로 | 요청 | 응답 |
|---|---|---|---|
| `GET` | `/api/scraps` | — | `200` `Scrap[]` (마감 임박 순) |
| `POST` | `/api/scraps` | `{ "policyId": "..." }` | `201` `Scrap`. 이미 있으면 `200`으로 기존 값 반환(멱등) |
| `DELETE` | `/api/scraps/{policyId}` | — | `204`. 없어도 `204`(멱등) |

## 5. 채팅 스트리밍 (SSE)

### 5.1 요청
`POST /api/sessions/{sessionId}/chat`
```
Content-Type: application/json
Accept: text/event-stream
X-Client-Id: <uuid>

{ "clientMessageId": "6f1c...-uuid", "content": "서울에 사는 20대 청년인데 받을 수 있는 주거 지원 정책이 있을까요?" }
```
- `clientMessageId`: 프론트가 메시지마다 생성하는 UUID. 재시도할 때는 같은 값을 다시 보낸다. 서버의 멱등 처리 규칙은 §5.3을 따른다(R6).
- 스트림을 시작하기 전에 생기는 오류(세션 없음, 검증 실패, 생성 중 충돌)는 SSE가 아니라 §1.4의 JSON 에러로 응답한다.

### 5.2 응답 형식
```
HTTP/1.1 200 OK
Content-Type: text/event-stream; charset=utf-8
Cache-Control: no-cache
X-Accel-Buffering: no
```

| event | data | 횟수 | 설명 |
|---|---|---|---|
| `token` | JSON 문자열 (예: `"서울시 "`) | 0회 이상 | 답변 조각. 개행이 들어 있을 수 있으므로 **반드시 JSON 문자열로 직렬화**한다. Spring에서는 `objectMapper.writeValueAsString(token)` 결과를 그대로 data로 보낸다. |
| `policies` | `PolicySummary[]` | 0~1회 | 답변이 참조한 정책. `done` 전에 보낸다. |
| `done` | `{ "messageId": "..." }` | 1회 | 정상 종료. 저장된 assistant 메시지 ID. |
| `error` | `{ "code": "...", "message": "..." }` | 0~1회 | 생성 도중 실패. 보낸 뒤 연결을 닫는다. code는 `RAG_UPSTREAM_ERROR`, `RAG_TIMEOUT`, `INTERNAL_ERROR` 중 하나. |
| (주석) | `:ping` | 15초마다 | 연결 유지용. 프론트는 무시한다. |

형식 규칙
- 줄바꿈은 `\n`을 쓴다(프론트는 `\r\n`도 받아들인다). 이벤트 사이에는 빈 줄 하나를 둔다.
- 모든 `data`는 **한 줄짜리 JSON**이다. pretty-print를 하면 여러 줄 `data:`로 쪼개지므로 하지 않는다.

예시
```
event: token
data: "서울시 "

event: token
data: "청년 월세 지원은\n"

:ping

event: policies
data: [{"id":"R2026091512345","title":"청년 월세 지원","category":"HOUSING","region":"SEOUL","applyStart":"2026-09-01","applyEnd":"2026-09-30"}]

event: done
data: {"messageId":"m_01HZX..."}

```

### 5.3 종료 규칙과 멱등 처리
**종료**
- 정상 종료는 반드시 `done`으로 끝난다. **`done`이나 `error` 없이 연결이 닫히면 프론트는 실패로 처리**하고 재시도 버튼을 보여 준다.
- 사용자가 세션을 옮기거나 페이지를 떠나면 프론트가 연결을 끊는다. **서버는 연결 끊김을 감지하면 답변 생성을 취소하고, 미완성 답변은 저장하지 않는다.** 사용자 메시지는 저장된 상태로 둔다. 프론트는 끊은 뒤 메시지 이력을 다시 조회한다.
- 서버 타임아웃은 RAG 응답 시간보다 충분히 길어야 한다(R4).

**`clientMessageId` 멱등 처리** — 키의 유일성 범위는 **세션 단위**다(`sessionId` + `clientMessageId`).

| 서버 상태 | 같은 `clientMessageId`로 요청이 다시 왔을 때 |
|---|---|
| 처음 보는 키 | 사용자 메시지를 저장하고 답변을 생성한다 |
| 사용자 메시지만 있고 답변이 없음(이전 생성이 실패하거나 취소됨) | 사용자 메시지를 **다시 저장하지 않고** 답변만 새로 생성한다 |
| 답변 생성이 진행 중 | `409 STREAM_IN_PROGRESS` (JSON) |
| 완료된 답변이 이미 있음(클라이언트가 `done`만 못 받은 경우) | **새로 생성하지 않는다.** 저장된 답변 전체를 `token` 1개로 보낸 뒤 `policies`, 기존 `messageId`의 `done`을 보낸다 |
| 키는 같은데 `content`가 다름 | `409 IDEMPOTENCY_CONFLICT` (JSON) |

### 5.4 SSE 검증 대상 (R2)
Vercel 프록시를 거쳐도 스트리밍이 유지되는지 확인한다. 아래 둘 중 **먼저 준비되는 것**으로 검증한다.

**(권장) 채팅 API 뼈대** — `POST /api/sessions/{sessionId}/chat`을 §5.1~5.3 형식 그대로 만들되, RAG·FastAPI 없이 고정 문장을 흘려보낸다. 검증 후 그대로 실제 구현으로 발전시킨다.
- 첫 `token` 전 15초 대기, 이후 1초 간격으로 `token`을 90초 이상 전송, 15초마다 `:ping`, 마지막에 `policies`와 `done`.
- 대기·길이 조건은 검증 기간에만 두고, 실제 구현으로 바꿀 때 제거한다.

**(대안) 더미 엔드포인트** — `POST /api/health/stream`. 요청을 그대로 되돌려주고 오래 연결을 붙잡는 엔드포인트라 남용될 수 있으므로, **중간시연(프로덕션) 전에 반드시 제거한다.**

더미 동작
1. 요청 본문(JSON)과 `X-Client-Id` 헤더를 첫 이벤트에 그대로 담아 돌려준다: `event: echo` / `data: {"clientId":"...","body":{...}}`
2. 첫 이벤트를 보내기 전 **15초** 대기(RAG의 첫 토큰 지연 재현)
3. 이후 **1초 간격**으로 `event: tick` / `data: {"seq":1,"sentAt":"<서버 시각>"}`를 **90개 이상** 전송
4. 15초마다 `:ping`
5. 마지막에 `event: done`

## 6. 배포 경로 (참고)
- 프론트는 Vercel에 배포하고, `vercel.json` rewrites로 `/api/*`를 `http://<ELASTIC_IP>:<PORT>/api/*`에 전달한다.
- 브라우저는 Vercel(HTTPS)만 호출하므로 **Spring에 CORS 설정은 필요 없다.**
- Vercel 경유 SSE가 기준을 통과하지 못하면 대안으로 sslip.io + TLS로 브라우저가 Spring에 직접 연결하는 방식을 검토한다. 이 경우 Spring에 CORS 설정과 HTTPS가 필요해진다(9주차 3일 결정).

## 7. 미결 사항
| # | 질문 | 프론트 제안 |
|---|---|---|
| Q1 | 카테고리 '금융' vs '취업' | 5개(§2.1)로 통일 |
| Q2 | 연소득 입력 방식 | 숫자(만원) |
| Q3 | 연결이 끊겼을 때 답변 저장 여부 | 서버도 생성을 취소하고 미완성 답변은 저장 안 함(§5.3) |
| Q4 | PDF 생성 시간이 길 때 | 10초 이내면 동기, 넘으면 비동기 전환 |
| Q5 | 세션 제목 생성 주체 | 서버가 생성 |
| Q6 | 세션 삭제·이름 변경 | 이번 범위 밖(필요하면 추가) |

## 변경 이력
- v0.1 (2026-10-17): 최초 제안
- v0.2 (2026-10-17): 코드 리뷰 반영
  - `clientMessageId` 멱등 처리 규칙을 상태별 표로 확정
  - 연결이 끊기면 서버도 생성 취소
  - `Message.clientMessageId` 추가
  - 요청 빈도 제한(R8, 429)과 PDF 만료·민감정보(R9) 추가
  - `VALIDATION_FAILED`의 `details`, 형식을 따르지 않는 오류 응답 안내 추가
  - SSE 줄바꿈과 한 줄 JSON 규칙, 스트림 중 오류 코드 명시
  - 가이드 생성 응답을 `201`로 변경
  - `applyStart: null`의 의미 정의
  - 더미 엔드포인트는 시연 전 제거 필수로 변경
- v0.3 (2026-10-17): R2·§5.4 — SSE 검증 대상을 "채팅 API 뼈대(권장) 또는 더미 중 먼저 되는 것"으로 변경
