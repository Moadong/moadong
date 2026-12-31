package moadong.user;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import moadong.global.util.JwtProvider;
import moadong.user.entity.StudentUser;
import moadong.user.entity.enums.SocialProvider;
import moadong.user.repository.StudentUserRepository;
import moadong.util.annotations.IntegrationTest;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import java.security.MessageDigest;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@IntegrationTest
class StudentAppLoginTest {
    @Autowired ObjectMapper json;
    @Autowired JwtProvider jwt;
    @Autowired StudentUserRepository users;
    MockMvc mvc;

    @BeforeEach
    void setup(@Autowired WebApplicationContext context) {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    private JsonNode call(String route, Object body, int status) throws Exception {
        var res = mvc.perform(post("/auth/student/oauth/app/" + route)
                .contentType("application/json").content(json.writeValueAsBytes(body)))
                .andExpect(status().is(status)).andExpect(header().doesNotExist("Set-Cookie"))
                .andReturn().getResponse();
        return json.readTree(res.getContentAsByteArray()).path("data");
    }

    @ParameterizedTest
    @ValueSource(strings = {"apple", "kakao", "google"})
    void bindTicketToApp(String provider) throws Exception {
        String verifier = "v".repeat(43);
        String challenge = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(MessageDigest.getInstance("SHA-256").digest(verifier.getBytes()));
        var state = call("start", Map.of("provider", provider, "challenge", challenge), 200).get("state").asText();
        var body = Map.of("state", state, "code", "example", "redirectUri", "https://develop.moadong.com/login/callback");
        var cancelled = call("start", Map.of("provider", provider, "challenge", challenge), 200).get("state").asText();
        call("cancel", Map.of("state", cancelled, "verifier", verifier), 200);
        call("complete", Map.of("state", cancelled, "code", "unused", "redirectUri", "https://develop.moadong.com/login/callback"), 401);
        var ticket = call("complete", body, 200).get("ticket").asText();
        call("complete", body, 401);
        call("exchange", Map.of("ticket", ticket, "verifier", "w".repeat(43)), 401);
        call("exchange", Map.of("ticket", UUID.randomUUID().toString(), "verifier", verifier), 401);
    }

    @Test
    void refreshRotatesAndLogoutRevokes() throws Exception {
        var user = users.save(StudentUser.builder().socialId(UUID.randomUUID().toString()).provider(SocialProvider.APPLE).build());
        try {
            var initial = jwt.generateRefreshToken(user.getId());
            user.addRefreshToken(initial);
            users.save(user);
            var credentials = Map.of("refreshToken", initial.getToken());
            var updated = call("refresh", credentials, 200);
            assertThat(jwt.extractStudentBearerSubject(updated.get("accessToken").asText())).isEqualTo(user.getId());
            var rotated = Map.of("refreshToken", updated.get("refreshToken").asText());
            assertThat(rotated).isNotEqualTo(credentials);
            call("refresh", credentials, 401);
            call("logout", rotated, 200);
            call("refresh", rotated, 401);
        } finally {
            users.deleteById(user.getId());
        }
    }
}
