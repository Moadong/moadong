export class AuthCheckUnavailable extends Error {
  constructor() {
    super('계정을 확인할 수 없어요. 잠시 후 다시 시도해주세요.');
  }
}

export class AdminSessionChanged extends Error {
  constructor() {
    super('계정이 변경됐어요. 편집하던 계정으로 다시 로그인해 주세요.');
  }
}
