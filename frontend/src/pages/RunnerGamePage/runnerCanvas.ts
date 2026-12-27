import { colors } from '@/styles/theme/colors';

export const W = 800;
export const H = 458;
export const GROUND_Y = H - 90;
export const BG_CLOUD_H = Math.round((167 / 642) * H);

export const CHAR_X = 85;
export const CHAR_W = 100;
export const CHAR_H = 150;

export const CAT_W = 55;
export const CAT_H = Math.round(CAT_W * (97 / 150));
export const CARD_W = 50;
export const CARD_H = Math.round(CARD_W * (132 / 141));

export const GRAVITY = 1.1;
export const JUMP_V = -16;
export const FRAME_DURATION = 5;
/** 시뮬레이션 1스텝의 길이(ms). 60스텝/초 고정 — 점수 6점/초 기준이다. */
export const STEP_MS = 1000 / 60;
/** 한 프레임에서 인정하는 최대 경과 시간(ms). 백그라운드 탭 복귀 시 몰아치기 방지 */
export const MAX_FRAME_DELTA_MS = 100;
/**
 * 스텝 경계 허용 오차(ms). 60Hz에서 누적값이 스텝 경계에 붙어 있으면 rAF 타임스탬프의
 * 미세한 흔들림만으로 프레임당 0스텝·2스텝이 번갈아 나온다. 경계를 이만큼 앞당겨
 * 흔들림을 흡수한다. 누적값이 [-허용 오차, STEP_MS - 허용 오차) 안에 머물러 장기 속도는 같다.
 */
export const STEP_TOLERANCE_MS = 2;
export const INITIAL_SPEED = 6;
export const MAX_SPEED = 15;
export const OBS_SPAWN_MIN_PX = 350;
export const OBS_SPAWN_MAX_PX = 950;
export const SCORE_INTERVAL = 10;
export const MILESTONE_FLASH_TICKS = 90;
export const ITEM_SCORE_START = 800;
export const ITEM_W = 44;
export const ITEM_H = 44;
export const OBSTACLE_FLOAT_PX = 14;
export const ITEM_Y = GROUND_Y - CHAR_H - 60;
export const ITEM_SPAWN_BUFFER_FRAMES = 80;
export const CAT_NATURAL_RATIO = 97 / 150;
export const CARD_NATURAL_RATIO = 132 / 141;

export const RETRO_FONT = "'Courier New', Courier, monospace";

export const SUNSET_SCORE = 100;
export const CYCLE_HALF = 300;

const SKY_H_LEFT = '#FAFEFF';
const SKY_H_RIGHT = '#A5E8F3';

// 상단을 파란 계열로 유지해 연파랑 → 회색 경로를 방지
const SKY_OVL_TOP_SUNSET = '#1A3A6E';
const SKY_OVL_BOT_SUNSET = '#FF7A2E';
const SKY_OVL_TOP_NIGHT = '#050B1F';
const SKY_OVL_BOT_NIGHT = '#0D1A44';

const HUD_SCORE_NIGHT = '#F0E6CC';
const HUD_HI_NIGHT = '#8899AA';

// 달 위치 및 픽셀 아트 패턴
const MOON_X = W * 0.78;
const MOON_Y = H * 0.17;
const MOON_R = 28;
const MOON_PIXELS = [
  [0, 0, 1, 1, 1, 0, 0],
  [0, 1, 1, 1, 1, 1, 0],
  [1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1],
  [0, 1, 1, 1, 1, 1, 0],
  [0, 0, 1, 1, 1, 0, 0],
];

const STARS: [number, number, number][] = (() => {
  const f = (s: number) => {
    const x = Math.sin(s) * 10000;
    return x - Math.floor(x);
  };
  return Array.from({ length: 50 }, (_, i) => [
    f(i * 7 + 1) * W,
    f(i * 7 + 2) * (GROUND_Y * 0.65),
    f(i * 7 + 3) * Math.PI * 2,
  ]);
})();

const COLLISION_MARGIN = 0.2;

export type GameStatus = 'idle' | 'running' | 'gameover' | 'paused';

export interface Obstacle {
  id: number;
  x: number;
  type: 'cat' | 'card';
  w: number;
  drawH: number;
}

export interface Item {
  id: number;
  x: number;
  y: number;
}

