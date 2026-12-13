import { useEffect, useRef, useState } from 'react';
import { getServerErrorMessage } from '@/apis/utils/getServerErrorMessage';
import { USER_EVENT } from '@/constants/eventName';
import { ApiError } from '@/errors';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import {
  usePatchRunnerNickname,
  usePostRunnerRun,
} from '@/hooks/Queries/useRunnerLeaderboard';
import {
  playDeathSound,
  playItemCollectSound,
  playJumpSound,
  playMilestoneSound,
  playNewBestSound,
} from '../runnerAudio';
import {
  CARD_NATURAL_RATIO,
  CARD_W,
  CAT_NATURAL_RATIO,
  CAT_W,
  CHAR_H,
  CHAR_X,
  checkCollision,
  checkItemCollect,
  consumeFixedSteps,
  drawBackground,
  drawCharacter,
  drawHUD,
  drawItem,
  drawMilestoneText,
  drawNightTint,
  drawObstacle,
  drawOverlay,
  drawSpeedText,
  FRAME_DURATION,
  getNightFactor,
  getObsDrawScale,
  GRAVITY,
  GROUND_Y,
  H,
  INITIAL_SPEED,
  ITEM_SCORE_START,
  ITEM_SPAWN_BUFFER_FRAMES,
  ITEM_W,
  ITEM_Y,
  JUMP_V,
  makeInitialState,
  MAX_SPEED,
  MILESTONE_FLASH_TICKS,
  OBS_SPAWN_MAX_PX,
  OBS_SPAWN_MIN_PX,
  SCORE_INTERVAL,
  W,
  type GameState,
  type Obstacle,
} from '../runnerCanvas';

const BEST_SCORE_KEY = 'bestScore';
const BEST_SCORE_RUN_TOKEN_KEY = 'bestScoreRunToken';
const SAVED_SCORE_KEY = 'runner_saved_score';
const SCROLL_KEYS = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
]);
const LEGACY_BEST_SCORE_KEY = 'runner_best_score';
const NICKNAME_KEY = 'runner_nickname';
const SESSION_ID_KEY = 'sessionId';
const SESSION_EXPIRES_KEY = 'sessionExpiresAt';

function getInitialBestScore(): number {
  const newVal = parseInt(localStorage.getItem(BEST_SCORE_KEY) ?? '0', 10) || 0;
  const oldVal =
    parseInt(localStorage.getItem(LEGACY_BEST_SCORE_KEY) ?? '0', 10) || 0;
  const best = Math.max(newVal, oldVal);
  if (oldVal > 0) {
    localStorage.setItem(BEST_SCORE_KEY, String(best));
    localStorage.removeItem(LEGACY_BEST_SCORE_KEY);
  }
  return best;
}

function clearSession() {
  localStorage.removeItem(NICKNAME_KEY);
  localStorage.removeItem(SESSION_ID_KEY);
  localStorage.removeItem(SESSION_EXPIRES_KEY);
  localStorage.removeItem(BEST_SCORE_KEY);
  localStorage.removeItem(BEST_SCORE_RUN_TOKEN_KEY);
  localStorage.removeItem(SAVED_SCORE_KEY);
  localStorage.removeItem(LEGACY_BEST_SCORE_KEY);
}

/**
 * 세션(닉네임·sessionId·최고점·런 토큰)은 KST 자정에 만료된다. 닉네임이 없어도 마찬가지다.
 * 랭킹이 하루 단위라, 어제 최고점이 남아 있으면 그보다 낮은 오늘 점수가 신기록이 아니어서 제출되지 않는다.
 */
function expireSession() {
  const expiresAtStr = localStorage.getItem(SESSION_EXPIRES_KEY);
  if (expiresAtStr) {
    if (Date.now() > parseInt(expiresAtStr, 10)) clearSession();
    return;
  }
  // 만료 시각 없이 남은 기록은 언제 것인지 알 수 없어 지운다 (예전 버전에서 닉네임 없이 쌓인 최고점 등)
  const hasRecord = [NICKNAME_KEY, BEST_SCORE_KEY, LEGACY_BEST_SCORE_KEY].some(
    (key) => localStorage.getItem(key) !== null,
  );
  if (hasRecord) clearSession();
}

