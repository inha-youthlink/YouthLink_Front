# YouthLink Frontend 체크리스트

남은 작업만 둔다. 끝난 작업은 git 기록에, 지금도 유효한 결정은 `context-notes.md`에 있다.

- 계약: `YouthLink_RAG/docs/api-contract.md` v1.0 (2026-11-04). 화면·타입·mock은 모두 v1.0 기준으로 맞췄다.
- 배포: `YouthLink_Deploy`의 k3s (Traefik이 `/api`는 RAG, 나머지는 프론트 nginx로 보냄). HTTP로 시연한다.
- 검증 기준: `npm test`, `npm run coverage`(핵심 6개 파일 라인 80% 이상), `npx tsc -b`, `npm run lint`, `npm run build`

## 1. 로컬 실서버 연동
> 방법: 운영 RDS에 SSH 터널(`ssh -i youthlink.pem -N -L 15432:<RDS>:5432 ubuntu@<EC2>`) → RAG `.env`의 `DATABASE_URL`을 `127.0.0.1:15432`로, `CHAT_SKELETON_ENABLED=true` → RAG `uvicorn app.main:app --port 8000` → 프론트 `.env.local`(`DEV_API_TARGET=http://127.0.0.1:8000`, `VITE_MOCK_FEATURES=guides`)로 `npm run dev`.
> 운영 DB(2026-11-06): 정책 3,935건, 임베딩 청크 15,555개, 지역 256건, 지역 뷰·스크랩·채팅 테이블 모두 있음.

- [x] API 19개를 Vite 프록시 경유로 확인: 지역, 세션 생성·목록·단건·이력, 없는 지역 400(`profile.region`), 남의 세션 404, 검색(키워드·두 단어·51자 400·분야+지역), 상세, 없는 정책 404, 스크랩 추가·중복·목록·삭제, 추천, 요약(대화 없음). 응답 모양 모두 v1.0 타입과 일치
- [x] 채팅 SSE(뼈대): 프록시 경유로 15초 뒤 첫 토큰, 이후 1초 간격으로 버퍼링 없이 도착
- [x] 브라우저: 새 채팅(지역 목록 실데이터, 칩 "서울특별시 강남구 / 20대", 입력창 포커스), 추천 10장, 스크랩 토글·사이드바 D-Day 배지, 상세(관련 사이트 링크), 검색(세션 지역 미리 고름, 서울+전국 필터, 상태 정렬), 채팅 점진 표시·중단, 콘솔 오류 없음
- [x] 첫 화면 문구에서 "관심 분야" 삭제(v1.0은 세션에 분야 없음)
- [x] 채팅 실제 답변(2026-11-06): SSE 순서 `policies` → `token` → `done`, 카드 2장에 1·2 번호 배지, 헤더·사이드바 제목이 첫 질문으로 바뀜, 요약에 대화 반영, 중단 뒤 질문은 남고 미완성 답변은 저장 안 됨, 새로고침 뒤 대화·카드 유지, 콘솔 오류 없음
  - 처음 시도는 RAG `.env`에 `OPENAI_BASE_URL`이 없어 OpenAI 본 서버로 호출돼 401이었다. 게이트웨이 주소를 넣고 통과. 실패 때 프론트는 "답변을 만드는 중 문제가 생겼어요." + 다시 시도를 정상 표시
- [x] 새로고침 뒤 마감 임박 토스트 1회: 첫 진입에 "…신청 마감이 D-5예요.", 다시 새로고침하면 안 뜸, 사이드바 배지는 유지
- [x] 정리: RAG `.env`의 `CHAT_SKELETON_ENABLED` 삭제, 터널·RAG·개발 서버·로컬 도커 DB 종료, 프론트 `.env.local` 삭제
- [ ] RAG `.env`의 `DATABASE_URL`을 원래 값으로 되돌리기(원래 값이 남아 있지 않아 사용자가 직접)
- [ ] 백엔드에 "v1.0 반영 완료" 알림 → 계약의 과도기 호환 삭제 요청