export interface GameState {
  status: GameStatus;
  charY: number;
  charVY: number;
  isJumping: boolean;
  frameIndex: number;
  frameTick: number;
  speed: number;
  obstacles: Obstacle[];
  nextObsIn: number;
  obsId: number;
  items: Item[];
  itemId: number;
  lastItemMilestone: number;
  pendingItem: boolean;
  bgX: number;
  cloudX: number;
  score: number;
  scoreTick: number;
  milestoneFlashTick: number;
  speedFlashTick: number;
  speedFlashDelta: number;
  newBestSoundPlayed: boolean;
  rafId: number | null;
}

export function makeInitialState(): GameState {
  return {
    status: 'idle',
    charY: GROUND_Y - CHAR_H,
    charVY: 0,
    isJumping: false,
    frameIndex: 0,
    frameTick: 0,
    speed: INITIAL_SPEED,
    obstacles: [],
    nextObsIn: 200,
    obsId: 0,
    items: [],
    itemId: 0,
    lastItemMilestone: 0,
    pendingItem: false,
    bgX: 0,
    cloudX: 0,
    score: 0,
    scoreTick: 0,
    milestoneFlashTick: 0,
    speedFlashTick: 0,
    speedFlashDelta: 0,
    newBestSoundPlayed: false,
    rafId: null,
  };
}

export function getNightFactor(score: number): number {
  if (score < SUNSET_SCORE) return 0;
  const elapsed = score - SUNSET_SCORE;
  const phase = elapsed % (CYCLE_HALF * 2);
  if (phase < CYCLE_HALF) return phase / CYCLE_HALF;
  return 1 - (phase - CYCLE_HALF) / CYCLE_HALF;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(c1: string, c2: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(c1);
  const [r2, g2, b2] = hexToRgb(c2);
  return `rgb(${Math.round(r1 + (r2 - r1) * t)},${Math.round(g1 + (g2 - g1) * t)},${Math.round(b1 + (b2 - b1) * t)})`;
}

export function tileDraw(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  scrollX: number,
  destY: number,
  tileW: number,
  tileH: number,
) {
  const step = Math.ceil(tileW);
  const offset = Math.floor(((scrollX % tileW) + tileW) % tileW);
  for (let x = -offset; x < W; x += step) {
    ctx.drawImage(img, Math.round(x), destY, step + 1, tileH);
  }
}

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  bgImg: HTMLImageElement | null,
  cloudImg: HTMLImageElement | null,
) {
  const nf = getNightFactor(state.score);

  const hGrad = ctx.createLinearGradient(0, 0, W, 0);
  hGrad.addColorStop(0, SKY_H_LEFT);
  hGrad.addColorStop(1, SKY_H_RIGHT);
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, W, H);

  if (nf > 0) {
    const vGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    vGrad.addColorStop(0, lerpColor(SKY_OVL_TOP_SUNSET, SKY_OVL_TOP_NIGHT, nf));
    vGrad.addColorStop(1, lerpColor(SKY_OVL_BOT_SUNSET, SKY_OVL_BOT_NIGHT, nf));
    ctx.save();
    ctx.globalAlpha = nf;
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  if (nf > 0.35) {
    const starAlpha = Math.min((nf - 0.35) / 0.3, 1);
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    for (const [x, y, phase] of STARS) {
      const twinkle = 0.5 + 0.5 * Math.sin(state.bgX * 0.015 + phase);
      ctx.globalAlpha = starAlpha * (0.3 + 0.7 * twinkle);
      ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
    ctx.restore();
  }

  if (nf > 0.3) {
    const moonAlpha = Math.min((nf - 0.3) / 0.35, 1);
    const ps = Math.round((MOON_R * 2) / MOON_PIXELS.length);
    const moonLeft = Math.round(MOON_X - MOON_R);
    const moonTop = Math.round(MOON_Y - MOON_R);
    ctx.save();
    ctx.globalAlpha = moonAlpha;
    const glow = ctx.createRadialGradient(
      MOON_X,
      MOON_Y,
      0,
      MOON_X,
      MOON_Y,
      MOON_R * 2.5,
    );
    glow.addColorStop(0, 'rgba(255,238,180,0.25)');
    glow.addColorStop(1, 'rgba(255,238,180,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(
      MOON_X - MOON_R * 2.5,
      MOON_Y - MOON_R * 2.5,
      MOON_R * 5,
      MOON_R * 5,
    );
    ctx.fillStyle = '#FFEEAD';
    for (let row = 0; row < MOON_PIXELS.length; row++) {
      for (let col = 0; col < MOON_PIXELS[row].length; col++) {
        if (MOON_PIXELS[row][col]) {
          ctx.fillRect(moonLeft + col * ps, moonTop + row * ps, ps, ps);
        }
      }
    }
    ctx.restore();
  }

  if (cloudImg && cloudImg.complete && cloudImg.naturalWidth > 0) {
    const cloudAlpha = nf > 0.5 ? Math.max(1 - (nf - 0.5) * 2.5, 0) : 1;
    if (cloudAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = cloudAlpha;
      const tileW =
        cloudImg.naturalWidth * (BG_CLOUD_H / cloudImg.naturalHeight);
      tileDraw(ctx, cloudImg, state.cloudX, 0, tileW, BG_CLOUD_H);
      ctx.restore();
    }
  }

  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    const tileW = bgImg.naturalWidth * (H / bgImg.naturalHeight);
    const bgOffsetY = GROUND_Y - (H - 128);

    if (bgOffsetY > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, bgOffsetY);
      ctx.clip();
      tileDraw(ctx, bgImg, state.bgX, 0, tileW, H);
      ctx.restore();
    }

    tileDraw(ctx, bgImg, state.bgX, bgOffsetY, tileW, H);
  }
}

