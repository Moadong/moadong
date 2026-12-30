import { useEffect, useRef, useState } from 'react';
import Toast from '@/components/common/Toast/Toast';
import { PAGE_VIEW, USER_EVENT } from '@/constants/eventName';
import { ApiError } from '@/errors';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useTrackPageView from '@/hooks/Mixpanel/useTrackPageView';
import {
  getRunnerScoreRejectionCode,
  usePostRunnerScore,
  type RunnerScoreRejectionCode,
} from '@/hooks/Queries/useRunnerLeaderboard';
import { isCurrentRunnerSession } from '@/utils/runnerSessionGuard';
import { DAY_MS, runnerDayStart } from '@/utils/runnerTime';
import RunnerChampions from './components/RunnerChampions/RunnerChampions';
import RunnerLeaderboard from './components/RunnerLeaderboard/RunnerLeaderboard';
import { useRunnerGame } from './hooks/useRunnerGame';
import { useRunnerRankings } from './hooks/useRunnerRankings';
import { setSoundEnabled } from './runnerAudio';
import { H, pad, W } from './runnerCanvas';
import * as S from './RunnerGamePage.styles';
import { getRunTokenExpiresAt, markScoreSaved } from './runnerSession';

const SOUND_KEY = 'runner_sound_enabled';
const SCORE_REJECTION_MESSAGE: Record<RunnerScoreRejectionCode, string> = {
  '990-3': '시간이 지나 이 기록은 랭킹에 올릴 수 없어요. 다시 플레이해 주세요.',
  '990-4': '기록을 확인하지 못해 랭킹에 올리지 못했어요. 다시 플레이해 주세요.',
};

const formatClockTime = (epochMs: number) =>
  new Date(epochMs).toLocaleTimeString('ko-KR', {
    timeZone: 'Asia/Seoul',
    hour: 'numeric',
    minute: '2-digit',
  });

