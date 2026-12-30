# 운영자 포털 약력·모집정보 저장 회귀 테스트

## PR 자동 검사

`develop/be` 대상 PR에서 다음 경로가 변경되면 [Portal Chrome Regression](../../.github/workflows/portal-chrome-regression.yml)의 `portal-chrome` 작업이 Gradle 검사와 독립적으로 실행된다.

- 운영자 포털과 검사 파일 — `backend/src/main/resources/static/dev/**`, `backend/src/test/js/**`
- 동아리 API, 공통 응답과 오류 처리 — `backend/src/main/java/moadong/club/**`, `backend/src/main/java/moadong/global/exception/**`, `backend/src/main/java/moadong/global/payload/**`
- 실행 환경 — `frontend/.npmrc`, `frontend/.nvmrc`, `frontend/package.json`, `frontend/package-lock.json`, 워크플로 파일 자체

PR의 Checks에서 `portal-chrome`을 열고 작업 요약에서 전체·성공·실패·취소·건너뜀·TODO 건수를 확인한다. 최종 TAP 집계가 불완전하면 건수 대신 —가 표시된다. 요약을 생성하기 전에 실패했다면 해당 단계의 로그를 확인한다. 검사 실패, 실행 중단, 빈 테스트 파일, 건너뜀 또는 TODO가 있으면 작업이 실패한다. 같은 PR에서 새 검사가 시작되면 이전 실행을 취소한다.

Ubuntu 24.04 실행기에 설치된 Google Chrome과 프론트엔드 잠금 파일의 Playwright를 사용한다. CI는 패키지 설치 스크립트를 실행하지 않는다. Gradle만 실행할 때는 Chrome 검사가 포함되지 않는다.

## 로컬 실행

- 같은 저장소에 `frontend/`와 `backend/`가 모두 있어야 한다.
- Google Chrome과 `frontend/.nvmrc`가 지정한 Node.js 버전을 사용한다.
- 저장소 루트에서 다음 명령을 실행한다. 이미 프론트엔드 의존성을 설치했다면 `npm ci`는 생략할 수 있다.

```sh
cd frontend
nvm use
npm ci
cd ../backend
node --test src/test/js/portal-report.test.cjs
node --test src/test/js/portal-info.test.cjs
```

첫 번째 명령은 집계 판정 로직을, 두 번째 명령은 포털 화면을 검사한다. 로컬에서 Node가 정상 종료해도 건너뜀과 TODO가 없는지 확인한다. CI는 마지막 TAP 집계를 별도로 검사한다.

Playwright는 프론트엔드의 설치 경로에서 불러온다. 모듈을 찾지 못하면 같은 작업 폴더의 `frontend`에서 의존성을 설치했는지 확인한다. 브라우저가 시작되지 않으면 Google Chrome 설치 여부와 실행 권한을 확인한다.

## 확인 범위

Chrome에서 실제 포털 HTML을 열고 조회와 저장 요청을 가로채 가상 응답을 반환한다. 서버 실행이나 계정이 필요하지 않다. 실패와 건너뜀이 모두 0인지 확인한다.

- 약력에서 변경한 항목만 PATCH로 보내고 SNS와 상세 소개를 보존하는지 검사한다.
- 공백과 빈 태그로 인한 오탐, 쉼표가 포함된 태그의 충돌 누락을 검사한다.
- 모집 기간은 한국 시간 기준으로 시작과 종료를 함께 보내고 직접 지운 항목만 null로 전송하는지 검사한다.
- 모집 대상과 외부 지원 URL의 원문을 보존하고 충돌한 항목별로 최신 값과 내 입력을 선택할 수 있는지 확인한다.
- 충돌을 확인한 뒤 저장 버튼을 다시 누를 때만 남은 변경분을 전송하는지 검사한다.
- 약력과 모집정보를 번갈아 수정할 때 서로의 초안과 조회 버전을 보호하는지 확인한다.
- 버전 충돌, 불완전한 응답, 재저장 시 초안과 조회 기준값이 유지되거나 갱신되는지 확인한다.

실제 API와 데이터베이스 동작은 이 모의 검사로 확인할 수 없다. 백엔드 테스트는 `backend`에서 `./gradlew test`로 별도 실행한다.