## 2. k3s 배포·SSE 확인
- [x] 배포 저장소 `nginx.conf` 변경(`f46dc76`, `89d2c4b`)이 origin/main에 반영됨(2026-11-06 확인)
- [ ] GitHub Actions에서 build workflow(`app=front`) → deploy workflow(`app=front`) 수동 실행(두 workflow 모두 `workflow_dispatch`라 push로는 돌지 않음)
- [ ] GitHub 변수 `VITE_MOCK_FEATURES`를 비운다 (HTTP라 MSW가 켜지지 않음)
- [ ] Traefik → RAG 경로 SSE 확인: 뼈대(`CHAT_SKELETON_ENABLED=true`) → 실제 RAG (계약 6.3), 결과를 백엔드에 알림
- [ ] 배포 주소에서 `qa/demo-checklist.md` 실서버 열 채우기

## 3. 백엔드 대기
- [x] 채팅방 안 정책 검색을 `sessionId`로 연동(계약 v1.1 §4.4, RAG PR #52). 지역 선택은 숨기고 프로필 조건 안내 표시
- [ ] 위 기능을 실서버로 확인: 채팅방 검색 요청에 `region` 없이 `sessionId`만 가는지, 프로필에 안 맞는 정책이 빠지는지
- [x] 신청 가이드 PDF를 계약 v1.3 §4.7에 맞춤: 같은 출처 `pdfUrl`(`/api/guides/{token}.pdf`) 허용, `outsideProfile`이면 확인 안내 표시
- [ ] 위 기능을 실서버로 확인: mock(`guides`)을 끄고 생성 → 새 탭에서 PDF가 열리는지, 배포 경로(Traefik `/api`)에서도 열리는지
- [x] 채팅방 삭제(`DELETE /api/sessions/{id}`, 계약 v1.2 §4.1): 사이드바 삭제 버튼·확인 창, 404도 목록에서 제거, 보던 방이면 처음 화면으로
- [x] 채팅방 안에서 연 정책 상세에 신청 가이드 버튼(밖에서는 숨김), 빠른 실행 가이드 대상을 채팅방 전체 카드로
- [x] 채팅방 프로필 8항목 보기(헤더 `⋯`)
- [ ] RAG에 회신: 배포는 Vercel이 아니라 k3s Traefik(시간 제한 설정 없음, 배포 뒤 가이드 생성으로 확인), PDF는 받자마자 자동으로 열지 않고 "PDF 열기" 버튼으로 연다(팝업 차단)
- [ ] 위 기능을 실서버로 확인: 삭제 뒤 목록·새로고침에서 사라지는지

## 5. 정책 찾기 도우미 (2026-11-17, UI 1차)
- [x] 질문 트리·검색 조건·채팅 문장 순수 함수(`features/finder/model/questions.ts`)와 단위 테스트
- [x] 질문 단계 UI: 봇 질문 말풍선, 선택지 칩, 직접 입력(그 자리 입력칸, Enter 제출, Esc 취소, 50자), 고른 답은 사용자 말풍선, 이전 질문
- [x] 결과 UI: 세션 프로필 + 분야·검색어로 `GET /policies?sessionId` 조회, 카드·상세, 처음부터·이전 질문·채팅에서 자세히 물어보기, 0건이면 다르게 적기
- [x] 진입: 채팅방 빠른 실행 줄의 "정책 찾기 도우미" 버튼(채팅방 안에서만)
- [x] 통합 테스트, `npm test`(241개, 3회 연속 통과)·`npx tsc -b`·`npm run lint`·`npm run build`
- [ ] 실서버에서 세부 선택지 키워드(월세·전세·주택·인턴 등)가 실제로 결과를 내는지 확인. 0건이 많으면 키워드 조정
- [x] 브라우저로 확인(PC·모바일 폭, mock): 인사·분야·세부 질문, 결과 카드와 상세 겹침, 직접 입력 0건 안내, 채팅으로 넘기기, 콘솔 오류 없음

## 4. 선택 (시연에 꼭 필요하지 않음)
- [ ] 검색 결과 페이지 이동 (지금은 첫 페이지 20건만)
- [ ] 메인 번들 500KB 경고: 마크다운 렌더러를 동적 import로 분리
- [ ] 로고를 투명 배경 PNG로 교체
