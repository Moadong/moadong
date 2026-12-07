import { useEffect, useRef, useState } from 'react';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import { USER_EVENT } from '@/constants/eventName';
import {
  playDeathSound,
  playJumpSound,
  playMilestoneSound,
} from '../runnerAudio';
import {
  CARD_H,
  CARD_W,
  CAT_H,
  CAT_W,
  CHAR_H,
  checkCollision,
  drawBackground,
  drawCharacter,
  drawHUD,
  drawMilestoneText,
  drawObstacle,
  drawOverlay,
  FRAME_DURATION,
  GRAVITY,
  GROUND_Y,
  H,
  JUMP_V,
  makeInitialState,
  MILESTONE_FLASH_TICKS,
  OBS_SPAWN_MAX_PX,
  OBS_SPAWN_MIN_PX,
  SCORE_INTERVAL,
  W,
  type GameState,
  type Obstacle,
} from '../runnerCanvas';

const BEST_SCORE_KEY = 'runner_best_score';
const NICKNAME_KEY = 'runner_nickname';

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
  nickname: string;
  nicknameInput: string;
  isEditingNickname: boolean;
  setNicknameInput: (v: string) => void;
  handleJump: () => void;
  confirmNickname: () => void;
  startEditingNickname: () => void;
}

export function useRunnerGame(): UseRunnerGameReturn {
  const trackEvent = useMixpanelTrack();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState>(makeInitialState());
  const bestScoreRef = useRef<number>(
    parseInt(localStorage.getItem(BEST_SCORE_KEY) ?? '0', 10) || 0,
  );

  const [bestScore, setBestScore] = useState<number>(
    parseInt(localStorage.getItem(BEST_SCORE_KEY) ?? '0', 10) || 0,
  );
  const [nickname, setNickname] = useState<string>(
    localStorage.getItem(NICKNAME_KEY) ?? '',
  );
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
    card: loadAsset('obstacle_card.png'),
    bg: loadAsset('bg.png'),
    bgCloud: loadAsset('bg_cloud.png'),
  });

  function spawnObstacle(state: GameState) {
    const type: Obstacle['type'] = Math.random() < 0.5 ? 'cat' : 'card';
    state.obstacles.push({
      id: state.obsId++,
      x: W + 20,
      type,
      w: type === 'cat' ? CAT_W : CARD_W,
      h: type === 'cat' ? CAT_H : CARD_H,
    });
    // 픽셀 간격을 현재 속도로 나눠 프레임 수 환산 → 속도가 빨라져도 체감 간격 유지
    const gapPx =
      OBS_SPAWN_MIN_PX + Math.random() * (OBS_SPAWN_MAX_PX - OBS_SPAWN_MIN_PX);
    state.nextObsIn = Math.round(gapPx / state.speed);
  }

  function startGame() {
    if (stateRef.current.status === 'running') return;
    const next = makeInitialState();
    next.status = 'running';
    stateRef.current = next;
    trackEvent(USER_EVENT.RUNNER_GAME_STARTED);
  }

  function handleJump() {
    const state = stateRef.current;
    if (state.status === 'idle' || state.status === 'gameover') {
      startGame();
      return;
    }
    if (!state.isJumping) {
      state.charVY = JUMP_V;
      state.isJumping = true;
      playJumpSound();
    }
  }

  // 게임 루프
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const tick = () => {
      const state = stateRef.current;
      const imgs = imagesRef.current;

      if (state.status === 'running') {
        state.cloudX += state.speed * 0.08;
        state.bgX += state.speed * 0.3;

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
          o.x -= state.speed;
        });
        state.nextObsIn--;
        if (state.nextObsIn <= 0) spawnObstacle(state);

        for (const obs of state.obstacles) {
          if (checkCollision(state, obs)) {
            state.status = 'gameover';
            state.charY = GROUND_Y - CHAR_H;
            state.charVY = 0;
            if (state.score > bestScoreRef.current) {
              bestScoreRef.current = state.score;
              localStorage.setItem(BEST_SCORE_KEY, String(state.score));
              setBestScore(state.score);
            }
            playDeathSound();
            trackEvent(USER_EVENT.RUNNER_GAME_OVER, { score: state.score });
            break;
          }
        }

        state.scoreTick++;
        if (state.scoreTick >= SCORE_INTERVAL) {
          state.scoreTick = 0;
          state.score++;
          if (state.score > 0 && state.score % 100 === 0) {
            state.milestoneFlashTick = MILESTONE_FLASH_TICKS;
            playMilestoneSound();
          }
        }

        if (state.milestoneFlashTick > 0) state.milestoneFlashTick--;
      }

      ctx.clearRect(0, 0, W, H);
      drawBackground(ctx, state, imgs.bg, imgs.bgCloud);
      state.obstacles.forEach((obs) =>
        drawObstacle(ctx, obs, imgs.cat, imgs.card),
      );
      drawCharacter(ctx, state, imgs.charRun, imgs.charGameover);
      if (state.status !== 'running') drawOverlay(ctx, state.status);
      drawHUD(ctx, state.score, bestScoreRef.current, state.milestoneFlashTick);
      if (state.status === 'running') {
        drawMilestoneText(ctx, state.score, state.milestoneFlashTick);
      }

      state.rafId = requestAnimationFrame(tick);
    };

    const rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (stateRef.current.rafId !== null)
        cancelAnimationFrame(stateRef.current.rafId);
    };
    // trackEvent는 useMixpanelTrack의 useCallback([]) 반환값으로 마운트 후 변하지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^F\d+$/.test(e.key)) return;
      if (e.code === 'Space') e.preventDefault();
      handleJump();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // handleJump은 stateRef를 읽는 안정적인 함수라 의존성에 넣지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function confirmNickname() {
    const trimmed = nicknameInput.trim();
    if (!trimmed) return;
    localStorage.setItem(NICKNAME_KEY, trimmed);
    setNickname(trimmed);
    setIsEditingNickname(false);
    setNicknameInput('');
  }

  function startEditingNickname() {
    setNicknameInput(nickname);
    setIsEditingNickname(true);
  }

  return {
    canvasRef,
    bestScore,
    nickname,
    nicknameInput,
    isEditingNickname,
    setNicknameInput,
    handleJump,
    confirmNickname,
    startEditingNickname,
  };
}
