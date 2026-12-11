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
export const INITIAL_SPEED = 6;
export const MAX_SPEED = 15;
export const OBS_SPAWN_MIN_PX = 350;
export const OBS_SPAWN_MAX_PX = 950;
export const SCORE_INTERVAL = 10;
export const MILESTONE_FLASH_TICKS = 50;
export const ITEM_SCORE_START = 900;
export const ITEM_W = 44;
export const ITEM_H = 44;

export const RETRO_FONT = "'Courier New', Courier, monospace";

// 낮→노을→밤 전환 점수 구간 (삼각파 반복)
export const SUNSET_SCORE = 100;
export const CYCLE_HALF = 300; // 반주기: 낮→밤 300점, 밤→낮 300점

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

// 별 위치 고정 생성 (시드 기반 의사난수)
const STARS: [number, number, number][] = (() => {
  const f = (s: number) => {
    const x = Math.sin(s) * 10000;
    return x - Math.floor(x);
  };
  return Array.from({ length: 50 }, (_, i) => [
    f(i * 7 + 1) * W,
    f(i * 7 + 2) * (GROUND_Y * 0.65),
    f(i * 7 + 3) * Math.PI * 2, // 반짝임 위상
  ]);
})();

export type GameStatus = 'idle' | 'running' | 'gameover';

export interface Obstacle {
  id: number;
  x: number;
  type: 'cat' | 'card';
  w: number;
  h: number;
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
  bgX: number;
  cloudX: number;
  score: number;
  scoreTick: number;
  milestoneFlashTick: number;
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
    bgX: 0,
    cloudX: 0,
    score: 0,
    scoreTick: 0,
    milestoneFlashTick: 0,
    newBestSoundPlayed: false,
    rafId: null,
  };
}

/** 0 = 낮, 1 = 완전한 밤. SUNSET_SCORE 이전은 항상 낮, 이후는 삼각파로 반복 */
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

  // 별 (nf > 0.35 부터 등장)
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

  // 달 (nf > 0.3 부터 등장, 픽셀 아트)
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

  // 구름 (밤이 될수록 사라짐)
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

    // 상단 갭(y=0~bgOffsetY)을 bg.png 최상단으로 채워 색 띠 제거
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
const MOBILE_OBS_SCALE = 1.4;

function getCharDrawScale(cssStretchX: number): number {
  return cssStretchX < 1.2 ? MOBILE_CHAR_SCALE : cssStretchX;
}

function getObsDrawScale(cssStretchX: number): number {
  return cssStretchX < 1.2 ? MOBILE_OBS_SCALE : cssStretchX;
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
    // 발 위치를 charY + CHAR_H에 고정해 점프 중에도 바닥 기준이 흔들리지 않도록
    const drawY = state.charY + CHAR_H - drawH + (isMobile ? 8 : 0);
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
  }
}

export function drawObstacle(
  ctx: CanvasRenderingContext2D,
  obs: Obstacle,
  catImg: HTMLImageElement | null,
  cardImg: HTMLImageElement | null,
  cssStretchX: number,
) {
  const naturalRatio = obs.type === 'cat' ? 97 / 150 : 132 / 141;
  const drawH = Math.round(obs.w * getObsDrawScale(cssStretchX) * naturalRatio);
  const y = GROUND_Y - drawH - 14;
  const img = obs.type === 'cat' ? catImg : cardImg;
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, Math.round(obs.x), y, obs.w, drawH);
  }
}

export function drawItem(
  ctx: CanvasRenderingContext2D,
  item: Item,
  img: HTMLImageElement | null,
) {
  if (!img || !img.complete || img.naturalWidth === 0) return;
  ctx.drawImage(img, Math.round(item.x), Math.round(item.y), ITEM_W, ITEM_H);
}

export function checkItemCollect(state: GameState, item: Item): boolean {
  const margin = 0.2;
  const cx1 = CHAR_X + CHAR_W * margin;
  const cy1 = state.charY + CHAR_H * margin;
  const cx2 = CHAR_X + CHAR_W * (1 - margin);
  const cy2 = state.charY + CHAR_H * (1 - margin);

  const ix1 = item.x + ITEM_W * margin;
  const iy1 = item.y + ITEM_H * margin;
  const ix2 = item.x + ITEM_W * (1 - margin);
  const iy2 = item.y + ITEM_H * (1 - margin);

  return cx1 < ix2 && cx2 > ix1 && cy1 < iy2 && cy2 > iy1;
}

export function pad(n: number): string {
  return String(n).padStart(5, '0');
}

export function getTimeUntilMidnightKST(): string {
  const KST_OFFSET = 9 * 60 * 60 * 1000;
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const nowKST = Date.now() + KST_OFFSET;
  const diff = (MS_PER_DAY - (nowKST % MS_PER_DAY)) % MS_PER_DAY;
  const h = Math.floor(diff / (1000 * 60 * 60));
  const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const s = Math.floor((diff % (1000 * 60)) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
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

export function checkCollision(
  state: GameState,
  obs: Obstacle,
  cssStretchX: number,
): boolean {
  const margin = 0.2;
  const cx1 = CHAR_X + CHAR_W * margin;
  const cy1 = state.charY + CHAR_H * margin;
  const cx2 = CHAR_X + CHAR_W * (1 - margin);
  const cy2 = state.charY + CHAR_H * (1 - margin);

  const naturalRatio = obs.type === 'cat' ? 97 / 150 : 132 / 141;
  const obsH = Math.round(obs.w * getObsDrawScale(cssStretchX) * naturalRatio);
  const ox1 = obs.x + obs.w * margin;
  const oy1 = GROUND_Y - obsH + obsH * margin;
  const ox2 = obs.x + obs.w * (1 - margin);
  const oy2 = GROUND_Y - obsH * margin;

  return cx1 < ox2 && cx2 > ox1 && cy1 < oy2 && cy2 > oy1;
}