function getStoredNickname(): string {
  expireSession();
  return localStorage.getItem(NICKNAME_KEY) ?? '';
}

function refreshSessionExpiry() {
  const KST_OFFSET = 9 * 60 * 60 * 1000;
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const nowKST = Date.now() + KST_OFFSET;
  const msUntilMidnight = MS_PER_DAY - (nowKST % MS_PER_DAY);
  localStorage.setItem(
    SESSION_EXPIRES_KEY,
    String(Date.now() + msUntilMidnight),
  );
}

function getOrCreateSessionId(): string {
  const stored = localStorage.getItem(SESSION_ID_KEY);
  if (stored) return stored;
  const id = crypto.randomUUID();
  localStorage.setItem(SESSION_ID_KEY, id);
  return id;
}

const assetGlob = import.meta.glob<string>(
  '../../../assets/images/runner/*.png',
  { eager: true, query: '?url', import: 'default' },
);

function loadAsset(filename: string): HTMLImageElement | null {
  const url = assetGlob[`../../../assets/images/runner/${filename}`];
  if (!url) return null;
  const img = new Image();
  img.src = url;
  return img;
}

interface UseRunnerGameReturn {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  bestScore: number;
  bestScoreRunToken: string | null;
  discardBestScore: (score: number) => void;
  savedScore: number;
  markScoreSaved: (score: number) => void;
  sessionId: string;
  nickname: string;
  nicknameInput: string;
  isEditingNickname: boolean;
  isPatchingNickname: boolean;
  nicknamePatchError: string | null;
  setNicknameInput: (v: string) => void;
  handleJump: () => void;
  confirmNickname: () => void;
  startEditingNickname: () => void;
}

