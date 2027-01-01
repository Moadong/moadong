package moadong.user.repository;

import java.util.Optional;
import moadong.user.entity.RefreshToken;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.SocialProvider;
import org.springframework.data.mongodb.repository.ExistsQuery;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.data.mongodb.repository.Query;
import org.springframework.data.mongodb.repository.Update;

public interface StudentUserRepository extends MongoRepository<StudentUser, String> {
    @Query("{ '_id': ?0, 'status': 'ACTIVE', 'provider': { '$ne': null } }")
    @Update("{ '$push': { 'refreshTokens': ?1 } }")
    long appendRefreshToken(String id, RefreshToken token);

    // 알림이 먼저 커밋됐다면 연결 해제 전에 시작한 로그인으로 세션을 다시 만들지 않는다.
    @Query("{ '_id': ?0, 'status': 'ACTIVE', 'provider': 'APPLE', 'appleRevokedAt': ?1 }")
    @Update("{ '$push': { 'refreshTokens': ?2 }, '$max': { 'appleAuthenticatedAt': ?3 } }")
    long appendAppleRefreshToken(String id, Long revokedAt, RefreshToken token, long authenticatedAt);

    // 연결 해제된 계정은 해제 이후에 인증한 세션만 허용한다.
    // 인증 시각이 없는 기존 토큰은 $lt: null이 숫자형 해제 시각과 일치하지 않아 거부된다.
    @ExistsQuery("{ '_id': ?0, 'status': 'ACTIVE', 'provider': { '$ne': null }, "
            + "'$or': [ { 'appleRevokedAt': null }, { 'appleRevokedAt': { '$lt': ?1 } } ] }")
    boolean acceptsSession(String id, Long authenticatedAt);

    Optional<StudentUser> findByStudentId(String studentId);
    Optional<StudentUser> findByProviderAndSocialId(SocialProvider provider, String socialId);
    Optional<StudentUser> findByRefreshTokens_Token(String token);
}
