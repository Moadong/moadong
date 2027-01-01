package moadong.user.payload.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import moadong.global.RegexConstants;

public record StudentWithdrawalConfirmRequest(
        @NotNull @Pattern(regexp = RegexConstants.UUID_V4) String proof
) {
    @Override
    public String toString() {
        return "StudentWithdrawalConfirmRequest[redacted]";
    }
}
