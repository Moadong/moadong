package moadong.runner.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import moadong.global.payload.Response;
import moadong.runner.payload.request.RunnerNicknameUpdateRequest;
import moadong.runner.payload.request.RunnerScoreSaveRequest;
import moadong.runner.payload.response.RunnerLeaderboardEntry;
import moadong.runner.payload.response.RunnerRunResponse;
import moadong.runner.service.RunnerService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

@RestController
@RequestMapping("/api/runner")
@RequiredArgsConstructor
@Tag(name = "Runner", description = "러너 게임 점수 및 리더보드 API")
public class RunnerController {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private final RunnerService runnerService;

    @PostMapping("/runs")
    @Operation(summary = "게임 시작", description = "한 판의 시작 시각을 서명한 runToken을 발급한다. 점수 저장 때 함께 보낸다.")
    public ResponseEntity<Response<RunnerRunResponse>> startRun() {
        return Response.ok(new RunnerRunResponse(runnerService.startRun()));
    }

    @PostMapping("/scores")
    @Operation(summary = "점수 저장", description = "runToken 발급 후 흐른 시간으로 낼 수 있는 점수만 받고, 같은 닉네임·날짜 조합에서 기존 점수보다 높을 때만 업데이트")
    public ResponseEntity<Response<String>> saveScore(@Valid @RequestBody RunnerScoreSaveRequest request) {
        runnerService.saveScore(request);
        return Response.ok("점수가 저장되었습니다.");
    }

    @PatchMapping("/scores/nickname")
    @Operation(summary = "닉네임 변경", description = "sessionId가 일치하는 모든 기록의 닉네임을 변경")
    public ResponseEntity<Response<String>> updateNickname(@Valid @RequestBody RunnerNicknameUpdateRequest request) {
        runnerService.updateNickname(request);
        return Response.ok("닉네임이 변경되었습니다.");
    }

    @GetMapping("/leaderboard")
    @Operation(summary = "오늘의 랭킹 목록", description = "한국 시간 오늘의 상위 10명을 반환합니다.")
    public ResponseEntity<Response<List<RunnerLeaderboardEntry>>> getLeaderboard() {
        return Response.ok(runnerService.getDailyLeaderboard(LocalDate.now(KST), 10));
    }

    @GetMapping("/leaderboard/this-week")
    @Operation(summary = "이번 주 랭킹 목록", description = "이번 주(월~일) 닉네임별 최고 점수 기준 상위 10명을 반환합니다.")
    public ResponseEntity<Response<List<RunnerLeaderboardEntry>>> getThisWeekLeaderboard() {
        return Response.ok(runnerService.getThisWeekLeaderboard(10));
    }

    @GetMapping("/leaderboard/last-week")
    @Operation(summary = "지난 주 챔피언 목록", description = "지난 주(월~일) 닉네임별 최고 점수 기준 상위 3명을 반환합니다.")
    public ResponseEntity<Response<List<RunnerLeaderboardEntry>>> getLastWeekLeaderboard() {
        return Response.ok(runnerService.getLastWeekLeaderboard(3));
    }

    @Deprecated
    @GetMapping("/leaderboard/yesterday")
    @Operation(summary = "어제의 챔피언 목록 (deprecated)", description = "프론트엔드 전환 완료 후 제거 예정. /leaderboard/last-week를 사용하세요.")
    public ResponseEntity<Response<List<RunnerLeaderboardEntry>>> getYesterdayLeaderboard() {
        return Response.ok(runnerService.getDailyLeaderboard(LocalDate.now(KST).minusDays(1), 3));
    }
}
