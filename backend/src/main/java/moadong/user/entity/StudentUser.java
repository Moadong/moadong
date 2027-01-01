package moadong.user.entity;

import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.entity.enums.UserStatus;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.CompoundIndexes;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;

@Builder
@Getter
@AllArgsConstructor
@NoArgsConstructor
@Document("student_users")
@CompoundIndexes({
        @CompoundIndex(name = "uk_provider_social_id", def = "{'provider': 1, 'socialId': 1}", unique = true, sparse = true)
})
public class StudentUser {

    @Id
    private String id;

    @Indexed(unique = true, sparse = true)
    private String studentId;

    private SocialProvider provider;

    private String socialId;

    // Apple이 서명한 인증·연결 해제 시각을 밀리초로 통일한다. 기존 계정은 두 값이 모두 없다.
    private Long appleAuthenticatedAt;
    private Long appleRevokedAt;

    private String nickname;

    private String profileImageUrl;

    private Instant imageUploadExpiresAt;

    @Builder.Default
    @NotNull
    private UserStatus status = UserStatus.ACTIVE;

    @Builder.Default
    @NotNull
    private Boolean allowedPersonalInformation = false;

    @Builder.Default
    @Field("refreshTokens")
    private List<RefreshToken> refreshTokens = new ArrayList<>();

    @Builder.Default
    @NotNull
    private Date createdAt = new Date();

    @Builder.Default
    @NotNull
    private Date lastSeenAt = new Date();

    private String currentFcmToken;

    @Builder.Default
    private List<String> disconnectedClubIds = new ArrayList<>();

    // 재로그인 뒤 이전 해제 알림이 처음 도착해도 그 시점에 존재하던 세션만 끝낸다.
    public void revokeAppleSessions(long eventTime) {
        appleRevokedAt = eventTime;
        if (appleAuthenticatedAt != null && appleAuthenticatedAt <= eventTime) appleAuthenticatedAt = null;
        if (refreshTokens != null) {
            refreshTokens.removeIf(token -> token.getAppleAuthenticatedAt() == null
                    || token.getAppleAuthenticatedAt() <= eventTime);
        }
    }

    public void disconnectDevice(List<String> clubs) {
        disconnectedClubIds = new ArrayList<>(clubs);
        updateCurrentFcmToken(null);
    }

    public void clearDisconnectedClubs() {
        disconnectedClubIds = new ArrayList<>();
    }

    public void updateNickname(String nickname) {
        this.nickname = nickname;
    }

    public void updateProfileImage(String profileImageUrl) {
        this.profileImageUrl = profileImageUrl;
    }

    public void updateLastSeen() {
        this.lastSeenAt = new Date();
    }

    public void updateCurrentFcmToken(String currentFcmToken) {
        this.currentFcmToken = currentFcmToken;
        this.lastSeenAt = new Date();
    }

    public void addRefreshToken(RefreshToken refreshToken) {
        if (this.refreshTokens == null) {
            this.refreshTokens = new ArrayList<>();
        }
        this.refreshTokens.add(refreshToken);
    }

    public void replaceRefreshToken(String oldToken, RefreshToken newToken) {
        if (this.refreshTokens == null) {
            this.refreshTokens = new ArrayList<>();
            return;
        }
        for (int i = 0; i < this.refreshTokens.size(); i++) {
            if (this.refreshTokens.get(i).getToken().equals(oldToken)) {
                this.refreshTokens.set(i, newToken);
                return;
            }
        }
    }

    public void removeRefreshToken(String refreshToken) {
        if (this.refreshTokens == null) {
            return;
        }
        this.refreshTokens.removeIf(t -> t.getToken().equals(refreshToken));
    }

    public void removeAllRefreshTokens() {
        if (this.refreshTokens == null) {
            this.refreshTokens = new ArrayList<>();
            return;
        }
        this.refreshTokens.clear();
    }
}
