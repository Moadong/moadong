package moadong.unit.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import java.util.Date;
import java.util.Optional;
import moadong.global.config.properties.JwtProperties;
import moadong.global.util.JwtProvider;
import moadong.user.controller.StudentOAuthController;
import moadong.user.entity.RefreshToken;
import moadong.user.entity.StudentUser;
import moadong.user.repository.StudentUserRepository;
import moadong.user.service.StudentOAuthService;
import moadong.user.util.CookieMaker;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.http.HttpMethod;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionSystemException;
import org.springframework.transaction.annotation.AnnotationTransactionAttributeSource;
import org.springframework.transaction.interceptor.TransactionInterceptor;
import org.springframework.transaction.support.SimpleTransactionStatus;

@UnitTest
class StudentOAuthCookieTest {
    private final JwtProperties properties = new JwtProperties(null, null,
            new JwtProperties.RefreshToken(new JwtProperties.Expiration(0, 2)));
    private final MockHttpServletRequest request = new MockHttpServletRequest();
    private final CookieMaker cookies = new CookieMaker(properties, request);

    @ParameterizedTest
    @ValueSource(strings = {"GET", "POST"})
    void 학생_로그아웃은_기존_웹과_새_웹_모두_요청한_세션만_지운다(String method) throws Exception {
        request.setServerName("zepelown.store");
        var users = mock(StudentUserRepository.class);
        var student = StudentUser.builder().id("student").build();
        student.addRefreshToken(new RefreshToken("current", new Date()));
        student.addRefreshToken(new RefreshToken("other", new Date()));
        when(users.findByRefreshTokens_Token("current")).thenReturn(Optional.of(student));
        var service = new StudentOAuthService(null, users, null, cookies, null, null, null, null);
        var mvc = MockMvcBuilders.standaloneSetup(new StudentOAuthController(service, cookies)).build();

        mvc.perform(request(HttpMethod.valueOf(method), "/auth/student/oauth/logout")
                        .cookie(new Cookie("refreshToken", "current")))
                .andExpect(status().isOk())
                .andExpect(cookie().value("refreshToken", ""))
                .andExpect(cookie().maxAge("refreshToken", 0))
                .andExpect(cookie().path("refreshToken", "/auth/student/oauth"));

        assertThat(student.getRefreshTokens()).extracting(RefreshToken::getToken).containsExactly("other");
        verify(users).save(student);
    }

    @Test
    void 학생_재발급_커밋이_실패하면_기존_쿠키를_덮어쓰지_않는다() {
        var users = mock(StudentUserRepository.class);
        var jwt = mock(JwtProvider.class);
        var student = StudentUser.builder().id("student").build();
        student.addRefreshToken(new RefreshToken("before", new Date()));
        when(users.findByRefreshTokens_Token("before")).thenReturn(Optional.of(student));
        when(jwt.generateRefreshToken("student")).thenReturn(new RefreshToken("after", new Date()));

        var manager = mock(PlatformTransactionManager.class);
        var transaction = new SimpleTransactionStatus();
        var failure = new TransactionSystemException("commit failed");
        when(manager.getTransaction(any())).thenReturn(transaction);
        doThrow(failure).when(manager).commit(transaction);
        var tx = new TransactionInterceptor();
        tx.setTransactionManager(manager);
        tx.setTransactionAttributeSource(new AnnotationTransactionAttributeSource());
        var proxy = new ProxyFactory(new StudentOAuthService(null, users, jwt, cookies, null, null, null, null));
        proxy.addAdvice(tx);
        var controller = new StudentOAuthController((StudentOAuthService) proxy.getProxy(), cookies);
        var response = new MockHttpServletResponse();

        assertThatThrownBy(() -> controller.refresh("before", response)).isSameAs(failure);
        assertThat(response.getHeader("Set-Cookie")).isNull();
    }

    @Test
    void 학생_재발급과_로그아웃은_개발_API의_같은_범위에서_쿠키를_교체하고_지운다() {
        request.setServerName("zepelown.store");
        var users = mock(StudentUserRepository.class);
        var jwt = mock(JwtProvider.class);
        var service = new StudentOAuthService(null, users, jwt, cookies, null, null, null, null);
        var controller = new StudentOAuthController(service, cookies);
        var student = StudentUser.builder().id("student").build();
        student.addRefreshToken(new RefreshToken("before", new Date()));
        when(users.findByRefreshTokens_Token("before")).thenReturn(Optional.of(student));
        when(jwt.generateRefreshToken("student")).thenReturn(new RefreshToken("after", new Date()));

        var renewed = new MockHttpServletResponse();
        controller.refresh("before", renewed);
        assertThat(renewed.getHeader("Set-Cookie"))
                .contains("refreshToken=after;", "Max-Age=7200", "Path=/auth/student/oauth",
                        "Secure", "HttpOnly", "SameSite=None")
                .doesNotContain("Domain=");

        when(users.findByRefreshTokens_Token("after")).thenReturn(Optional.of(student));
        var expired = new MockHttpServletResponse();
        controller.logout("after", expired);
        assertThat(expired.getHeader("Set-Cookie"))
                .contains("refreshToken=;", "Max-Age=0", "Path=/auth/student/oauth",
                        "Secure", "HttpOnly", "SameSite=None")
                .doesNotContain("Domain=");
        assertThat(student.getRefreshTokens()).isEmpty();
    }

    @ParameterizedTest
    @ValueSource(strings = {"api.moadong.com", "moadong-service", "zepelown.store.example"})
    void 개발_API_외에는_프록시가_내부_호스트를_전달해도_기존_쿠키_범위를_유지한다(String host) {
        request.setServerName(host);
        assertThat(cookies.makeStudentRefreshTokenCookie("student").toString())
                .contains("refreshToken=student; Path=/; Domain=.moadong.com;", "Max-Age=7200");
        assertThat(cookies.makeExpiredStudentRefreshTokenCookie().toString())
                .contains("refreshToken=; Path=/; Domain=.moadong.com;", "Max-Age=0");
    }

    @Test
    void 관리자_쿠키는_기존_도메인과_경로를_유지한다() {
        request.setServerName("zepelown.store");
        assertThat(cookies.makeRefreshTokenCookie("admin").toString())
                .contains("refreshToken=admin; Path=/; Domain=.moadong.com;", "Max-Age=7200");
        assertThat(cookies.makeExpiredRefreshTokenCookie().toString())
                .contains("refreshToken=; Path=/; Domain=.moadong.com;", "Max-Age=0");
    }
}
