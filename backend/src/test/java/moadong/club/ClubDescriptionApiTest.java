package moadong.club;

import static moadong.fixture.ClubDescriptionFixture.*;
import static moadong.club.ClubDescriptionMvc.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.validation.Validation;
import java.util.Optional;
import java.util.stream.Stream;
import moadong.club.entity.Club;
import moadong.club.payload.dto.ClubDescriptionDto;
import moadong.club.repository.ClubRepository;
import moadong.club.service.ClubProfileService;
import moadong.global.exception.RestApiException;
import moadong.util.annotations.UnitTest;
import org.bson.types.ObjectId;
import org.javers.core.Javers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.springframework.web.bind.MethodArgumentNotValidException;

@UnitTest
class ClubDescriptionApiTest {
    @Mock ClubRepository repository;
    @Mock Javers javers;
    @InjectMocks ClubProfileService service;
    private ClubDescriptionMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = new ClubDescriptionMvc(service);
    }

    @Test
    void 상세_DTO는_네_항목을_검증하지만_기존_장문_허용_여부는_조회_후_결정한다() {
        var longText = description("가".repeat(501), "나".repeat(1001), "다".repeat(701), "라".repeat(1001));
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var validator = factory.getValidator();
            assertThat(validator.validate(longText)).extracting(v -> v.getPropertyPath().toString())
                    .containsExactlyInAnyOrder("introDescription", "activityDescription", "idealCandidate.content", "benefits");
            assertThat(validator.validate(request(longText))).isEmpty();
        }
    }

    static Stream<Arguments> saves() {
        return Stream.of(PROFILE, ADMIN).flatMap(path -> Stream.of(
                Arguments.of(path, 0, 500, 200),
                Arguments.of(path, 0, 501, 400),
                Arguments.of(path, 600, 600, 200),
                Arguments.of(path, 600, 601, 400)));
    }

    @ParameterizedTest(name = "{0} {1} → {2}자, HTTP {3}")
    @MethodSource("saves")
    void 소개_저장과_이력_기록(String path, int before, int after, int status) throws Exception {
        Club club = existing(intro("가".repeat(before)));
        stubLookup(path, club);
        lenient().when(repository.save(any(Club.class))).thenAnswer(call -> call.getArgument(0));
        var next = intro("가".repeat(after));
        var result = mvc.update(path, club.getId(), request(next));

        if (status == 400) {
            assertAll(
                    () -> assertThat(result.getResponse().getStatus()).isEqualTo(400),
                    () -> assertThat(result.getResolvedException()).isInstanceOf(RestApiException.class),
                    () -> verify(repository, never()).save(any()),
                    () -> verifyNoInteractions(javers));
        } else {
            assertThat(result.getResponse().getStatus()).isEqualTo(200);
            assertThat(ClubDescriptionDto.from(club.getClubDescription())).isEqualTo(next);
            verify(repository).save(club);
            verify(javers).commit(any(), same(club));
        }
    }

    static Stream<Arguments> missingDescription() {
        return Stream.of(PROFILE, ADMIN).flatMap(path -> Stream.of(
                Arguments.of(path, "누락"), Arguments.of(path, "명시적 null")));
    }

    @ParameterizedTest(name = "{0} description {1}")
    @MethodSource("missingDescription")
    void 소개_객체가_없으면_조회_전에_거절한다(String path, String mode) {
        Club club = existing(intro("기존"));
        stubLookup(path, club);
        ObjectNode body = JSON.valueToTree(request(null));
        if ("누락".equals(mode)) {
            body.remove("description");
        }
        assertAll(
                () -> {
                    var result = mvc.update(path, club.getId(), body);
                    assertThat(result.getResponse().getStatus()).isEqualTo(400);
                    assertThat(result.getResolvedException()).isInstanceOf(MethodArgumentNotValidException.class);
                },
                () -> verifyNoInteractions(repository, javers));
    }

    @ParameterizedTest
    @ValueSource(strings = {"null", "\"\"", "\"  \"", "\"invalid\"", "123456789012345678901234", "{}", "[]"})
    void 명시한_저장_대상이_잘못되면_구버전_생략으로_간주하지_않는다(String input) throws Exception {
        var invalid = JSON.readTree(input);
        ObjectNode info = JSON.valueToTree(request(intro("소개")));
        var recruitment = JSON.createObjectNode().put("recruitmentTarget", "전체");
        var patch = JSON.createObjectNode().put("version", 0);
        patch.set("expectedClubId", invalid);
        var changes = patch.putObject("changes");
        changes.put("introduction", "변경");

        assertThat(mvc.patch(PROFILE, "unused", patch).getResponse().getStatus()).isEqualTo(400);
        changes.removeAll().put("recruitmentTarget", "변경");
        String path = "/api/club/description";
        assertThat(mvc.patch(path, "unused", patch).getResponse().getStatus()).isEqualTo(400);
        assertThat(mvc.update(PROFILE, "unused", info.set("id", invalid)).getResponse().getStatus()).isEqualTo(400);
        assertThat(mvc.update(path, "unused", recruitment.set("id", invalid)).getResponse().getStatus()).isEqualTo(400);
        verifyNoInteractions(repository, javers);
    }

    // 요청 검증에서 중단되면 조회 자체가 생략된다.
    private void stubLookup(String path, Club club) {
        if (PROFILE.equals(path)) {
            lenient().when(repository.findClubByUserId(USER_ID)).thenReturn(Optional.of(club));
        } else {
            lenient().when(repository.findClubById(new ObjectId(club.getId()))).thenReturn(Optional.of(club));
        }
    }
}
