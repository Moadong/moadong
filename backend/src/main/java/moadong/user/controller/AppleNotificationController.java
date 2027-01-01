package moadong.user.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import moadong.user.service.AppleNotificationService;
import moadong.user.service.AppleNotificationVerifier;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class AppleNotificationController {
    private final AppleNotificationVerifier appleNotificationVerifier;
    private final AppleNotificationService appleNotificationService;

    public record Notification(@NotBlank @Size(max = 16384) String payload) {
        @Override
        public String toString() {
            return "Notification[redacted]";
        }
    }

    @PostMapping(value = "/auth/student/oauth/apple/notifications", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Void> receive(@Valid @RequestBody Notification notification) {
        // Apple 공개키 조회는 MongoDB 트랜잭션과 재시도 범위 밖에서 끝낸다.
        appleNotificationService.handle(appleNotificationVerifier.verify(notification.payload()));
        return ResponseEntity.ok().build();
    }
}
