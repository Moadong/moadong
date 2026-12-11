import { useEffect, useRef } from 'react';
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
import { H, W } from './runnerCanvas';
import * as S from './RunnerGamePage.styles';

const RunnerGamePage = () => {
  useTrackPageView(PAGE_VIEW.RUNNER_GAME_PAGE);
  const trackEvent = useMixpanelTrack();

  const {
    canvasRef,
    bestScore,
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

  // 최고점 갱신 시 자동 제출. 닉네임 설정 전 로컬에 쌓인 점수도 제출하기 위해 0에서 시작한다
  const submittedScoreRef = useRef(0);
  useEffect(() => {
    if (bestScore > submittedScoreRef.current && nickname) {
      submittedScoreRef.current = bestScore;
      submitScoreMutate(
        { nickname, score: bestScore, sessionId },
        {
          onSuccess: () =>
            trackEvent(USER_EVENT.RUNNER_SCORE_SAVED, {
              score: bestScore,
              nickname,
            }),
        },
      );
    }
    // submitScoreMutate·trackEvent는 마운트 후 변하지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bestScore, nickname]);

  return (
    <S.PageContainer>
      <S.Content>
        <S.TitleArea>
          <S.PageTitle>모아동 런너</S.PageTitle>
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
            <canvas
              ref={canvasRef}
              width={W}
              height={H}
              onClick={handleJump}
              onTouchStart={(e) => {
                e.preventDefault();
                handleJump();
              }}
              style={{
                display: 'block',
                width: '100%',
                aspectRatio: '1180 / 458',
                cursor: 'pointer',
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
            <S.NicknameRow>
              <S.NicknameInput
                placeholder='닉네임 입력 (최대 20자)'
                value={nicknameInput}
                onChange={(e) => setNicknameInput(e.target.value)}
                maxLength={20}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') confirmNickname();
                }}
                autoFocus={isEditingNickname}
              />
              <S.NicknameConfirmButton
                onClick={confirmNickname}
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
