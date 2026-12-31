# 관리자 차단 모달 Chrome 회귀 검사

관리자 계정 확인 안내가 일반 모달 위에 열렸을 때 Esc와 Tab이 아래 모달로 전달되지 않는지 검사한다. 네이티브 dialog와 대체 동작에서 중첩 안내를 닫는 순서, 포커스 복구, 복귀할 입력란이 사라진 경우도 확인한다.

## 로컬 실행

`frontend`에서 프로젝트 Node 버전을 선택하고 의존성을 설치한다. Playwright가 `channel: 'chrome'`으로 Google Chrome을 실행한다. Chrome이 없는 환경에서는 `npx --no-install playwright install chrome`으로 설치할 수 있다. 기존 Chrome이 설치되어 있다면 설치 단계는 생략한다.

```sh
nvm use
npm ci
npm run test:blocking-dialog
```

검사는 esbuild로 실제 컴포넌트를 메모리에 번들링하고 페이지 네트워크 요청을 차단한다. 개발 서버, 로그인 계정, Storybook은 필요하지 않다.

## CI와 실패 판정

Frontend CI는 Jest 다음에 TAP 판정과 Chrome 준비 절차를 검사한다. Ubuntu 러너에서 Playwright가 사용하는 `/opt/google/chrome/chrome`에 실행 권한이 있으면 설치를 생략한다. 없으면 프로젝트의 Playwright CLI로 Chrome 설치를 시도한다. 설치 후에도 실행할 수 없거나 버전 확인에 실패하면 검사를 중단한다. 준비와 실제 Chrome 검사를 합쳐 5분으로 제한한다.

아래 두 검사는 브라우저 없이 실행할 수 있다. 설치 분기 검사는 임시 디렉터리에서 가짜 실행 파일로 기존 설치, 신규 설치, 실행 권한 누락, 설치 실패, 설치 후 파일 누락, 버전 확인 실패를 재현한다.

```sh
node --test scripts/blocking-dialog-report.test.mjs
bash scripts/blocking-dialog-chrome.test.sh
```

- Chrome 실행 실패, 테스트 실패, 취소, 건너뜀, TODO가 있으면 실패한다.
- Node 20·22의 TAP 13 출력에서 중복 헤더·계획, 중단 선언, 빈 테스트 이름, 개별 SKIP·TODO, 중첩 결과와 비정상 집계를 거부한다.
- 단일 파일의 최상위 테스트가 최소 10건이어야 한다. TAP 계획, 순서대로 출력된 개별 결과, 최종 집계와 종료 코드를 함께 확인한다.
- 검사 추가 시 최소 건수를 높이고 판정 테스트도 갱신한다. 테스트 개수만으로 같은 수의 다른 사례로 교체된 상황은 감지할 수 없다.
- 실행 형식을 중첩 테스트나 여러 파일로 변경할 때는 TAP 판정 기준을 먼저 검토한다.