export function drawNightTint(
  ctx: CanvasRenderingContext2D,
  nightFactor: number,
) {
  if (nightFactor <= 0) return;
  ctx.save();
  ctx.globalAlpha = nightFactor * 0.5;
  ctx.fillStyle = '#050B1F';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

const MOBILE_CHAR_SCALE = 1.1;
export const MOBILE_OBS_SCALE = 1.4;
const MOBILE_STRETCH_THRESHOLD = 1.2;

function getCharDrawScale(cssStretchX: number): number {
  return cssStretchX < MOBILE_STRETCH_THRESHOLD
    ? MOBILE_CHAR_SCALE
    : cssStretchX;
}

export function getObsDrawScale(cssStretchX: number): number {
  return cssStretchX < MOBILE_STRETCH_THRESHOLD
    ? MOBILE_OBS_SCALE
    : cssStretchX;
}

export function drawCharacter(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  images: (HTMLImageElement | null)[],
  gameoverImg: HTMLImageElement | null,
  cssStretchX: number,
) {
  const img =
    state.status === 'gameover' ? gameoverImg : images[state.frameIndex];
  if (img && img.complete && img.naturalWidth > 0) {
    const isMobile = cssStretchX < 1.2;
    const scale = getCharDrawScale(cssStretchX);
    const drawW = isMobile
      ? Math.round(CHAR_W * scale)
      : Math.round(CHAR_W / cssStretchX);
    const drawH = isMobile ? Math.round(CHAR_H * scale) : CHAR_H;
    const drawX = CHAR_X + Math.round((CHAR_W - drawW) / 2);
    const drawY = state.charY + CHAR_H - drawH + (isMobile ? 8 : 0);
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  }
}

export function drawObstacle(
  ctx: CanvasRenderingContext2D,
  obs: Obstacle,
  catImg: HTMLImageElement | null,
  cardImg: HTMLImageElement | null,
) {
  const y = GROUND_Y - obs.drawH - OBSTACLE_FLOAT_PX;
  const img = obs.type === 'cat' ? catImg : cardImg;
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, obs.x, y, obs.w, obs.drawH);
  }
}

export function drawItem(
  ctx: CanvasRenderingContext2D,
  item: Item,
  img: HTMLImageElement | null,
) {
  if (!img || !img.complete || img.naturalWidth === 0) return;
  ctx.drawImage(img, item.x, item.y, ITEM_W, ITEM_H);
}

export function checkItemCollect(state: GameState, item: Item): boolean {
  const cx1 = CHAR_X + CHAR_W * COLLISION_MARGIN;
  const cy1 = state.charY + CHAR_H * COLLISION_MARGIN;
  const cx2 = CHAR_X + CHAR_W * (1 - COLLISION_MARGIN);
  const cy2 = state.charY + CHAR_H * (1 - COLLISION_MARGIN);

  const ix1 = item.x + ITEM_W * COLLISION_MARGIN;
  const iy1 = item.y + ITEM_H * COLLISION_MARGIN;
  const ix2 = item.x + ITEM_W * (1 - COLLISION_MARGIN);
  const iy2 = item.y + ITEM_H * (1 - COLLISION_MARGIN);

  return cx1 < ix2 && cx2 > ix1 && cy1 < iy2 && cy2 > iy1;
}

