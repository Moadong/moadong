package moadong.user.entity;

import java.util.Date;
import org.springframework.data.annotation.PersistenceCreator;
import lombok.Builder;
import lombok.Getter;

@Getter
public class RefreshToken {
    private String token;
    private Date expiresAt;
    private Long appleAuthenticatedAt;

    public RefreshToken(String token, Date expiresAt) {
        this(token, expiresAt, null);
    }

    @PersistenceCreator
    @Builder(toBuilder = true)
    public RefreshToken(String token, Date expiresAt, Long appleAuthenticatedAt) {
        this.token = token;
        this.expiresAt = expiresAt;
        this.appleAuthenticatedAt = appleAuthenticatedAt;
    }
}
