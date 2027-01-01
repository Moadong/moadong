package moadong.user.service;

import com.mongodb.MongoWriteException;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.transaction.Transactional;
import java.util.List;
import lombok.RequiredArgsConstructor;
import moadong.club.entity.Club;
import moadong.club.repository.ClubRepository;
import moadong.global.config.properties.AppProperties;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.global.util.JwtProvider;
import moadong.global.util.SecurePasswordGenerator;
import moadong.user.entity.RefreshToken;
import moadong.user.entity.User;
import moadong.user.payload.CustomUserDetails;
import moadong.user.entity.enums.UserRole;
import moadong.user.payload.request.DevRegisterRequest;
import moadong.user.payload.request.UserLoginRequest;
import moadong.user.payload.request.UserRegisterRequest;
import moadong.user.payload.request.UserUpdateRequest;
import moadong.user.payload.response.LoginResponse;
import moadong.user.payload.response.RefreshResponse;
import moadong.user.payload.response.StudentIssueResponse;
import moadong.user.payload.response.TempPasswordResponse;
import moadong.user.repository.UserRepository;
import moadong.user.util.CookieMaker;
import org.bson.types.ObjectId;
import org.springframework.dao.DataAccessException;
import org.springframework.http.ResponseCookie;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class UserCommandService {

    private final UserRepository userRepository;
    private final AuthenticationManager authenticationManager;
    private final JwtProvider jwtProvider;
    private final PasswordEncoder passwordEncoder;
    private final ClubRepository clubRepository;
    private final CookieMaker cookieMaker;
    private final SecurePasswordGenerator securePasswordGenerator;
    private final AppProperties appProperties;

    @Transactional
    public User registerUser(UserRegisterRequest userRegisterRequest) {
        String userId = new ObjectId().toHexString();
        String clubId = new ObjectId().toHexString();

        try {
            User user = userRepository.save(createUser(userRegisterRequest, userId, clubId));
            clubRepository.save(Club.forRegistration(clubId, userId));

            return user;
        } catch (MongoWriteException e) {
            throw new RestApiException(ErrorCode.USER_ALREADY_EXIST);
        }
    }

    @Transactional
    public User registerDeveloper(DevRegisterRequest request) {
        String secret = appProperties.devRegistrationSecret();
        if (secret == null || secret.isBlank() || !secret.equals(request.secret())) {
            throw new RestApiException(ErrorCode.USER_UNAUTHORIZED);
        }
        UserRegisterRequest baseRequest = new UserRegisterRequest(
                request.userId(),
                request.password(),
                request.name(),
                request.phoneNumber()
        );
        String userId = new ObjectId().toHexString();
        String clubId = new ObjectId().toHexString();
        try {
            User user = userRepository.save(createUserWithRole(baseRequest, userId, clubId, UserRole.DEVELOPER));
            clubRepository.save(new Club(clubId, userId));
            return user;
        } catch (MongoWriteException e) {
            throw new RestApiException(ErrorCode.USER_ALREADY_EXIST);
        }
    }

    public LoginResponse loginUser(UserLoginRequest userLoginRequest,
        HttpServletResponse response) {
        try {
            Authentication authenticate = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(userLoginRequest.userId(),
                    userLoginRequest.password()));
            CustomUserDetails userDetails = (CustomUserDetails) authenticate.getPrincipal();
            Club club = clubRepository.findClubByUserId(userDetails.getId())
                .orElseThrow(() -> new RestApiException(ErrorCode.CLUB_NOT_FOUND));
            User user = userRepository.findUserByUserId(userDetails.getUserId())
                .orElseThrow(() -> new RestApiException(ErrorCode.USER_NOT_EXIST));

            String accessToken = jwtProvider.generateAccessToken(userDetails.getUsername());
            RefreshToken refreshToken = jwtProvider.generateRefreshToken(userDetails.getUsername());

            if (userRepository.appendSession(userDetails.getId(), userDetails.getPassword(), refreshToken) != 1) {
                throw new RestApiException(ErrorCode.USER_INVALID_LOGIN);
            }
            ResponseCookie cookie = cookieMaker.makeRefreshTokenCookie(refreshToken.getToken());
            response.addHeader("Set-Cookie", cookie.toString());

            return new LoginResponse(accessToken, club.getId(), user.getAllowedPersonalInformation());
        } catch (MongoWriteException e) {
            throw new RestApiException(ErrorCode.USER_ALREADY_EXIST);
        }
    }

    public StudentIssueResponse issueStudentAccessToken(String studentId) {
        String accessToken = jwtProvider.generateAccessTokenWithoutExpiration(studentId);
        return new StudentIssueResponse(accessToken);
    }

    public void logoutUser(String refreshToken) {
        try {
            User owner = requireSessionOwner(refreshToken);
            // 갱신이 먼저 끝나도 다른 기기의 세션이나 새 쿠키를 임의로 지우지 않는다.
            if (userRepository.revokeSession(owner.getId(), refreshToken) != 1) {
                throw new RestApiException(ErrorCode.REFRESH_STATE_CHANGED);
            }
        } catch (DataAccessException e) {
            throw new RestApiException(ErrorCode.REFRESH_UNAVAILABLE);
        }
    }

    private User requireSessionOwner(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) {
            throw new RestApiException(ErrorCode.TOKEN_INVALID);
        }
        String userId = jwtProvider.extractAdminRefreshSubject(refreshToken);
        // 최초 조회에서 일치하지 않으면 경합과 폐기를 구분할 근거가 없다.
        return userRepository.findSessionOwner(userId, refreshToken)
                .orElseThrow(() -> new RestApiException(ErrorCode.TOKEN_INVALID));
    }

    public RefreshResponse refreshAccessToken(String refreshToken, HttpServletResponse response) {
        try {
            User user = requireSessionOwner(refreshToken);
            String userId = user.getUserId();
            String accessToken = jwtProvider.generateAccessToken(userId);
            RefreshToken next = jwtProvider.generateRefreshToken(userId);
            // 조회 이후 갱신·로그아웃·비밀번호 변경 중 무엇이 먼저 끝났는지 단정하지 않는다.
            if (userRepository.rotateSession(user.getId(), refreshToken, next) != 1) {
                throw new RestApiException(ErrorCode.REFRESH_STATE_CHANGED);
            }
            response.addHeader("Set-Cookie", cookieMaker.makeRefreshTokenCookie(next.getToken()).toString());
            return new RefreshResponse(accessToken);
        } catch (DataAccessException e) {
            // DB 쓰기 결과를 알 수 없을 때 쿠키를 덮어쓰거나 갱신을 다시 실행하지 않는다.
            throw new RestApiException(ErrorCode.REFRESH_UNAVAILABLE);
        }
    }

    public void update(String userId,
        UserUpdateRequest userUpdateRequest,
        HttpServletResponse response) {
        User user = userRepository.findUserByUserId(userId)
            .orElseThrow(() -> new RestApiException(ErrorCode.USER_NOT_EXIST));

        //아이디와 동일한지
        if (userId.equals(userUpdateRequest.password())) {
            throw new RestApiException(ErrorCode.PASSWORD_SAME_AS_USERID);
        }
        //기존 비밀번호와 동일한지
        if (passwordEncoder.matches(userUpdateRequest.password(), user.getPassword())) {
            throw new RestApiException(ErrorCode.PASSWORD_SAME_AS_OLD);
        }

        RefreshToken newRefreshToken = jwtProvider.generateRefreshToken(user.getUsername());
        changePassword(user, userUpdateRequest.password(), List.of(newRefreshToken));

        ResponseCookie cookie = cookieMaker.makeRefreshTokenCookie(newRefreshToken.getToken());
        response.addHeader("Set-Cookie", cookie.toString());
    }

    public TempPasswordResponse reset(String userId) {
        User user = userRepository.findUserByUserId(userId)
                .orElseThrow(() -> new RestApiException(ErrorCode.USER_NOT_EXIST));

        //랜덤 임시 비밀번호 생성
        TempPasswordResponse tempPwdResponse = new TempPasswordResponse(
                securePasswordGenerator.generate(8));

        changePassword(user, tempPwdResponse.tempPassword(), List.of());
        return tempPwdResponse;
    }

    private void changePassword(User user, String password, List<RefreshToken> sessions) {
        if (userRepository.changePasswordAndSessions(user.getId(), user.getPassword(),
                passwordEncoder.encode(password), sessions) != 1) {
            throw new RestApiException(ErrorCode.CONCURRENCY_CONFLICT);
        }
    }

    public String findClubIdByUserId(String userID) {
        Club club = clubRepository.findClubByUserId(userID)
            .orElseThrow(() -> new RestApiException(ErrorCode.CLUB_NOT_FOUND));
        return club.getId();
    }

    @Transactional
    public void allowPersonalInformation(String userId) {
        User user = userRepository.findUserByUserId(userId)
            .orElseThrow(() -> new RestApiException(ErrorCode.USER_NOT_EXIST));
        userRepository.markPersonalInformationAllowed(user.getId());
    }

    private User createUser(UserRegisterRequest request, String userId, String clubId) {
        return createUserWithRole(request, userId, clubId, UserRole.CLUB_ADMIN);
    }

    private User createUserWithRole(UserRegisterRequest request, String userId, String clubId, UserRole role) {
        User user = request.toUserEntity(passwordEncoder, role);
        user.updateId(userId);
        user.updateClubId(clubId);
        return user;
    }
}
