package moadong.unit.user;

import static com.mongodb.assertions.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.mock;
import static org.mockito.BDDMockito.verify;
import static org.mockito.BDDMockito.when;
import static org.mockito.Mockito.never;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;
import moadong.club.entity.Club;
import moadong.club.repository.ClubRepository;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.global.util.JwtProvider;
import moadong.user.entity.RefreshToken;
import moadong.user.entity.User;
import moadong.user.payload.CustomUserDetails;
import moadong.user.payload.request.UserLoginRequest;
import moadong.user.payload.response.LoginResponse;
import moadong.user.repository.UserRepository;
import moadong.user.service.UserCommandService;
import moadong.user.util.CookieMaker;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.springframework.http.ResponseCookie;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@UnitTest
public class UserLoginTest {
    private static Validator validator;
    @Spy
    private PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
    @Mock
    private UserRepository userRepository;
    @Mock
    private ClubRepository clubRepository;
    @Mock
    private AuthenticationManager authenticationManager;
    @Mock
    private JwtProvider jwtProvider;
    @Mock
    private CookieMaker cookieMaker;
    @InjectMocks
    private UserCommandService userCommandService;
    private MockHttpServletResponse realHttpServletResponse = new MockHttpServletResponse();

    @BeforeAll
    public static void setUp() {
        ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @Test
    void 정상적으로_로그인_시도를_할_경우_작동한다(){
        // Given
        UserLoginRequest request = new UserLoginRequest("testUser", "password");
        String mockClubId = "clubId";
        Club mockClub = mock(Club.class);
        User mockUser = User.builder().id("admin-id").userId("testUser").password("hash").build();
        CustomUserDetails userDetails = new CustomUserDetails(mockUser);
        long refreshTokenExpiredTime = 1123L;

        // When
        when(authenticationManager.authenticate(any()))
                .thenReturn(new UsernamePasswordAuthenticationToken(userDetails, null));
        when(clubRepository.findClubByUserId(any())).thenReturn(Optional.of(mockClub));
        when(mockClub.getId()).thenReturn(mockClubId);
        when(userRepository.findUserByUserId(any())).thenReturn(Optional.of(mockUser));
        when(jwtProvider.generateAccessToken(any())).thenReturn("accessToken123");
        RefreshToken session = new RefreshToken("refreshToken123", Date.from(Instant.now().plusSeconds(refreshTokenExpiredTime)));
        when(jwtProvider.generateRefreshToken("testUser")).thenReturn(session);
        when(userRepository.appendSession("admin-id", "hash", session)).thenReturn(1L);
        when(cookieMaker.makeRefreshTokenCookie(any())).thenReturn(ResponseCookie.from("refreshToken", "refreshToken123").build());


        LoginResponse result = userCommandService.loginUser(request, realHttpServletResponse);

        // Then
        assertEquals("accessToken123", result.accessToken());
        assertEquals(mockClubId, result.clubId());

        verify(userRepository).appendSession("admin-id", "hash", session);
        verify(userRepository, never()).save(any(User.class));
        assertTrue(realHttpServletResponse.getHeader("Set-Cookie").contains("refreshToken=refreshToken123"));
    }

    @Test
    void 없는_아이디와_비밀번호를_입력_시에_실패한다(){
        UserLoginRequest request = new UserLoginRequest("testUser", "password");
        User mockUser = new User();
        CustomUserDetails userDetails = new CustomUserDetails(mockUser);

        // When
        when(authenticationManager.authenticate(any()))
                .thenReturn(new UsernamePasswordAuthenticationToken(userDetails, null));
        when(clubRepository.findClubByUserId(any())).thenReturn(Optional.empty());

        assertThrows(RestApiException.class, ()->{
            LoginResponse result = userCommandService.loginUser(request, realHttpServletResponse);
        });
    }

    @Test
    void 로그아웃_시에_저장된_리프레시_토큰을_제거한다() {
        String refreshToken = "refreshToken123";
        User owner = User.builder().id("admin-id").userId("testUser").build();
        when(jwtProvider.extractAdminRefreshSubject(refreshToken)).thenReturn("testUser");
        when(userRepository.findSessionOwner("testUser", refreshToken)).thenReturn(Optional.of(owner));
        when(userRepository.revokeSession("admin-id", refreshToken)).thenReturn(1L);

        userCommandService.logoutUser(refreshToken);

        verify(userRepository).revokeSession("admin-id", refreshToken);
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void 최초_조회에서_세션이_없으면_로그아웃을_시도하지_않는다() {
        when(jwtProvider.extractAdminRefreshSubject("missing")).thenReturn("testUser");
        when(userRepository.findSessionOwner("testUser", "missing")).thenReturn(Optional.empty());
        RestApiException error = assertThrows(RestApiException.class, () -> userCommandService.logoutUser("missing"));
        assertEquals(ErrorCode.TOKEN_INVALID, error.getErrorCode());
        verify(userRepository, never()).revokeSession(any(), any());
    }

    @Test
    void 로그아웃_시에_리프레시_토큰이_없으면_토큰_오류로_실패한다() {
        RestApiException exception = assertThrows(RestApiException.class, () -> {
            userCommandService.logoutUser(null);
        });

        assertEquals(ErrorCode.TOKEN_INVALID, exception.getErrorCode());
    }
}