export function pad(n: number): string {
  return String(n).padStart(5, '0');
}

export function getTimeUntilNextMondayKST(): string {
  const KST_OFFSET = 9 * 60 * 60 * 1000;
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const nowKST = Date.now() + KST_OFFSET;
  const kstDay = Math.floor(nowKST / MS_PER_DAY);
  const dayOfWeek = (kstDay + 3) % 7; // 0=월 ... 6=일
  const daysUntilMonday = 7 - dayOfWeek;
  const msSinceMidnight = nowKST % MS_PER_DAY;
  const diff =
    msSinceMidnight === 0
      ? daysUntilMonday * MS_PER_DAY
      : (daysUntilMonday - 1) * MS_PER_DAY + (MS_PER_DAY - msSinceMidnight);
  const d = Math.floor(diff / MS_PER_DAY);
  const h = Math.floor((diff % MS_PER_DAY) / (1000 * 60 * 60));
  const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const s = Math.floor((diff % (1000 * 60)) / 1000);
  return d > 0
    ? `${d}일 ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const NEW_BEST_COLOR = colors.secondary[5].main;

export function drawHUD(
  ctx: CanvasRenderingContext2D,
  score: number,
  bestScore: number,
  milestoneFlashTick: number,
  isNewBest: boolean,
  nightFactor: number,
) {
  ctx.textBaseline = 'top';
  ctx.textAlign = 'right';
  ctx.font = `bold 16px ${RETRO_FONT}`;

  if (bestScore > 0) {
    ctx.fillStyle =
      nightFactor > 0
        ? lerpColor(colors.gray[600], HUD_HI_NIGHT, nightFactor)
        : colors.gray[600];
    ctx.fillText(`HI ${pad(bestScore)}`, W - 16 - 52, 14);
  }

  const isFlashing =
    milestoneFlashTick > 0 && Math.floor(milestoneFlashTick / 4) % 2 === 0;

  if (isNewBest) {
    ctx.shadowColor = NEW_BEST_COLOR;
    ctx.shadowBlur = 10;
    ctx.fillStyle = NEW_BEST_COLOR;
  } else {
    const scoreColor =
      nightFactor > 0
        ? lerpColor(colors.gray[800], HUD_SCORE_NIGHT, nightFactor)
        : colors.gray[800];
    ctx.fillStyle = isFlashing ? colors.primary[900] : scoreColor;
  }
  ctx.fillText(pad(score), W - 16, 14);
  ctx.shadowBlur = 0;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

export function drawMilestoneText(
  ctx: CanvasRenderingContext2D,
  score: number,
  flashTick: number,
) {
  if (flashTick <= 0) return;
  const alpha = flashTick / MILESTONE_FLASH_TICKS;
  const milestone = Math.floor(score / 100) * 100;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${Math.round(22 + (1 - alpha) * 8)}px ${RETRO_FONT}`;
  ctx.fillStyle = colors.primary[900];
  ctx.fillText(`${milestone}m!`, W / 2, 52);
  ctx.restore();
}

