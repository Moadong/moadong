package moadong.runner.payload.request;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RunnerScoreSaveRequest(
        @NotBlank
        @Size(max = 20)
        String nickname,

        @Min(0)
        int score
) {}
