# 관리자 두 탭 인증 회귀 검사

`frontend/`에서 프로젝트 Node 버전을 선택하고 의존성을 설치한 뒤 Google Chrome으로 실행한다.

```sh
nvm use
npm ci
npm run test:admin-refresh-handoff
```

테스트마다 격리된 Chrome 컨텍스트에 두 탭을 연다. 요청은 `qa.invalid`에서 모의 응답으로 처리하고 다른 주소는 차단한다. 실제 로그인, 비밀번호 변경, 초안 저장 요청은 보내지 않는다.

## 실패 판정과 검사 추가

Frontend CI는 기존 차단 모달 검사의 Chrome 설치 단계를 재사용한다. 관리자 검사 단계의 제한 시간은 5분이며 각 시나리오는 10초 안에 끝나야 한다.

- 갱신 인계 10건과 쿠키 경합 28건을 포함해 최소 38건이 통과해야 한다. Node의 종료 코드, TAP 계획, 순서대로 출력된 결과, 최종 집계를 함께 확인한다. 실패, 건너뜀, 취소, TODO, 시간 초과는 허용하지 않는다.
- 검사를 추가할 때 `scripts/admin-refresh-run.mjs`의 최소 건수를 올리고 `scripts/admin-refresh-run.test.mjs`에서 최소 건수와 한 건 부족한 경우를 함께 갱신한다. 건수가 같은 시나리오 교체는 감지할 수 없으므로 변경된 사례도 리뷰한다.
- 판정 로직은 Chrome 없이 `node --test scripts/chrome-report.test.mjs scripts/admin-refresh-run.test.mjs`로 검증한다. 실제 외부 서비스의 쿠키 교체나 모바일 웹뷰 동작은 별도로 확인한다.
