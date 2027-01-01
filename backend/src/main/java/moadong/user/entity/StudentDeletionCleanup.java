package moadong.user.entity;

import java.time.Instant;
import java.util.Set;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document("student_deletion_cleanup")
public record StudentDeletionCleanup(
        @Id String accountId,
        String token,
        Set<String> clubIds,
        Instant finalSweep,
        @Indexed Instant nextAttemptAt
) {}
