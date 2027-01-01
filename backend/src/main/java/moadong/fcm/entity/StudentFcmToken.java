package moadong.fcm.entity;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

@Document("student_fcm_token")
@AllArgsConstructor
@NoArgsConstructor
@Getter
@Builder
public class StudentFcmToken {

    @Id
    private String id;

    @Indexed(unique = true, sparse = true)
    private String studentId;

    @Indexed(unique = true)
    private String token;

    @Builder.Default
    private List<String> clubIds = new ArrayList<>();

    /**
     * 선택은 바뀌었지만 FCM 토픽에 반영됐는지 확인되지 않은 동아리.
     */
    @Builder.Default
    private List<String> pendingClubIds = new ArrayList<>();

    /**
     * 이 시각까지 반영을 자동 재시도한다. 구독을 바꿀 때마다 새 값이 되어 변경 여부를 구분하는 데도 쓴다.
     */
    @Indexed(sparse = true)
    private Instant subscriptionRetryUntil;

    @Builder.Default
    private LocalDateTime timestamp = LocalDateTime.now();

    // 기기 등록에 사용한 세션의 Apple 인증 시각(ms). 다른 제공사와 기존 기기는 null이다.
    private Long appleAuthenticatedAt;

    public void recordAuthentication(Long authenticatedAt) {
        this.appleAuthenticatedAt = authenticatedAt;
    }

    public void updateStudentId(String studentId) {
        this.studentId = studentId;
    }

    public void replaceToken(String token) {
        this.token = token;
        this.timestamp = LocalDateTime.now();
        // 새 토큰은 현재 구독 목록 전체를 다시 구독하므로 이전 토큰의 반영 대기는 필요 없다.
        this.pendingClubIds.clear();
        this.subscriptionRetryUntil = null;
    }

    public void requestFullSync(Set<String> topics, Instant until) {
        pendingClubIds = new ArrayList<>(topics);
        // MongoDB는 밀리초 단위로 저장한다. 인수 직전의 작업과 같은 시각이라도 구분한다.
        if (subscriptionRetryUntil != null && subscriptionRetryUntil.toEpochMilli() == until.toEpochMilli()) {
            until = until.plusMillis(1);
        }
        subscriptionRetryUntil = topics.isEmpty() ? null : until;
    }

    public void updateClubIds(List<String> clubIds) {
        this.clubIds.clear();
        this.clubIds.addAll(clubIds);
    }

    public void updateTimestamp() {
        this.timestamp = LocalDateTime.now();
    }
}
