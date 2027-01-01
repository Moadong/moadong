package moadong.user.controller;

import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import moadong.global.RegexConstants;
import moadong.global.payload.Response;
import moadong.user.service.StudentWithdrawalService;
import moadong.user.util.CookieMaker;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class StudentWithdrawalController {
    private static final String WEB = "/auth/student/oauth/withdrawal";
    private static final String APP = "/api/student/account";
    private final StudentWithdrawalService withdrawal;
    private final CookieMaker cookieMaker;

    public record Verify(@NotNull @Pattern(regexp = "kakao|google|apple") String provider,
                         @NotBlank @Size(max = 4096) String code,
                         @NotNull @Pattern(regexp = "https://((www|develop)[.])?moadong[.]com/login/callback") String redirectUri) {}
    public record Confirm(@NotNull @Pattern(regexp = RegexConstants.UUID_V4) String proof) {}

    @GetMapping(APP)
    public ResponseEntity<?> account(@AuthenticationPrincipal String id) {
        return Response.ok(withdrawal.account(id));
    }

    @DeleteMapping(APP)
    public ResponseEntity<?> withdrawApp(@AuthenticationPrincipal String id,
                                         @Valid @RequestBody StudentAppLoginController.Exchange request) {
        withdrawal.withdrawApp(id, request.ticket(), request.verifier());
        return Response.ok("ok");
    }

    @PostMapping(WEB + "/verify")
    public ResponseEntity<?> verify(@Valid @RequestBody Verify request) {
        return Response.ok(withdrawal.verifyWeb(request.provider(), request.code(), request.redirectUri()));
    }

    @DeleteMapping(WEB)
    public ResponseEntity<?> withdrawWeb(@Valid @RequestBody Confirm request,
            @CookieValue(value = CookieMaker.REFRESH_TOKEN_COOKIE_NAME, required = false) String cookie,
            HttpServletResponse response) {
        if (withdrawal.withdrawWeb(request.proof(), cookie)) {
            response.addHeader("Set-Cookie", cookieMaker.makeExpiredStudentRefreshTokenCookie().toString());
        }
        return Response.ok("ok");
    }
}
