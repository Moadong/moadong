package moadong.user.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import moadong.global.RegexConstants;
import moadong.global.payload.Response;
import moadong.user.service.StudentAppLoginService;
import moadong.user.service.StudentOAuthService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/auth/student/oauth/app")
@RequiredArgsConstructor
public class StudentAppLoginController {
    private final StudentAppLoginService login;
    private final StudentOAuthService oauth;

    public record Start(@NotNull @Pattern(regexp = "kakao|google|apple") String provider,
                        @NotNull @Pattern(regexp = "[A-Za-z0-9_-]{43}") String challenge) {}
    public record Complete(@NotNull @Pattern(regexp = RegexConstants.UUID_V4) String state,
                           @NotBlank @Size(max = 4096) String code,
                           @NotNull @Pattern(regexp = "https://((www|develop)[.])?moadong[.]com/login/callback") String redirectUri) {}
    public record Exchange(@NotNull @Pattern(regexp = RegexConstants.UUID_V4) String ticket,
                           @NotNull @Pattern(regexp = "[A-Za-z0-9._~-]{43,128}") String verifier) {}
    public record Cancel(@NotNull @Pattern(regexp = RegexConstants.UUID_V4) String state,
                         @NotNull @Pattern(regexp = "[A-Za-z0-9._~-]{43,128}") String verifier) {}
    public record Credentials(@NotBlank @Size(max = 4096) String refreshToken) {}

    @PostMapping("/start")
    public ResponseEntity<?> start(@Valid @RequestBody Start request) {
        return Response.ok(Map.of("state", login.start(request.provider(), request.challenge())));
    }

    @PostMapping("/complete")
    public ResponseEntity<?> complete(@Valid @RequestBody Complete request) {
        return Response.ok(Map.of("ticket", login.complete(request.state(), request.code(), request.redirectUri())));
    }

    @PostMapping("/exchange")
    public ResponseEntity<?> exchange(@Valid @RequestBody Exchange request) {
        return Response.ok(login.exchange(request.ticket(), request.verifier()));
    }

    @PostMapping("/cancel")
    public ResponseEntity<?> cancel(@Valid @RequestBody Cancel request) {
        login.cancel(request.state(), request.verifier());
        return Response.ok("ok");
    }

    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(@Valid @RequestBody Credentials request) {
        return Response.ok(oauth.refreshSession(request.refreshToken()));
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(@Valid @RequestBody Credentials request) {
        oauth.logout(request.refreshToken());
        return Response.ok("ok");
    }
}
