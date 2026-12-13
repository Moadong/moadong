package moadong.runner.payload.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RunnerScoreSaveRequest(
        @NotBlank
        @Size(max = 20)
        String nickname,

        // 지금까지 실제 최고 기록은 1,436m(약 4분). 토큰 없이 받는 배포 1단계 동안 위조 상한을 낮춘다.
        // 프레임 기준 점수인 기존 프론트에서 고주사율 화면 사용자가 2~4배 빨리 오르는 것을 감안한 값이다.
        @Min(0)
        // 1단계: 토큰 없는 요청은 이 값 말고 검증이 없어 위조 상한을 좁게 둔다.
        // 2단계(토큰 필수)에서는 서버가 시간으로 검증하므로 30분 플레이(floor(1800 * 6.6) + 30 = 11910)가 들어가게 12000으로 올린다.
        @Max(5000)
        int score,

        @NotBlank
        @Size(max = 36)
        String sessionId,

        // POST /api/runner/runs가 발급한 토큰. 서버가 경과 시간으로 점수의 상한을 정한다.
        // 배포 1단계라 선택값이다. 2단계 필수화는 RunnerService.saveScore에서 990-3으로 거부한다.
        // 여기 @NotBlank를 붙이면 Bean Validation 응답(BAD_REQUEST)이 나가 프론트가 990-3으로 구분하지 못한다.
        @Size(max = 100)
        String runToken
) {}
