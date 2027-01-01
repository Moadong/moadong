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

export class LoginRetryRequired extends Error {
  constructor(
    readonly revision: number,
    readonly marker: string,
  ) {
    super('로그인 상태가 변경됐어요. 다시 로그인해 주세요.');
  }
}

export class LoginStateError extends AuthCheckUnavailable {
  constructor(readonly revision: number) {
    super();
    this.message = '로그인 정보를 저장하지 못했어요. 다시 로그인해 주세요.';
  }
}
