package moadong.runner.payload.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RunnerNicknameUpdateRequest(
        @NotBlank
        @Size(max = 20)
        String oldNickname,

        @NotBlank
        @Size(max = 20)
        String newNickname,

        @NotBlank
        @Size(max = 36)
        String sessionId
) {}
