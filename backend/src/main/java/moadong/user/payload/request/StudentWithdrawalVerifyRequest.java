package moadong.user.payload.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record StudentWithdrawalVerifyRequest(
        @NotNull @Pattern(regexp = "kakao|google|apple") String provider,
        @NotBlank @Size(max = 4096) String code,
        @NotNull @Pattern(regexp = "https://((www|develop)[.])?moadong[.]com/login/callback") String redirectUri
) {
    @Override
    public String toString() {
        return "StudentWithdrawalVerifyRequest[redacted]";
    }
}
