package moadong.user.entity;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document("student_deletion_cleanup")
public record StudentDeletionCleanup(
        @Id String accountId,
        @Indexed(sparse = true) String token,
        Set<String> clubIds,
        Instant finalSweep,
        @Indexed Instant nextAttemptAt
) {
    // 로그아웃·기기 교체는 탈퇴와 달리 계정 이미지를 삭제하지 않는다.
    public static StudentDeletionCleanup topicsOnly(String token, Set<String> clubs) {
        return new StudentDeletionCleanup("device-" + UUID.randomUUID(), token, Set.copyOf(clubs), Instant.EPOCH, Instant.now());
    }

    public boolean topicsOnly() {
        return accountId.startsWith("device-");
    }
}
