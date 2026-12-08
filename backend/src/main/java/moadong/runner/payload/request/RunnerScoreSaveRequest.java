package moadong.runner.payload.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record RunnerScoreSaveRequest(
        @NotBlank
        @Size(max = 20)
        String nickname,

        @Min(0)
        @Max(99999)
        int score,

        @NotBlank
        @Size(max = 36)
        String sessionId,

        LocalDate gameDate
) {}
