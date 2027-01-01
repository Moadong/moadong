package moadong.user.controller;

import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import moadong.global.payload.Response;
import moadong.user.payload.request.StudentAppTicketRequest;
import moadong.user.payload.request.StudentWithdrawalConfirmRequest;
import moadong.user.payload.request.StudentWithdrawalVerifyRequest;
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
    private final StudentWithdrawalService studentWithdrawalService;
    private final CookieMaker cookieMaker;

    @GetMapping(APP)
    public ResponseEntity<?> account(@AuthenticationPrincipal String id) {
        return Response.ok(studentWithdrawalService.account(id));
    }

    @DeleteMapping(APP)
    public ResponseEntity<?> withdrawApp(@AuthenticationPrincipal String id,
                                         @Valid @RequestBody StudentAppTicketRequest request) {
        studentWithdrawalService.withdrawApp(id, request.ticket(), request.verifier());
        return Response.ok("ok");
    }

    @PostMapping(WEB + "/verify")
    public ResponseEntity<?> verify(@Valid @RequestBody StudentWithdrawalVerifyRequest request) {
        return Response.ok(studentWithdrawalService.verifyWeb(request.provider(), request.code(), request.redirectUri()));
    }

    @DeleteMapping(WEB)
    public ResponseEntity<?> withdrawWeb(@Valid @RequestBody StudentWithdrawalConfirmRequest request,
            @CookieValue(value = CookieMaker.REFRESH_TOKEN_COOKIE_NAME, required = false) String cookie,
            HttpServletResponse response) {
        if (studentWithdrawalService.withdrawWeb(request.proof(), cookie)) {
            response.addHeader("Set-Cookie", cookieMaker.makeExpiredStudentRefreshTokenCookie().toString());
        }
        return Response.ok("ok");
    }
}
