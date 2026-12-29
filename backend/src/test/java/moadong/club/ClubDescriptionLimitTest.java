package moadong.club;

import static moadong.club.ClubDescriptionFixture.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertAll;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import moadong.club.entity.Club;
import moadong.club.enums.ClubCategory;
import moadong.club.enums.ClubDivision;
import moadong.club.payload.dto.ClubDescriptionDto;
import moadong.club.payload.request.ClubInfoRequest;
import moadong.global.exception.RestApiException;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.http.HttpStatus;

@UnitTest
class ClubDescriptionLimitTest {
    static Stream<Arguments> boundaries() {
        return Arrays.stream(Field.values()).flatMap(field -> {
            int max = field.limit;
            return Stream.of(
                    Arguments.of(field, "신규 상한 직전", 0, max - 1, true),
                    Arguments.of(field, "신규 상한 일치", 0, max, true),
                    Arguments.of(field, "신규 상한 초과", 0, max + 1, false),
                    Arguments.of(field, "기존 정상 글 초과", max, max + 1, false),
                    Arguments.of(field, "장문 원문 유지", max + 100, max + 100, true),
                    Arguments.of(field, "장문 축소", max + 100, max + 50, true),
                    Arguments.of(field, "장문 증가", max + 100, max + 101, false));
        });
    }

    @ParameterizedTest(name = "{0} {1} ({2} → {3})")
    @MethodSource("boundaries")
    void 항목별_길이_경계(Field field, String scenario, int before, int after, boolean allowed) {
        Club club = existing(field.value(before));
        ClubDescriptionDto next = field.value(after);
        if (allowed) {
            accept(club, next);
        } else {
            reject(club, next, field);
        }
    }

    @ParameterizedTest
    @EnumSource(Field.class)
    void 기존_장문과_같은_길이의_다른_본문은_허용한다(Field field) {
        int length = field.limit + 100;
        accept(existing(field.value(length)), field.withText.apply("나".repeat(length)));
    }

    @Test
    void 기존_소개_객체가_없으면_신규_상한을_적용한다() {
        accept(existing(null), intro("가".repeat(500)));
        reject(existing(null), intro("가".repeat(501)), Field.소개);
    }

    @Test
    void 기존_인재상이_없으면_신규_상한을_적용한다() {
        var before = new ClubDescriptionDto(null, null, List.of(), null, null, List.of());
        accept(existing(before), Field.인재상.value(700));
        reject(existing(before), Field.인재상.value(701), Field.인재상);
    }

    @Test
    void 본문은_null로_지울_수_있다() {
        accept(existing(intro("기존")), description(null, null, null, null));
    }

    @Test
    void 빈_문자열로_본문을_모두_지울_수_있다() {
        accept(existing(intro("기존")), description("", "", "", ""));
    }

    static Stream<Arguments> specialCharacters() {
        return Stream.of(Arguments.of("줄바꿈", "\n"), Arguments.of("공백", " "), Arguments.of("이모지", "😀"));
    }

    @ParameterizedTest(name = "{0} 포함 500자 원문 유지")
    @MethodSource("specialCharacters")
    void 특수문자도_자르지_않는다(String label, String suffix) {
        accept(existing(null), intro("가".repeat(500 - suffix.length()) + suffix));
    }

    @ParameterizedTest(name = "{0} 포함 501자 거절")
    @MethodSource("specialCharacters")
    void 공백과_줄바꿈까지_UTF16_길이로_계산한다(String label, String suffix) {
        reject(existing(null), intro("가".repeat(501 - suffix.length()) + suffix), Field.소개);
    }

    @Test
    void 마지막_혜택만_초과해도_엔티티_전체를_그대로_둔다() {
        Club club = new Club(USER_ID);
        Club original = new Club(USER_ID);
        ClubInfoRequest change = new ClubInfoRequest("변경", ClubCategory.공연, ClubDivision.중동,
                List.of("연극"), "한 줄", "대표", Field.혜택.value(1001), null, Map.of("link", "changed"));

        assertAll(
                () -> assertThrows(RestApiException.class, () -> club.update(change)),
                () -> assertThat(club).usingRecursiveComparison().isEqualTo(original));
    }

    private static void accept(Club club, ClubDescriptionDto next) {
        club.update(request(next));
        assertThat(ClubDescriptionDto.from(club.getClubDescription())).isEqualTo(next);
    }

    private static void reject(Club club, ClubDescriptionDto next, Field field) {
        RestApiException error = assertThrows(RestApiException.class, () -> club.update(request(next)));
        assertThat(error.getErrorCode().getHttpStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(error.getErrorCode().getCode()).isEqualTo(field.errorCode);
    }
}
