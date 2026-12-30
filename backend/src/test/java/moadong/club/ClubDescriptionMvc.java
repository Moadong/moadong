package moadong.club;

import static moadong.fixture.ClubDescriptionFixture.USER_ID;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import com.fasterxml.jackson.databind.ObjectMapper;
import moadong.club.controller.ClubAdminController;
import moadong.club.controller.ClubProfileController;
import moadong.club.service.ClubProfileService;
import moadong.fixture.UserFixture;
import moadong.global.exception.GlobalExceptionHandler;
import moadong.user.payload.CustomUserDetails;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

final class ClubDescriptionMvc {
    static final String PROFILE = "/api/club/info";
    static final String ADMIN = "/api/admin/club/{clubId}/info";
    static final ObjectMapper JSON = new ObjectMapper();

    private final MockMvc mvc;
    private final CustomUserDetails user;

    private ClubDescriptionMvc(MockMvc mvc, CustomUserDetails user) {
        this.mvc = mvc;
        this.user = user;
    }

    ClubDescriptionMvc as(CustomUserDetails user) {
        return new ClubDescriptionMvc(mvc, user);
    }

    ClubDescriptionMvc(ClubProfileService service) {
        user = UserFixture.createUserDetails(USER_ID);
        mvc = MockMvcBuilders.standaloneSetup(new ClubProfileController(service), new ClubAdminController(service))
                .setControllerAdvice(new GlobalExceptionHandler())
                .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                .build();
    }

    MvcResult update(String path, String clubId, Object body) throws Exception {
        return perform(put(path, clubId).accept(MediaType.APPLICATION_JSON), body);
    }

    MvcResult patch(String path, String clubId, Object body) throws Exception {
        return perform(MockMvcRequestBuilders.patch(path, clubId).accept(MediaType.APPLICATION_JSON), body);
    }

    MvcResult detail(String clubId) throws Exception {
        return mvc.perform(MockMvcRequestBuilders.get("/api/club/{id}", clubId)
                .accept(MediaType.APPLICATION_JSON)).andReturn();
    }

    private MvcResult perform(MockHttpServletRequestBuilder request, Object body) throws Exception {
        var previous = SecurityContextHolder.getContext();
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(new UsernamePasswordAuthenticationToken(user, null, user.getAuthorities()));
        SecurityContextHolder.setContext(context);
        try {
            return mvc.perform(request.contentType(MediaType.APPLICATION_JSON)
                    .content(JSON.writeValueAsBytes(body))).andReturn();
        } finally {
            SecurityContextHolder.setContext(previous);
        }
    }
}
