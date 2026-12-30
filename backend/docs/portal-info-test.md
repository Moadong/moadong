# 운영자 포털 약력 저장 회귀 테스트

`edit.html`의 약력 저장이나 동아리 정보 API 응답을 변경할 때 실행한다. 백엔드 Gradle 테스트와 PR CI에서 이 Chrome 검사를 자동으로 실행하지 않으므로 PR 검증란에 결과를 따로 남긴다.

## 실행 준비

- 같은 저장소에 `frontend/`와 `backend/`가 모두 있어야 한다.
- Google Chrome과 `frontend/.nvmrc`가 지정한 Node.js 버전을 사용한다.
- 저장소 루트에서 다음 명령을 실행한다. 이미 프론트엔드 의존성을 설치했다면 `npm ci`는 생략할 수 있다.

```sh
cd frontend
nvm use
npm ci
cd ../backend
node --test src/test/js/portal-info.test.cjs
```

Playwright는 프론트엔드의 설치 경로에서 불러온다. 모듈을 찾지 못하면 같은 작업 폴더의 `frontend`에서 의존성을 설치했는지 확인한다. 브라우저가 시작되지 않으면 Google Chrome 설치 여부와 실행 권한을 확인한다.

## 확인 범위

Chrome에서 실제 포털 HTML을 열고 조회와 저장 요청을 가로채 가상 응답을 반환한다. 서버 실행이나 계정이 필요하지 않다. 실패와 건너뜀이 모두 0인지 확인한다.

- 약력에서 변경한 항목만 PATCH로 보내고 SNS와 상세 소개를 보존하는지 검사한다.
- 공백과 빈 태그로 인한 오탐, 쉼표가 포함된 태그의 충돌 누락을 검사한다.
- 버전 충돌, 불완전한 응답, 재저장 시 초안과 조회 기준값이 유지되거나 갱신되는지 확인한다.

실제 API와 데이터베이스 동작은 이 모의 검사로 확인할 수 없다. 백엔드 테스트는 `backend`에서 `./gradlew test`로 별도 실행한다.
