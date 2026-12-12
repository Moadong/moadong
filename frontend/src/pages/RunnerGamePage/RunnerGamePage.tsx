import { useEffect, useRef, useState } from 'react';
import { PAGE_VIEW, USER_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useTrackPageView from '@/hooks/Mixpanel/useTrackPageView';
import {
  usePostRunnerScore,
  useRunnerLeaderboard,
  useRunnerYesterdayChampions,
} from '@/hooks/Queries/useRunnerLeaderboard';
import RunnerChampions from './components/RunnerChampions/RunnerChampions';
import RunnerLeaderboard from './components/RunnerLeaderboard/RunnerLeaderboard';
import { useRunnerGame } from './hooks/useRunnerGame';
import { setSoundEnabled } from './runnerAudio';
import { H, W } from './runnerCanvas';
import * as S from './RunnerGamePage.styles';

const SOUND_KEY = 'runner_sound_enabled';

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
  const { mutate: submitScoreMutate } = usePostRunnerScore();

  const submittedScoreRef = useRef(0);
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
        },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bestScore, nickname]);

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
          <S.NicknameCard>
            <S.NicknameGuide>
              닉네임을 설정하면 최고 점수가 자동으로 저장됩니다
            </S.NicknameGuide>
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
    </S.PageContainer>
  );
};

export default RunnerGamePage;