const RunnerGamePage = () => {
  useTrackPageView(PAGE_VIEW.RUNNER_GAME_PAGE);
  const trackEvent = useMixpanelTrack();

  const [soundEnabled, setSoundEnabledState] = useState(() => {
    const stored = localStorage.getItem(SOUND_KEY);
    return stored === 'true';
  });

  useEffect(() => {
    setSoundEnabled(soundEnabled);
    localStorage.setItem(SOUND_KEY, String(soundEnabled));
  }, [soundEnabled]);

  const {
    canvasRef,
    bestScore,
    bestScoreRunToken,
    discardBestScore,
    day,
    savedScore,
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
  } = useRunnerGame();

  const { leaderboard, champions } = useRunnerRankings(day);
  const lastWeekChampions = champions.data ?? [];
  // 저장 기록은 훅 옵션으로 남긴다. 호출별 onSuccess는 응답 전에 페이지를 떠나면 불리지 않아,
  // 저장된 점수를 다음 방문 때 다시 보내고 1시간 지난 토큰이 990-3으로 거절된다
  const { mutate: submitScoreMutate } = usePostRunnerScore({
    onSaved: ({ score, sessionId: savedSessionId }) =>
      markScoreSaved(score, savedSessionId),
  });

  // 이미 저장된 점수는 다시 보내지 않는다(토큰이 1시간 뒤 만료돼 거절된다)
  const submittedScoreRef = useRef({ sessionId, score: savedScore });
  const [nicknameConflict, setNicknameConflict] = useState<{
    sessionId: string;
    nickname: string;
  } | null>(null);
  const blockedNickname =
    nicknameConflict?.sessionId === sessionId
      ? nicknameConflict.nickname
      : null;
  const needsNewNickname = blockedNickname === nickname;
  const [scoreRejectionCode, setScoreRejectionCode] =
    useState<RunnerScoreRejectionCode | null>(null);
  useEffect(() => {
    if (day !== runnerDayStart()) return;
    if (submittedScoreRef.current.sessionId !== sessionId) {
      submittedScoreRef.current = { sessionId, score: savedScore };
      setScoreRejectionCode(null);
      setNicknameConflict(null);
    }
    if (
      bestScore > submittedScoreRef.current.score &&
      nickname &&
      blockedNickname !== nickname
    ) {
      setNicknameConflict(null);
      submittedScoreRef.current.score = bestScore;
      submitScoreMutate(
        {
          day,
          request: {
            nickname,
            score: bestScore,
            sessionId,
            runToken: bestScoreRunToken ?? undefined,
          },
        },
        {
          onSuccess: () =>
            trackEvent(USER_EVENT.RUNNER_SCORE_SAVED, {
              score: bestScore,
              nickname,
            }),
          onError: (error) => {
            if (!isCurrentRunnerSession(day, sessionId)) return;
            // 닉네임만 중복된 경우 토큰은 유효하다. 새 이름이 확정되면 같은 최고점을 다시 보낸다.
            if (
              error instanceof ApiError &&
              error.status === 409 &&
              error.errorCode === '990-1'
            ) {
              submittedScoreRef.current.score = savedScore;
              setNicknameConflict({ sessionId, nickname });
              return;
            }
            // 같은 토큰은 다시 보내도 거절되므로 재시도하지 않는다. 이유를 알리고 그 기록을 버려
            // 다음 판이 신기록으로 제출되게 한다
            const code = getRunnerScoreRejectionCode(error);
            if (!code) return;
            setScoreRejectionCode(code);
            // 더 높은 기록이 이미 제출됐으면 버리지 않았으니 제출 기준도 그대로 둔다
            if (discardBestScore(bestScore))
              submittedScoreRef.current.score = 0;
            trackEvent(USER_EVENT.RUNNER_SCORE_REJECTED, {
              error_code: code,
              score: bestScore,
            });
          },
        },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bestScore, nickname, sessionId, day, savedScore, blockedNickname]);

  // 닉네임 없이 신기록으로 끝나면 닉네임 카드를 보이게 한다. 런 토큰은 발급 후 1시간만 유효해서
  // 늦게 정하면 그 기록이 거절된다. 입력창에 포커스는 주지 않는다(키 입력 재시작을 가로챈다)
  const nicknameCardRef = useRef<HTMLDivElement>(null);
  const lastSeenBestScoreRef = useRef(bestScore);
  useEffect(() => {
    const isNewBest = bestScore > lastSeenBestScoreRef.current;
    lastSeenBestScoreRef.current = bestScore;
    if (needsNewNickname || (isNewBest && !nickname)) {
      nicknameCardRef.current?.scrollIntoView?.({
        block: 'nearest',
        behavior: 'smooth',
      });
    }
  }, [bestScore, nickname, needsNewNickname]);
  const hasUnsavedBestScore = (!nickname || needsNewNickname) && bestScore > 0;
  const showNicknameForm = !nickname || isEditingNickname || needsNewNickname;
  // 런 토큰은 신기록 시점이 아니라 게임 시작 시점부터 1시간만 유효해서 마감 시각을 보여 준다.
  // 마감이 지난 기록은 불러올 때 정리하므로(getInitialBestScore) 여기 오는 토큰은 로드 시점에 마감 전이다.
  // 탭을 1시간 넘게 열어 두면 지난 시각이 그대로 보이고, 그때 닉네임을 정하면 990-3 토스트로 알린다
  const runTokenExpiresAt = getRunTokenExpiresAt(bestScoreRunToken);
  const newBestDeadlineText =
    runTokenExpiresAt === null || runTokenExpiresAt >= day + DAY_MS
      ? '오늘 자정 전까지 닉네임을 정해야 랭킹에 올라가요'
      : `${formatClockTime(runTokenExpiresAt)}까지 닉네임을 정해야 랭킹에 올라가요`;

  return (
    <S.PageContainer>
      <S.Content>
        <S.TitleArea>
          <S.TitleRow>
            <S.PageTitle>모아동 런너</S.PageTitle>
            <S.SoundToggleButton
              $enabled={soundEnabled}
              onClick={() => setSoundEnabledState((prev) => !prev)}
              aria-label={soundEnabled ? '효과음 끄기' : '효과음 켜기'}
              aria-pressed={soundEnabled}
            >
              {soundEnabled ? '🔊' : '🔇'}
              {soundEnabled ? '효과음 ON' : '효과음 OFF'}
            </S.SoundToggleButton>
          </S.TitleRow>
          <S.PageDescription>
            장애물을 피하고 최고 기록을 달성하세요
          </S.PageDescription>
        </S.TitleArea>

        <S.GameSection>
          {!showNicknameForm && (
            <S.NicknameOverlay>
              <S.NicknameOverlayText>🏃 {nickname}</S.NicknameOverlayText>
              <S.NicknameOverlayButton onClick={startEditingNickname}>
                변경
              </S.NicknameOverlayButton>
            </S.NicknameOverlay>
          )}
          <S.GameCard>
            <S.GameCanvas
              ref={canvasRef}
              width={W}
              height={H}
              role='img'
              aria-label='모아동 런너 게임 화면'
              onPointerDown={(e) => {
                e.preventDefault();
                handleJump();
              }}
            />
          </S.GameCard>
        </S.GameSection>

        <S.HintText>PRESS ANY KEY / CLICK / TAP TO JUMP</S.HintText>

        {showNicknameForm && (
          <S.NicknameCard
            ref={nicknameCardRef}
            $highlighted={hasUnsavedBestScore}
          >
            {hasUnsavedBestScore ? (
              <S.NewBestGuide>
                🏆 신기록 {pad(bestScore)}m! {newBestDeadlineText}
              </S.NewBestGuide>
            ) : (
              <S.NicknameGuide>
                닉네임을 설정하면 최고 점수가 자동으로 저장됩니다
              </S.NicknameGuide>
            )}
            {needsNewNickname && (
              <S.NicknameErrorText role='alert'>
                이미 사용 중인 닉네임이에요. 다른 닉네임을 입력하면 최고 기록을
                다시 저장해요.
              </S.NicknameErrorText>
            )}
            <S.NicknameRow
              onSubmit={(e) => {
                e.preventDefault();
                confirmNickname();
              }}
            >
              <S.NicknameInput
                aria-label='닉네임'
                placeholder='닉네임 입력 (최대 20자)'
                value={nicknameInput}
                onChange={(e) => setNicknameInput(e.target.value)}
                maxLength={20}
                autoFocus={isEditingNickname}
              />
              <S.NicknameConfirmButton
                type='submit'
                disabled={
                  !nicknameInput.trim() ||
                  isPatchingNickname ||
                  (needsNewNickname && nicknameInput.trim() === nickname)
                }
              >
                확인
              </S.NicknameConfirmButton>
            </S.NicknameRow>
            {nicknamePatchError && (
              <S.NicknameErrorText>{nicknamePatchError}</S.NicknameErrorText>
            )}
          </S.NicknameCard>
        )}

        <S.RankingRow>
          {lastWeekChampions.length > 0 && (
            <RunnerChampions entries={lastWeekChampions} />
          )}

          <RunnerLeaderboard
            entries={leaderboard.data ?? []}
            isLoading={leaderboard.isLoading}
            hasError={leaderboard.isError}
            currentNickname={nickname}
          />
        </S.RankingRow>
      </S.Content>
      <Toast
        isOpen={scoreRejectionCode !== null}
        onClose={() => setScoreRejectionCode(null)}
        message={
          scoreRejectionCode ? SCORE_REJECTION_MESSAGE[scoreRejectionCode] : ''
        }
      />
    </S.PageContainer>
  );
};

export default RunnerGamePage;