export function useRunnerGame(): UseRunnerGameReturn {
  const trackEvent = useMixpanelTrack();
  const {
    mutate: patchNickname,
    isPending: isPatchingNickname,
    error: nicknamePatchRawError,
  } = usePatchRunnerNickname();
  const { mutate: requestRunToken } = usePostRunnerRun();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState>(makeInitialState());
  const [nickname, setNickname] = useState<string>(() => getStoredNickname());
  const [sessionId] = useState(() => getOrCreateSessionId());
  const initialBestScore = getInitialBestScore();
  const bestScoreRef = useRef<number>(initialBestScore);
  const [bestScore, setBestScore] = useState<number>(initialBestScore);
  const [bestScoreRunToken, setBestScoreRunToken] = useState<string | null>(
    () =>
      initialBestScore > 0
        ? localStorage.getItem(BEST_SCORE_RUN_TOKEN_KEY)
        : null,
  );
  // BE에 저장된 마지막 점수. 런 토큰은 발급 후 1시간만 유효해서, 이미 저장된 점수를 새로고침마다
  // 다시 보내면 1시간 뒤엔 990-3으로 거절된다. 세션과 함께 자정에 지워진다
  const [savedScore] = useState(
    () => parseInt(localStorage.getItem(SAVED_SCORE_KEY) ?? '0', 10) || 0,
  );
  const runSeqRef = useRef(0);
  const currentRunTokenRef = useRef<string | null>(null);
  const [nicknameInput, setNicknameInput] = useState('');
  const [isEditingNickname, setIsEditingNickname] = useState(false);

  const imagesRef = useRef({
    charRun: [
      loadAsset('char_run_0.png'),
      loadAsset('char_run_1.png'),
      loadAsset('char_run_2.png'),
    ],
    charGameover: loadAsset('char_gameover.png'),
    cat: loadAsset('obstacle_cat.png'),
    card: loadAsset('obstacle_card_F.png'),
    bg: loadAsset('bg.png'),
    bgCloud: loadAsset('bg_cloud.png'),
    itemCardA: loadAsset('item_card_A.png'),
  });

  function spawnObstacle(
    state: GameState,
    speedNorm: number,
    cssStretchX: number,
  ) {
    if (state.pendingItem) {
      state.pendingItem = false;
      state.items.push({ id: state.itemId++, x: W + 20, y: ITEM_Y });
      const travelFrames = Math.round(
        (W + 20 - CHAR_X) / (state.speed * speedNorm),
      );
      state.nextObsIn = travelFrames + ITEM_SPAWN_BUFFER_FRAMES;
      return;
    }
    const type: Obstacle['type'] = Math.random() < 0.5 ? 'cat' : 'card';
    const obsW = type === 'cat' ? CAT_W : CARD_W;
    const naturalRatio =
      type === 'cat' ? CAT_NATURAL_RATIO : CARD_NATURAL_RATIO;
    const drawH = Math.round(
      obsW * getObsDrawScale(cssStretchX) * naturalRatio,
    );
    state.obstacles.push({
      id: state.obsId++,
      x: W + 20,
      type,
      w: obsW,
      drawH,
    });
    const gapPx =
      OBS_SPAWN_MIN_PX + Math.random() * (OBS_SPAWN_MAX_PX - OBS_SPAWN_MIN_PX);
    state.nextObsIn = Math.round(gapPx / (state.speed * speedNorm));
  }

  function startGame() {
    if (stateRef.current.status === 'running') return;
    const next = makeInitialState();
    next.status = 'running';
    stateRef.current = next;
    currentRunTokenRef.current = null;
    const runSeq = ++runSeqRef.current;
    // 토큰 발급 실패 시에도 게임은 진행한다. 그 판의 점수만 제출할 수 없다.
    requestRunToken(undefined, {
      onSuccess: ({ runToken }) => {
        if (runSeq === runSeqRef.current) currentRunTokenRef.current = runToken;
      },
    });
    trackEvent(USER_EVENT.RUNNER_GAME_STARTED);
  }

  function handleJump() {
    const state = stateRef.current;
    if (state.status === 'idle' || state.status === 'gameover') {
      startGame();
      return;
    }
    if (state.status === 'paused') {
      state.status = 'running';
      return;
    }
    if (!state.isJumping) {
      state.charVY = JUMP_V;
      state.isJumping = true;
      playJumpSound();
    }
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let lastTime: number | null = null;
    let accumulatorMs = 0;

    const tick = (now: number) => {
      const deltaMs = lastTime === null ? 0 : now - lastTime;
      lastTime = now;
      const state = stateRef.current;
      const imgs = imagesRef.current;
      const cssStretchX =
        canvas.clientWidth > 0 && canvas.clientHeight > 0
          ? (canvas.clientWidth * H) / (canvas.clientHeight * W)
          : 1;
      const speedNorm = 1180 / W / cssStretchX;

      let steps = 0;
      if (state.status === 'running') {
        const consumed = consumeFixedSteps(accumulatorMs, deltaMs);
        steps = consumed.steps;
        accumulatorMs = consumed.accumulatorMs;
      } else {
        accumulatorMs = 0;
      }

      for (let i = 0; i < steps && state.status === 'running'; i++) {
        state.cloudX += state.speed * speedNorm * 0.08;
        state.bgX += state.speed * speedNorm;

        state.charVY += GRAVITY;
        state.charY += state.charVY;
        const groundLevel = GROUND_Y - CHAR_H;
        if (state.charY >= groundLevel) {
          state.charY = groundLevel;
          state.charVY = 0;
          state.isJumping = false;
        }

        state.frameTick++;
        if (state.frameTick >= FRAME_DURATION) {
          state.frameTick = 0;
          state.frameIndex = (state.frameIndex + 1) % 3;
        }

        state.obstacles = state.obstacles.filter((o) => o.x + o.w > -10);
        state.obstacles.forEach((o) => {
          o.x -= state.speed * speedNorm;
        });
        state.nextObsIn--;
        if (state.nextObsIn <= 0) spawnObstacle(state, speedNorm, cssStretchX);

        state.items = state.items.filter((item) => item.x + ITEM_W > -10);
        state.items.forEach((item) => {
          item.x -= state.speed * speedNorm;
        });

        const collectedIds = new Set<number>();
        for (const item of state.items) {
          if (checkItemCollect(state, item)) {
            collectedIds.add(item.id);
            const prevSpeed = state.speed;
            state.speed = Math.max(state.speed - 2, INITIAL_SPEED);
            const delta = state.speed - prevSpeed;
            if (delta !== 0) {
              state.speedFlashTick = MILESTONE_FLASH_TICKS;
              state.speedFlashDelta = delta;
            }
            playItemCollectSound();
          }
        }
        if (collectedIds.size > 0) {
          state.items = state.items.filter(
            (item) => !collectedIds.has(item.id),
          );
        }

        for (const obs of state.obstacles) {
          if (checkCollision(state, obs)) {
            state.status = 'gameover';
            state.charY = GROUND_Y - CHAR_H;
            state.charVY = 0;
            if (state.score > bestScoreRef.current) {
              bestScoreRef.current = state.score;
              localStorage.setItem(BEST_SCORE_KEY, String(state.score));
              // 닉네임이 없어도 이 기록이 오늘 자정에 만료되도록 한다
              refreshSessionExpiry();
              // 토큰 없는 판이면 이전 최고 기록의 토큰이 남지 않게 함께 지운다
              const runToken = currentRunTokenRef.current;
              if (runToken) {
                localStorage.setItem(BEST_SCORE_RUN_TOKEN_KEY, runToken);
              } else {
                localStorage.removeItem(BEST_SCORE_RUN_TOKEN_KEY);
              }
              setBestScoreRunToken(runToken);
              setBestScore(state.score);
              trackEvent(USER_EVENT.RUNNER_BEST_SCORE_ACHIEVED, {
                score: state.score,
              });
            }
            playDeathSound();
            trackEvent(USER_EVENT.RUNNER_GAME_OVER, { score: state.score });
            break;
          }
        }

        if (state.status === 'running') {
          state.scoreTick++;
          if (state.scoreTick >= SCORE_INTERVAL) {
            state.scoreTick = 0;
            state.score++;
            const prevSpeedMilestone = state.speed;
            state.speed = Math.min(
              INITIAL_SPEED + Math.floor(state.score / 100),
              MAX_SPEED,
            );
            if (state.speed > prevSpeedMilestone) {
              state.speedFlashTick = MILESTONE_FLASH_TICKS;
              state.speedFlashDelta = state.speed - prevSpeedMilestone;
            }

            if (
              state.score >= ITEM_SCORE_START &&
              state.score % 100 === 0 &&
              state.score > state.lastItemMilestone
            ) {
              state.lastItemMilestone = state.score;
              state.pendingItem = true;
            }

            if (state.score > 0 && state.score % 100 === 0) {
              state.milestoneFlashTick = MILESTONE_FLASH_TICKS;
              playMilestoneSound();
            }
            if (
              !state.newBestSoundPlayed &&
              bestScoreRef.current > 0 &&
              state.score > bestScoreRef.current
            ) {
              state.newBestSoundPlayed = true;
              playNewBestSound();
            }
          }

          if (state.milestoneFlashTick > 0) state.milestoneFlashTick--;
          if (state.speedFlashTick > 0) state.speedFlashTick--;
        }
      }

      const nightFactor = getNightFactor(state.score);

      ctx.clearRect(0, 0, W, H);
      drawBackground(ctx, state, imgs.bg, imgs.bgCloud);
      state.items.forEach((item) => drawItem(ctx, item, imgs.itemCardA));
      state.obstacles.forEach((obs) =>
        drawObstacle(ctx, obs, imgs.cat, imgs.card),
      );
      drawCharacter(ctx, state, imgs.charRun, imgs.charGameover, cssStretchX);
      drawNightTint(ctx, nightFactor);
      if (state.status !== 'running') drawOverlay(ctx, state.status);
      const isNewBest =
        state.status === 'running' &&
        bestScoreRef.current > 0 &&
        state.score > bestScoreRef.current;
      drawHUD(
        ctx,
        state.score,
        bestScoreRef.current,
        state.milestoneFlashTick,
        isNewBest,
        nightFactor,
      );
      if (state.status === 'running') {
        drawMilestoneText(ctx, state.score, state.milestoneFlashTick);
        drawSpeedText(ctx, state.speedFlashTick, state.speedFlashDelta);
      }

      state.rafId = requestAnimationFrame(tick);
    };

    const rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (stateRef.current.rafId !== null)
        cancelAnimationFrame(stateRef.current.rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^F\d+$/.test(e.key)) return;
      if (SCROLL_KEYS.has(e.code)) {
        e.preventDefault();
      }
      handleJump();
    };

    const pauseIfRunning = () => {
      if (stateRef.current.status === 'running') {
        stateRef.current.status = 'paused';
      }
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', pauseIfRunning);
    window.addEventListener('blur', pauseIfRunning);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', pauseIfRunning);
      window.removeEventListener('blur', pauseIfRunning);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function applyNickname(value: string) {
    localStorage.setItem(NICKNAME_KEY, value);
    refreshSessionExpiry();
    setNickname(value);
    setIsEditingNickname(false);
    setNicknameInput('');
  }

  function confirmNickname() {
    const trimmed = nicknameInput.trim();
    if (!trimmed) return;
    if (nickname) {
      patchNickname(
        { oldNickname: nickname, newNickname: trimmed, sessionId },
        {
          onSuccess: () => {
            applyNickname(trimmed);
          },
          onError: (error) => {
            // BE에 점수 레코드가 없으면(404) 로컬만 변경 — 다음 게임 제출 시 새 닉네임으로 등록됨
            if (error instanceof ApiError && error.isNotFound()) {
              applyNickname(trimmed);
            }
          },
        },
      );
    } else {
      applyNickname(trimmed);
    }
  }

  /**
   * BE가 거절한 최고점(990-3·990-4)을 버린다. 같은 토큰은 다시 보내도 거절되므로,
   * 남겨 두면 그보다 낮은 다음 판들이 신기록이 아니어서 제출되지 않는다.
   * 응답을 기다리는 사이 더 높은 기록이 났으면 그 기록은 지우지 않는다.
   */
  function discardBestScore(score: number) {
    if (bestScoreRef.current !== score) return;
    bestScoreRef.current = 0;
    localStorage.removeItem(BEST_SCORE_KEY);
    localStorage.removeItem(BEST_SCORE_RUN_TOKEN_KEY);
    setBestScoreRunToken(null);
    setBestScore(0);
  }

  function markScoreSaved(score: number) {
    localStorage.setItem(SAVED_SCORE_KEY, String(score));
  }

  function startEditingNickname() {
    setNicknameInput(nickname);
    setIsEditingNickname(true);
  }

  const nicknamePatchError =
    nicknamePatchRawError &&
    !(
      nicknamePatchRawError instanceof ApiError &&
      nicknamePatchRawError.isNotFound()
    )
      ? getServerErrorMessage(
          nicknamePatchRawError,
          '닉네임 변경에 실패했습니다. 다시 시도해주세요.',
        )
      : null;

  return {
    canvasRef,
    bestScore,
    bestScoreRunToken,
    discardBestScore,
    savedScore,
    markScoreSaved,
    sessionId,
    nickname,
    nicknameInput,
    isEditingNickname,
    isPatchingNickname,
    nicknamePatchError,
    setNicknameInput,
    handleJump,
    confirmNickname,
    startEditingNickname,
  };
}
