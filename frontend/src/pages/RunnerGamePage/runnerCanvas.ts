import { colors } from '@/styles/theme/colors';

export const W = 800;
export const H = 458;
export const GROUND_Y = H - 128; // 330
export const BG_CLOUD_H = Math.round((167 / 642) * H); // ≈ 119px

export const CHAR_X = 85;
export const CHAR_W = 100;
export const CHAR_H = 150;

export const CAT_W = 75;
// 캔버스 내부 800px → 표시 1180px (×1.475) 가로 늘어남을 보정해 원본(150×97) 비율 유지
export const CAT_H = Math.round(CAT_W * (1180 / 800) * (97 / 150)); // ≈ 72
export const CARD_W = 70;
// 캔버스 내부 800px → 표시 1180px (×1.475) 가로 늘어남을 보정해 원본(141×132) 비율 유지
export const CARD_H = Math.round(CARD_W * (1180 / 800) * (132 / 141)); // ≈ 97

export const GRAVITY = 0.7;
export const JUMP_V = -15;
export const FRAME_DURATION = 5;
export const INITIAL_SPEED = 10;
export const OBS_SPAWN_MIN_PX = 350;
export const OBS_SPAWN_MAX_PX = 950;
export const SCORE_INTERVAL = 10;
export const MILESTONE_FLASH_TICKS = 50;

export const RETRO_FONT = "'Courier New', Courier, monospace";

// 게임 전용 색상 (테마에 없는 하늘 그라데이션)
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
    nextObsIn: 80,
    obsId: 0,
    bgX: 0,
    cloudX: 0,
    score: 0,
    scoreTick: 0,
    milestoneFlashTick: 0,
    rafId: null,
  };
}

// 가로 타일링: scrollX 기준으로 이미지를 가로로 반복 배치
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
    tileDraw(ctx, bgImg, state.bgX, 0, tileW, H);
  }
}

export function drawCharacter(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  images: (HTMLImageElement | null)[],
  gameoverImg: HTMLImageElement | null,
) {
  const img =
    state.status === 'gameover' ? gameoverImg : images[state.frameIndex];
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, CHAR_X, state.charY, CHAR_W, CHAR_H);
  }
}

export function drawObstacle(
  ctx: CanvasRenderingContext2D,
  obs: Obstacle,
  catImg: HTMLImageElement | null,
  cardImg: HTMLImageElement | null,
) {
  const y = GROUND_Y - obs.h - 14;
  const img = obs.type === 'cat' ? catImg : cardImg;
  if (img && img.complete && img.naturalWidth > 0) {
    ctx.drawImage(img, obs.x, y, obs.w, obs.h);
  }
}

export function pad(n: number): string {
  return String(n).padStart(5, '0');
}

export function getTimeUntilMidnightKST(): string {
  const KST_OFFSET = 9 * 60 * 60 * 1000;
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const nowKST = Date.now() + KST_OFFSET;
  const diff = MS_PER_DAY - (nowKST % MS_PER_DAY);
  const h = Math.floor(diff / (1000 * 60 * 60));
  const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const s = Math.floor((diff % (1000 * 60)) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function drawHUD(
  ctx: CanvasRenderingContext2D,
  score: number,
  bestScore: number,
  milestoneFlashTick: number,
) {
  ctx.textBaseline = 'top';
  ctx.textAlign = 'right';
  ctx.font = `bold 16px ${RETRO_FONT}`;

  const currentStr = pad(score);
  const bestStr = pad(bestScore > 0 ? bestScore : score);

  ctx.fillStyle = colors.gray[600];
  ctx.fillText(`HI ${bestStr}`, W - 16 - 52, 14);

  // 마일스톤 플래시 중엔 브랜드 컬러로 깜빡
  const isFlashing =
    milestoneFlashTick > 0 && Math.floor(milestoneFlashTick / 4) % 2 === 0;
  ctx.fillStyle = isFlashing ? colors.primary[900] : colors.gray[800];
  ctx.fillText(currentStr, W - 16, 14);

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

// 충돌 감지 (20% 여유 여백)
export function checkCollision(state: GameState, obs: Obstacle): boolean {
  const m = 0.2;
  const cx1 = CHAR_X + CHAR_W * m;
  const cy1 = state.charY + CHAR_H * m;
  const cx2 = CHAR_X + CHAR_W * (1 - m);
  const cy2 = state.charY + CHAR_H * (1 - m);

  const ox1 = obs.x + obs.w * m;
  const oy1 = GROUND_Y - obs.h + obs.h * m;
  const ox2 = obs.x + obs.w * (1 - m);
  const oy2 = GROUND_Y - obs.h * m;

  return cx1 < ox2 && cx2 > ox1 && cy1 < oy2 && cy2 > oy1;
}
