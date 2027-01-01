package moadong.user.payload.request;

import jakarta.validation.constraints.NotNull;
import moadong.global.annotation.Password;

public record UserUpdateRequest(
    @NotNull
    @Password
    String password
) {
}
