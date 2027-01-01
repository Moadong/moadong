package moadong.user.repository;

import java.util.List;
import java.util.Optional;
import moadong.user.entity.RefreshToken;
import moadong.user.entity.User;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.data.mongodb.repository.Query;
import org.springframework.data.mongodb.repository.Update;
import org.springframework.stereotype.Repository;

@Repository
public interface UserRepository extends MongoRepository<User, String> {
    Optional<User> findUserByUserId(String userId);

    Optional<User> findUserByRefreshTokens_Token(String token);

    // 소유자 확인에만 사용한다. 과거 배열의 null 항목과 무관하게 일치하는 세션만 찾는다.
    @Query(value = "{ 'userId': ?0, 'refreshTokens.token': ?1 }", fields = "{ '_id': 1, 'userId': 1 }")
    Optional<User> findSessionOwner(String userId, String token);

    // 인증 직후 비밀번호가 교체된 경우 이전 비밀번호로 세션을 추가하지 않는다.
    @Query("{ '_id': ?0, 'password': ?1 }")
    @Update(pipeline = """
            { '$set': { 'refreshTokens': { '$concatArrays': [
              { '$ifNull': ['$refreshTokens', []] }, [ ?2 ]
            ] } } }
            """)
    long appendSession(String id, String passwordHash, RefreshToken token);

    // 과거 동일 값이 중복 저장된 경우에도 모두 제거하고 새 토큰 하나만 추가한다.
    @Query("{ '_id': ?0, 'refreshTokens.token': ?1 }")
    @Update(pipeline = """
            { '$set': { 'refreshTokens': { '$concatArrays': [
              { '$filter': { 'input': '$refreshTokens', 'as': 'entry',
                             'cond': { '$ne': ['$$entry.token', ?1] } } },
              [ ?2 ]
            ] } } }
            """)
    long rotateSession(String id, String previous, RefreshToken next);

    @Query("{ '_id': ?0, 'refreshTokens.token': ?1 }")
    @Update("{ '$pull': { 'refreshTokens': { 'token': ?1 } } }")
    long revokeSession(String id, String token);

    @Query("{ '_id': ?0, 'password': ?1 }")
    @Update("{ '$set': { 'password': ?2, 'refreshTokens': ?3 } }")
    long changePasswordAndSessions(String id, String previousHash, String newHash, List<RefreshToken> sessions);

    @Query("{ '_id': ?0 }")
    @Update("{ '$set': { 'allowedPersonalInformation': true } }")
    void markPersonalInformationAllowed(String id);
}
