package moadong.user.repository;

import java.util.Optional;
import moadong.user.entity.RefreshToken;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.entity.enums.UserStatus;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.data.mongodb.repository.Query;
import org.springframework.data.mongodb.repository.Update;

public interface StudentUserRepository extends MongoRepository<StudentUser, String> {
    @Query("{ '_id': ?0, 'status': 'ACTIVE', 'provider': { '$ne': null } }")
    @Update("{ '$push': { 'refreshTokens': ?1 } }")
    long appendRefreshToken(String id, RefreshToken token);

    boolean existsByIdAndStatusAndProviderNotNull(String id, UserStatus status);
    Optional<StudentUser> findByStudentId(String studentId);
    Optional<StudentUser> findByProviderAndSocialId(SocialProvider provider, String socialId);
    Optional<StudentUser> findByRefreshTokens_Token(String token);
}
