import { useEffect, useRef } from 'react';
import useTrackPageView from '@/hooks/Mixpanel/useTrackPageView';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import {
  usePostRunnerScore,
  useRunnerLeaderboard,
  useRunnerYesterdayChampions,
} from '@/hooks/Queries/useRunnerLeaderboard';
import { PAGE_VIEW, USER_EVENT } from '@/constants/eventName';
import { H, W, pad } from './runnerCanvas';
import RunnerChampions from './components/RunnerChampions/RunnerChampions';
import RunnerLeaderboard from './components/RunnerLeaderboard/RunnerLeaderboard';
import { useRunnerGame } from './hooks/useRunnerGame';
import * as S from './RunnerGamePage.styles';

const RunnerGamePage = () => {
  useTrackPageView(PAGE_VIEW.RUNNER_GAME_PAGE);
  const trackEvent = useMixpanelTrack();

  const {
    canvasRef,
    bestScore,
    nickname,
    nicknameInput,
    isEditingNickname,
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

  // 최고점 갱신 시 자동 제출. 세션 시작 시점의 최고점보다 높아진 경우에만 제출한다
  const submittedScoreRef = useRef(bestScore);
  useEffect(() => {
    if (bestScore > submittedScoreRef.current && nickname) {
      submittedScoreRef.current = bestScore;
      submitScoreMutate(
        { nickname, score: bestScore },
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

        <S.HintText>PRESS ANY KEY / CLICK / TAP TO JUMP</S.HintText>

        <S.NicknameCard>
          {!nickname || isEditingNickname ? (
            <>
              <S.NicknameGuide>
                닉네임을 설정하면 최고 점수가 자동으로 저장됩니다
              </S.NicknameGuide>
              <S.NicknameRow>
                <S.NicknameInput
                  placeholder='닉네임 입력 (최대 12자)'
                  value={nicknameInput}
                  onChange={(e) => setNicknameInput(e.target.value)}
                  maxLength={12}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') confirmNickname();
                  }}
                  autoFocus={isEditingNickname}
                />
                <S.NicknameConfirmButton
                  onClick={confirmNickname}
                  disabled={!nicknameInput.trim()}
                >
                  확인
                </S.NicknameConfirmButton>
              </S.NicknameRow>
            </>
          ) : (
            <S.NicknameDisplay>
              <S.NicknameLabel>🏃 {nickname}</S.NicknameLabel>
              {bestScore > 0 && (
                <S.BestScoreText>
                  {pad(bestScore)}m
                </S.BestScoreText>
              )}
              <S.NicknameChangeButton onClick={startEditingNickname}>
                변경
              </S.NicknameChangeButton>
            </S.NicknameDisplay>
          )}
        </S.NicknameCard>

        <S.RankingRow>
          {yesterdayChampions.length >= 3 && (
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
