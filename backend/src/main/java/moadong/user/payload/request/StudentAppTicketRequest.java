package moadong.user.payload.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import moadong.global.RegexConstants;

public record StudentAppTicketRequest(
        @NotNull @Pattern(regexp = RegexConstants.UUID_V4) String ticket,
        @NotNull @Pattern(regexp = "[A-Za-z0-9._~-]{43,128}") String verifier
) {
    @Override
    public String toString() {
        return "StudentAppTicketRequest[redacted]";
    }
}