export function drawSpeedText(
  ctx: CanvasRenderingContext2D,
  flashTick: number,
  delta: number,
) {
  if (flashTick <= 0) return;
  const alpha = flashTick / MILESTONE_FLASH_TICKS;
  const isUp = delta > 0;
  const label = isUp ? `SPEED UP +${delta}` : `SPEED DOWN ${delta}`;
  const color = isUp ? colors.secondary[5].main : colors.primary[900];

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${Math.round(22 + (1 - alpha) * 8)}px ${RETRO_FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(label, W / 2, H / 2);
  ctx.restore();
}

export function drawOverlay(ctx: CanvasRenderingContext2D, status: GameStatus) {
  ctx.fillStyle = `${colors.base.black}85`;
  ctx.fillRect(0, 0, W, H);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (status === 'idle') {
    ctx.fillStyle = colors.base.white;
    ctx.font = `bold 32px ${RETRO_FONT}`;
    ctx.fillText('MOADONG RUNNER', W / 2, H / 2 - 22);
    ctx.font = `15px ${RETRO_FONT}`;
    ctx.fillStyle = `${colors.base.white}BF`;
    ctx.fillText('PRESS ANY KEY / CLICK TO START', W / 2, H / 2 + 18);
  } else if (status === 'paused') {
    ctx.fillStyle = colors.base.white;
    ctx.font = `bold 32px ${RETRO_FONT}`;
    ctx.fillText('PAUSED', W / 2, H / 2 - 22);
    ctx.font = `15px ${RETRO_FONT}`;
    ctx.fillStyle = `${colors.base.white}BF`;
    ctx.fillText('PRESS ANY KEY / CLICK TO RESUME', W / 2, H / 2 + 18);
  } else {
    ctx.fillStyle = colors.base.white;
    ctx.font = `bold 36px ${RETRO_FONT}`;
    ctx.fillText('GAME OVER', W / 2, H / 2 - 22);
    ctx.font = `14px ${RETRO_FONT}`;
    ctx.fillStyle = `${colors.base.white}BF`;
    ctx.fillText('PRESS ANY KEY / CLICK TO RESTART', W / 2, H / 2 + 18);
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

export function checkCollision(state: GameState, obs: Obstacle): boolean {
  const cx1 = CHAR_X + CHAR_W * COLLISION_MARGIN;
  const cy1 = state.charY + CHAR_H * COLLISION_MARGIN;
  const cx2 = CHAR_X + CHAR_W * (1 - COLLISION_MARGIN);
  const cy2 = state.charY + CHAR_H * (1 - COLLISION_MARGIN);

  const obsDrawY = GROUND_Y - obs.drawH - OBSTACLE_FLOAT_PX;
  const ox1 = obs.x + obs.w * COLLISION_MARGIN;
  const oy1 = obsDrawY + obs.drawH * COLLISION_MARGIN;
  const ox2 = obs.x + obs.w * (1 - COLLISION_MARGIN);
  const oy2 = obsDrawY + obs.drawH * (1 - COLLISION_MARGIN);

  return cx1 < ox2 && cx2 > ox1 && cy1 < oy2 && cy2 > oy1;
}

/**
 * 누적 시간(accumulatorMs)에 이번 프레임 경과(deltaMs)를 더해 실행할 고정 스텝 수를 구한다.
 * deltaMs는 [0, MAX_FRAME_DELTA_MS]로 제한되고, 남은 시간은 다음 프레임으로 이월된다.
 * 경계는 STEP_TOLERANCE_MS만큼 앞당겨 판정하므로 이월값은 음수일 수 있다.
 */
export function consumeFixedSteps(
  accumulatorMs: number,
  deltaMs: number,
): { steps: number; accumulatorMs: number } {
  const clamped = Math.min(Math.max(deltaMs, 0), MAX_FRAME_DELTA_MS);
  const total = accumulatorMs + clamped;
  const steps = Math.max(Math.floor((total + STEP_TOLERANCE_MS) / STEP_MS), 0);
  return { steps, accumulatorMs: total - steps * STEP_MS };
}

/** 주사율 추정에 쓰는 최근 프레임 간격 최대 개수 */
export const REFRESH_RATE_SAMPLE_SIZE = 60;
/** 이보다 표본이 적으면 주사율을 추정하지 않는다 */
const MIN_REFRESH_RATE_SAMPLES = 10;

/** 프레임 간격을 쌓고, REFRESH_RATE_SAMPLE_SIZE개를 넘으면 가장 오래된 값부터 버린다 */
export function recordFrameDelta(frameDeltasMs: number[], deltaMs: number) {
  frameDeltasMs.push(deltaMs);
  if (frameDeltasMs.length > REFRESH_RATE_SAMPLE_SIZE) frameDeltasMs.shift();
}

/**
 * 최근 rAF 프레임 간격(ms)으로 화면 주사율(Hz)을 추정한다.
 * 기기 사양이 아니라 rAF가 실제로 돈 빈도다(저전력 모드·프레임 드롭·웹뷰 스로틀링이면 낮게 나온다).
 * 탭 전환·로딩으로 튄 간격에 흔들리지 않게 중앙값을 쓴다. 표본이 모자라면 null.
 */
export function estimateRefreshRate(frameDeltasMs: number[]): number | null {
  if (frameDeltasMs.length < MIN_REFRESH_RATE_SAMPLES) return null;
  const sorted = [...frameDeltasMs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return median > 0 ? Math.round(1000 / median) : null;
}
