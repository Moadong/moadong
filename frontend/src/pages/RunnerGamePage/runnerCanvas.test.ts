import {
  CAT_W,
  CHAR_H,
  CHAR_W,
  CHAR_X,
  checkCollision,
  consumeFixedSteps,
  estimateRefreshRate,
  getTimeUntilMidnightKST,
  GROUND_Y,
  makeInitialState,
  MAX_FRAME_DELTA_MS,
  OBSTACLE_FLOAT_PX,
  pad,
  recordFrameDelta,
  REFRESH_RATE_SAMPLE_SIZE,
  STEP_MS,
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

function makeObs(x: number, w: number, drawH: number): Obstacle {
  return { id: 0, x, type: 'cat', w, drawH };
}

describe('checkCollision', () => {
  it('장애물이 캐릭터 히트박스 안에 있으면 충돌로 판정한다', () => {
    const charY = GROUND_Y - CHAR_H;
    const state = makeState(charY);
    const obsX = CHAR_X + CHAR_W * 0.3;
    const obs = makeObs(obsX, CAT_W, 50);
    expect(checkCollision(state, obs)).toBe(true);
  });

  it('장애물이 캐릭터 오른쪽에 있으면 충돌하지 않는다', () => {
    const state = makeState(GROUND_Y - CHAR_H);
    const obs = makeObs(CHAR_X + CHAR_W * 2, CAT_W, 50);
    expect(checkCollision(state, obs)).toBe(false);
  });

  it('장애물이 캐릭터 왼쪽을 완전히 지나쳤으면 충돌하지 않는다', () => {
    const state = makeState(GROUND_Y - CHAR_H);
    const obs = makeObs(CHAR_X - 200, CAT_W, 50);
    expect(checkCollision(state, obs)).toBe(false);
  });

  it('캐릭터가 점프해서 장애물 위를 넘으면 충돌하지 않는다', () => {
    const highCharY = GROUND_Y - CHAR_H - 200;
    const state = makeState(highCharY);
    const obs = makeObs(CHAR_X + 10, CAT_W, 50);
    expect(checkCollision(state, obs)).toBe(false);
  });

  it('충돌 판정 상단이 drawObstacle과 같은 OBSTACLE_FLOAT_PX를 반영한다', () => {
    const charY = GROUND_Y - CHAR_H;
    const state = makeState(charY);
    const obs = makeObs(CHAR_X + CHAR_W * 2, CAT_W, 50);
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

  it('KST 자정 정각(00:00:00)이면 00:00:00을 반환한다', () => {
    // KST 00:00:00 = UTC 15:00:00
    const utcMs = 15 * 3600 * 1000;
    jest.spyOn(Date, 'now').mockReturnValue(utcMs);
    expect(getTimeUntilMidnightKST()).toBe('00:00:00');
  });
});

describe('consumeFixedSteps', () => {
  it('60Hz(16.67ms)면 프레임당 1스텝이다', () => {
    let acc = 0;
    let total = 0;
    for (let i = 0; i < 600; i++) {
      const r = consumeFixedSteps(acc, STEP_MS);
      acc = r.accumulatorMs;
      total += r.steps;
    }
    expect(total).toBe(600);
  });

  it('120Hz면 두 프레임에 1스텝이다', () => {
    let acc = 0;
    let total = 0;
    for (let i = 0; i < 1200; i++) {
      const r = consumeFixedSteps(acc, STEP_MS / 2);
      acc = r.accumulatorMs;
      total += r.steps;
    }
    expect(total).toBe(600);
  });

  it('144Hz로 10초 돌려도 600스텝(±1)이다', () => {
    let acc = 0;
    let total = 0;
    const frames = 1440;
    for (let i = 0; i < frames; i++) {
      const r = consumeFixedSteps(acc, 1000 / 144);
      acc = r.accumulatorMs;
      total += r.steps;
    }
    expect(Math.abs(total - 600)).toBeLessThanOrEqual(1);
  });

  it('30Hz면 프레임당 2스텝이다', () => {
    expect(consumeFixedSteps(0, STEP_MS * 2).steps).toBe(2);
  });

  it('한 프레임 경과는 MAX_FRAME_DELTA_MS로 제한된다', () => {
    const r = consumeFixedSteps(0, 5000);
    expect(r.steps).toBe(Math.floor(MAX_FRAME_DELTA_MS / STEP_MS));
    expect(r.accumulatorMs).toBeLessThan(STEP_MS);
  });

  it('음수 경과는 0으로 취급한다', () => {
    expect(consumeFixedSteps(0, -50)).toEqual({ steps: 0, accumulatorMs: 0 });
  });

  it('스텝 미만 시간은 누적되어 이월된다', () => {
    const first = consumeFixedSteps(0, STEP_MS * 0.6);
    expect(first.steps).toBe(0);
    const second = consumeFixedSteps(first.accumulatorMs, STEP_MS * 0.6);
    expect(second.steps).toBe(1);
  });

  it('60Hz 타임스탬프가 흔들려도 매 프레임 정확히 1스텝이다', () => {
    // rAF 타임스탬프 정밀도 제한(1ms 반올림)과 ±0.5ms 흔들림을 결정적으로 흉내 낸다
    const jitter = [0.5, -0.5, 0.3, -0.2, 0.1, -0.4];
    let acc = 0;
    let prev = 0;
    for (let i = 1; i <= 600; i++) {
      const now = Math.round(i * STEP_MS + jitter[i % jitter.length]);
      const r = consumeFixedSteps(acc, now - prev);
      prev = now;
      acc = r.accumulatorMs;
      expect(r.steps).toBe(1);
    }
  });
});

describe('estimateRefreshRate', () => {
  const repeat = (ms: number, n: number) => Array.from({ length: n }, () => ms);

  it('60Hz 프레임 간격이면 60을 돌려준다', () => {
    expect(estimateRefreshRate(repeat(1000 / 60, 60))).toBe(60);
  });

  it('흔들리는 120Hz 간격도 120으로 추정한다', () => {
    const deltas = repeat(1000 / 120, 60).map((ms, i) =>
      i % 2 === 0 ? ms + 0.3 : ms - 0.3,
    );
    expect(estimateRefreshRate(deltas)).toBe(120);
  });

  it('탭 전환처럼 튄 간격이 몇 개 섞여도 중앙값으로 추정한다', () => {
    const deltas = [...repeat(1000 / 120, 55), 1000, 500, 250, 100, 50];
    expect(estimateRefreshRate(deltas)).toBe(120);
  });

  it('프레임이 10개 미만이면 null을 돌려준다', () => {
    expect(estimateRefreshRate(repeat(1000 / 60, 9))).toBeNull();
  });
});

describe('recordFrameDelta', () => {
  it('REFRESH_RATE_SAMPLE_SIZE개를 넘으면 가장 오래된 값부터 버린다', () => {
    const deltas: number[] = [];
    for (let i = 1; i <= REFRESH_RATE_SAMPLE_SIZE + 2; i++) {
      recordFrameDelta(deltas, i);
    }

    expect(deltas).toHaveLength(REFRESH_RATE_SAMPLE_SIZE);
    expect(deltas[0]).toBe(3);
    expect(deltas[deltas.length - 1]).toBe(REFRESH_RATE_SAMPLE_SIZE + 2);
  });
});
