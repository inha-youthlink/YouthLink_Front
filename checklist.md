# YouthLink Frontend 체크리스트

남은 작업만 둔다. 끝난 작업은 git 기록에, 지금도 유효한 결정은 `context-notes.md`에 있다.

- 계약: `YouthLink_RAG/docs/api-contract.md` v1.0 (2026-11-04). 화면·타입·mock은 모두 v1.0 기준으로 맞췄다.
- 배포: `YouthLink_Deploy`의 k3s (Traefik이 `/api`는 RAG, 나머지는 프론트 nginx로 보냄). HTTP로 시연한다.
- 검증 기준: `npm test`, `npm run coverage`(핵심 6개 파일 라인 80% 이상), `npx tsc -b`, `npm run lint`, `npm run build`

## 1. 로컬 실서버 연동
> 대기: 운영 DB 적재 전이고 임베딩 권한이 없다. 로컬 도커 DB(`youthlink-pg`)는 ETL 마이그레이션이 덜 적용돼(`region`·지역 뷰·`policy_scrap`·`chat_current_policy` 없음) 그대로는 못 붙는다.

- [ ] `.env.local`에 `DEV_API_TARGET=http://127.0.0.1:8000`, `VITE_MOCK_FEATURES=guides`로 로컬 RAG에 붙인다 (RAG 실행: `YouthLink_RAG`에서 `.\.venv\Scripts\uvicorn.exe app.main:app --reload`)
- [ ] 세션 · 채팅 · 검색 · 상세 · 스크랩 · 추천 · 요약 화면 확인
- [ ] 실서버에서 확인할 것: 검색어 50자 초과 400·띄어 쓴 단어 모두 일치, 새로고침 뒤 마감 임박 토스트 1회, 제목이 첫 질문으로 바뀜
- [ ] 백엔드에 "v1.0 반영 완료" 알림 → 계약의 과도기 호환 삭제 요청

## 2. k3s 배포·SSE 확인
- [ ] 배포 저장소 `nginx.conf` 변경(`f46dc76`, 캐시 정책·`server_tokens off`) push → front 빌드·배포 workflow
- [ ] GitHub 변수 `VITE_MOCK_FEATURES`를 비운다 (HTTP라 MSW가 켜지지 않음)
- [ ] Traefik → RAG 경로 SSE 확인: 뼈대(`CHAT_SKELETON_ENABLED=true`) → 실제 RAG (계약 6.3), 결과를 백엔드에 알림
- [ ] 배포 주소에서 `qa/demo-checklist.md` 실서버 열 채우기

## 3. 백엔드 대기
- [ ] 신청 가이드 PDF(`POST /api/sessions/{id}/guides`, 계약 4.7)가 구현되면 mock을 끄고 확인. 그전까지 배포 환경에서는 동작하지 않는다

## 4. 선택 (시연에 꼭 필요하지 않음)
- [ ] 검색 결과 페이지 이동 (지금은 첫 페이지 20건만)
- [ ] 메인 번들 500KB 경고: 마크다운 렌더러를 동적 import로 분리
- [ ] 로고를 투명 배경 PNG로 교체
