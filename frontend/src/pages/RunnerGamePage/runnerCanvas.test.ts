import {
  CHAR_H,
  CHAR_W,
  CHAR_X,
  checkCollision,
  getTimeUntilMidnightKST,
  GROUND_Y,
  makeInitialState,
  pad,
  type GameState,
  type Obstacle,
} from './runnerCanvas';

describe('makeInitialState', () => {
  it('idle 상태로 초기화된다', () => {
    const state = makeInitialState();
    expect(state.status).toBe('idle');
  });

  it('캐릭터 Y는 지면 위에 위치한다', () => {
    const state = makeInitialState();
    expect(state.charY).toBe(GROUND_Y - CHAR_H);
  });

  it('속도·점수·장애물이 초기값이다', () => {
    const state = makeInitialState();
    expect(state.score).toBe(0);
    expect(state.obstacles).toHaveLength(0);
    expect(state.isJumping).toBe(false);
  });
});

describe('pad', () => {
  it('5자리 미만 숫자를 0으로 채운다', () => {
    expect(pad(0)).toBe('00000');
    expect(pad(42)).toBe('00042');
    expect(pad(999)).toBe('00999');
  });

  it('5자리 숫자는 그대로 반환한다', () => {
    expect(pad(12345)).toBe('12345');
  });
});

// 충돌 감지 헬퍼 — 캐릭터와 장애물이 겹치는 위치로 state/obs를 만든다
function makeState(charY: number): GameState {
  return { ...makeInitialState(), charY };
}

function makeObs(x: number, w: number, h: number): Obstacle {
  return { id: 0, x, type: 'cat', w, h };
}

describe('checkCollision', () => {
  // 캐릭터 중심 (20% 여백 적용 후):
  //   cx1 = CHAR_X + CHAR_W * 0.2
  //   cy1 = charY  + CHAR_H * 0.2  (charY = GROUND_Y - CHAR_H)
  //   cx2 = CHAR_X + CHAR_W * 0.8
  //   cy2 = charY  + CHAR_H * 0.8

  it('장애물이 캐릭터 히트박스 안에 있으면 충돌로 판정한다', () => {
    const charY = GROUND_Y - CHAR_H;
    const state = makeState(charY);
    // 캐릭터 히트박스 중앙에 장애물 배치
    const obsX = CHAR_X + CHAR_W * 0.3;
    const obsH = CHAR_H * 0.5;
    const obs = makeObs(obsX, CHAR_W * 0.3, obsH);
    expect(checkCollision(state, obs)).toBe(true);
  });

  it('장애물이 캐릭터 오른쪽에 있으면 충돌하지 않는다', () => {
    const state = makeState(GROUND_Y - CHAR_H);
    const obs = makeObs(CHAR_X + CHAR_W * 2, 60, 80);
    expect(checkCollision(state, obs)).toBe(false);
  });

  it('장애물이 캐릭터 왼쪽을 완전히 지나쳤으면 충돌하지 않는다', () => {
    const state = makeState(GROUND_Y - CHAR_H);
    const obs = makeObs(CHAR_X - 200, 60, 80);
    expect(checkCollision(state, obs)).toBe(false);
  });

  it('캐릭터가 점프해서 장애물 위를 넘으면 충돌하지 않는다', () => {
    // 캐릭터를 충분히 높이 올린다 (히트박스가 장애물 위에 있도록)
    const highCharY = GROUND_Y - CHAR_H - 200;
    const state = makeState(highCharY);
    // 장애물은 지면 근처
    const obs = makeObs(CHAR_X + 10, 60, 80);
    expect(checkCollision(state, obs)).toBe(false);
  });
});

describe('getTimeUntilMidnightKST', () => {
  afterEach(() => jest.restoreAllMocks());

  it('KST 자정 직전(23:59:59)이면 00:00:01을 반환한다', () => {
    // KST 23:59:59 = UTC 14:59:59
    // Date.now() UTC ms: 14h59m59s = (14*3600 + 59*60 + 59) * 1000 = 53999000
    const utcMs = (14 * 3600 + 59 * 60 + 59) * 1000;
    jest.spyOn(Date, 'now').mockReturnValue(utcMs);
    expect(getTimeUntilMidnightKST()).toBe('00:00:01');
  });

  it('KST 자정 직후(00:00:01)이면 23:59:59를 반환한다', () => {
    // KST 00:00:01 = UTC 15:00:01 전날
    // Date.now() UTC ms: 15h0m1s = (15*3600 + 1) * 1000 = 54001000
    const utcMs = (15 * 3600 + 1) * 1000;
    jest.spyOn(Date, 'now').mockReturnValue(utcMs);
    expect(getTimeUntilMidnightKST()).toBe('23:59:59');
  });

  it('KST 12:00:00이면 12:00:00을 반환한다', () => {
    // KST 12:00:00 = UTC 03:00:00
    const utcMs = 3 * 3600 * 1000;
    jest.spyOn(Date, 'now').mockReturnValue(utcMs);
    expect(getTimeUntilMidnightKST()).toBe('12:00:00');
  });

  it('HH:MM:SS 형식으로 반환한다', () => {
    jest.spyOn(Date, 'now').mockReturnValue(0); // UTC 00:00:00 = KST 09:00:00
    const result = getTimeUntilMidnightKST();
    expect(result).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });
});
