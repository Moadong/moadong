import { useEffect, useRef, useState } from 'react';
import Toast from '@/components/common/Toast/Toast';
import { PAGE_VIEW, USER_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useTrackPageView from '@/hooks/Mixpanel/useTrackPageView';
import {
  getRunnerScoreRejectionCode,
  usePostRunnerScore,
  useRunnerLeaderboard,
  useRunnerYesterdayChampions,
  type RunnerScoreRejectionCode,
} from '@/hooks/Queries/useRunnerLeaderboard';
import RunnerChampions from './components/RunnerChampions/RunnerChampions';
import RunnerLeaderboard from './components/RunnerLeaderboard/RunnerLeaderboard';
import { useRunnerGame } from './hooks/useRunnerGame';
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

  const {
    data: leaderboard = [],
    isLoading: isLoadingLeaderboard,
    isError: leaderboardError,
  } = useRunnerLeaderboard();
  const { data: yesterdayChampions = [] } = useRunnerYesterdayChampions();
  // 저장 기록은 훅 옵션으로 남긴다. 호출별 onSuccess는 응답 전에 페이지를 떠나면 불리지 않아,
  // 저장된 점수를 다음 방문 때 다시 보내고 1시간 지난 토큰이 990-3으로 거절된다
  const { mutate: submitScoreMutate } = usePostRunnerScore({
    onSaved: ({ score, sessionId: savedSessionId }) =>
      markScoreSaved(score, savedSessionId),
  });

  // 이미 저장된 점수는 다시 보내지 않는다(토큰이 1시간 뒤 만료돼 거절된다)
  const submittedScoreRef = useRef(savedScore);
  const [scoreRejectionCode, setScoreRejectionCode] =
    useState<RunnerScoreRejectionCode | null>(null);
  useEffect(() => {
    if (bestScore > submittedScoreRef.current && nickname) {
      submittedScoreRef.current = bestScore;
      submitScoreMutate(
        {
          nickname,
          score: bestScore,
          sessionId,
          runToken: bestScoreRunToken ?? undefined,
        },
        {
          onSuccess: () =>
            trackEvent(USER_EVENT.RUNNER_SCORE_SAVED, {
              score: bestScore,
              nickname,
            }),
          onError: (error) => {
            // 같은 토큰은 다시 보내도 거절되므로 재시도하지 않는다. 이유를 알리고 그 기록을 버려
            // 다음 판이 신기록으로 제출되게 한다
            const code = getRunnerScoreRejectionCode(error);
            if (!code) return;
            setScoreRejectionCode(code);
            // 더 높은 기록이 이미 제출됐으면 버리지 않았으니 제출 기준도 그대로 둔다
            if (discardBestScore(bestScore)) submittedScoreRef.current = 0;
            trackEvent(USER_EVENT.RUNNER_SCORE_REJECTED, {
              error_code: code,
              score: bestScore,
            });
          },
        },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bestScore, nickname]);

  // 닉네임 없이 신기록으로 끝나면 닉네임 카드를 보이게 한다. 런 토큰은 발급 후 1시간만 유효해서
  // 늦게 정하면 그 기록이 거절된다. 입력창에 포커스는 주지 않는다(키 입력 재시작을 가로챈다)
  const nicknameCardRef = useRef<HTMLDivElement>(null);
  const lastSeenBestScoreRef = useRef(bestScore);
  useEffect(() => {
    const isNewBest = bestScore > lastSeenBestScoreRef.current;
    lastSeenBestScoreRef.current = bestScore;
    if (isNewBest && !nickname) {
      nicknameCardRef.current?.scrollIntoView({
        block: 'nearest',
        behavior: 'smooth',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bestScore]);
  const hasUnsavedBestScore = !nickname && bestScore > 0;
  // 런 토큰은 신기록 시점이 아니라 게임 시작 시점부터 1시간만 유효하다. 새로고침으로 복원된 기록은
  // 마감이 이미 지났을 수 있어 마운트 시각과 비교한다(이번 방문에 낸 기록은 마운트 뒤에 발급돼 늘 남아 있다)
  const [mountedAt] = useState(() => Date.now());
  const runTokenExpiresAt = getRunTokenExpiresAt(bestScoreRunToken);
  const newBestDeadlineText =
    runTokenExpiresAt === null
      ? '닉네임을 정하면 랭킹에 올라가요'
      : runTokenExpiresAt <= mountedAt
        ? '1시간이 지나 이 기록은 랭킹에 올릴 수 없어요. 다시 플레이해 주세요'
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
          {nickname && !isEditingNickname && (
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

        {(!nickname || isEditingNickname) && (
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
                disabled={!nicknameInput.trim() || isPatchingNickname}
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
          {yesterdayChampions.length > 0 && (
            <RunnerChampions entries={yesterdayChampions} />
          )}

          <RunnerLeaderboard
            entries={leaderboard}
            isLoading={isLoadingLeaderboard}
            hasError={leaderboardError}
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
