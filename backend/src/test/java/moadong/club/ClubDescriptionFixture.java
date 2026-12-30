package moadong.club;

import java.util.List;
import java.util.function.Function;
import moadong.club.entity.Club;
import moadong.club.entity.ClubRecruitmentInformation;
import moadong.club.enums.ClubState;
import moadong.club.payload.dto.ClubDescriptionDto;
import moadong.club.payload.dto.ClubIdealCandidateDto;
import moadong.club.payload.request.ClubInfoRequest;
import moadong.fixture.ClubRequestFixture;
import org.bson.types.ObjectId;

final class ClubDescriptionFixture {
    static final String USER_ID = "local-club-owner";

    private ClubDescriptionFixture() {}

    enum Field {
        소개(500, "600-19", ClubDescriptionFixture::intro),
        활동(1000, "600-20", text -> description("소개", text, "인재상", "혜택")),
        인재상(700, "600-21", text -> description("소개", "활동", text, "혜택")),
        혜택(1000, "600-22", text -> description("소개", "활동", "인재상", text));

        final int limit;
        final String errorCode;
        final Function<String, ClubDescriptionDto> withText;

        Field(int limit, String errorCode, Function<String, ClubDescriptionDto> withText) {
            this.limit = limit;
            this.errorCode = errorCode;
            this.withText = withText;
        }

        ClubDescriptionDto value(int length) {
            return withText.apply("가".repeat(length));
        }
    }

    static ClubDescriptionDto intro(String text) {
        return description(text, "활동", "인재상", "혜택");
    }

    static ClubDescriptionDto description(String intro, String activity, String candidate, String benefits) {
        return new ClubDescriptionDto(intro, activity, List.of(),
                new ClubIdealCandidateDto(List.of("열정"), candidate), benefits, List.of());
    }

    static ClubInfoRequest request(ClubDescriptionDto description) {
        ClubInfoRequest base = ClubRequestFixture.createValidClubInfoRequest();
        return new ClubInfoRequest(base.name(), base.category(), base.division(), base.tags(),
                base.introduction(), base.presidentName(), description, base.presidentPhoneNumber(), base.socialLinks());
    }

    // 기존 초과 데이터는 검증 대상인 Club.update를 거치지 않고 구성한다.
    static Club existing(ClubDescriptionDto description) {
        ClubInfoRequest base = request(description);
        ClubRecruitmentInformation info = ClubRecruitmentInformation.builder().build();
        info.update(base);
        return new Club(new ObjectId().toHexString(), base.name(), base.category().name(), base.division().name(),
                ClubState.AVAILABLE, USER_ID, base.socialLinks(), info,
                description == null ? null : description.toEntity(), null, null);
    }
}
