import { colors } from '@/styles/theme/colors';

export const W = 800;
export const H = 458;
export const GROUND_Y = H - 90;
export const BG_CLOUD_H = Math.round((167 / 642) * H); // ≈ 119px

export const CHAR_X = 85;
export const CHAR_W = 100;
export const CHAR_H = 150;

export const CAT_W = 55;
export const CAT_H = Math.round(CAT_W * (97 / 150)); // ≈ 36 (원본 150×97 비율)
export const CARD_W = 50;
export const CARD_H = Math.round(CARD_W * (132 / 141)); // ≈ 47 (원본 141×132 비율)

export const GRAVITY = 0.7;
export const JUMP_V = -15;
export const FRAME_DURATION = 5;
export const INITIAL_SPEED = 5;
export const OBS_SPAWN_MIN_PX = 350;
export const OBS_SPAWN_MAX_PX = 950;
export const SCORE_INTERVAL = 10;
export const MILESTONE_FLASH_TICKS = 50;

export const RETRO_FONT = "'Courier New', Courier, monospace";

const CANVAS_SKY_LEFT = '#FAFEFF';
const CANVAS_SKY_RIGHT = '#A5E8F3';

export type GameStatus = 'idle' | 'running' | 'gameover';

export interface Obstacle {
  id: number;
  x: number;
  type: 'cat' | 'card';
  w: number;
  h: number;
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
    bgX: 0,
    cloudX: 0,
    score: 0,
    scoreTick: 0,
    milestoneFlashTick: 0,
    newBestSoundPlayed: false,
    rafId: null,
  };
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
    ctx.drawImage(img, x, destY, step + 1, tileH);
  }
}

export function drawBackground(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  bgImg: HTMLImageElement | null,
  cloudImg: HTMLImageElement | null,
) {
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, CANVAS_SKY_LEFT);
  grad.addColorStop(1, CANVAS_SKY_RIGHT);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (cloudImg && cloudImg.complete && cloudImg.naturalWidth > 0) {
    const tileW = cloudImg.naturalWidth * (BG_CLOUD_H / cloudImg.naturalHeight);
    tileDraw(ctx, cloudImg, state.cloudX, 0, tileW, BG_CLOUD_H);
  }

  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    const tileW = bgImg.naturalWidth * (H / bgImg.naturalHeight);
    // bg.png는 GROUND_Y = H-128 기준으로 디자인됨 → 변경분만큼 아래로 이동
    const bgOffsetY = GROUND_Y - (H - 128);
    tileDraw(ctx, bgImg, state.bgX, bgOffsetY, tileW, H);
  }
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
    ctx.drawImage(img, obs.x, y, obs.w, drawH);
  }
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
) {
  ctx.textBaseline = 'top';
  ctx.textAlign = 'right';
  ctx.font = `bold 16px ${RETRO_FONT}`;

  if (bestScore > 0) {
    ctx.fillStyle = colors.gray[600];
    ctx.fillText(`HI ${pad(bestScore)}`, W - 16 - 52, 14);
  }

  const isFlashing =
    milestoneFlashTick > 0 && Math.floor(milestoneFlashTick / 4) % 2 === 0;

  if (isNewBest) {
    ctx.shadowColor = NEW_BEST_COLOR;
    ctx.shadowBlur = 10;
    ctx.fillStyle = NEW_BEST_COLOR;
  } else {
    ctx.fillStyle = isFlashing ? colors.primary[900] : colors.gray[800];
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
  const m = 0.2;
  const cx1 = CHAR_X + CHAR_W * m;
  const cy1 = state.charY + CHAR_H * m;
  const cx2 = CHAR_X + CHAR_W * (1 - m);
  const cy2 = state.charY + CHAR_H * (1 - m);

  const naturalRatio = obs.type === 'cat' ? 97 / 150 : 132 / 141;
  const obsH = Math.round(obs.w * getObsDrawScale(cssStretchX) * naturalRatio);
  const ox1 = obs.x + obs.w * m;
  const oy1 = GROUND_Y - obsH + obsH * m;
  const ox2 = obs.x + obs.w * (1 - m);
  const oy2 = GROUND_Y - obsH * m;

  return cx1 < ox2 && cx2 > ox1 && cy1 < oy2 && cy2 > oy1;
}
