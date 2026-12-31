package moadong.club.payload.request;

import static moadong.club.payload.request.ClubPatchFields.*;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonValue;
import com.fasterxml.jackson.databind.JsonNode;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;

public record ClubRecruitmentInfoPatchRequest(long version, Changes changes, boolean sendNotification,
                                              @JsonInclude(JsonInclude.Include.NON_NULL) String expectedClubId) {
    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public static ClubRecruitmentInfoPatchRequest from(JsonNode body) {
        requireObject(body, "version", "changes", "sendNotification", "expectedClubId");
        JsonNode notify = body.path("sendNotification");
        if (!notify.isMissingNode() && !notify.isBoolean()) {
            throw new IllegalArgumentException("알림 여부는 참 또는 거짓이어야 합니다.");
        }
        return new ClubRecruitmentInfoPatchRequest(requireVersion(body), Changes.from(body.path("changes")),
                notify.booleanValue(), optional(body, "expectedClubId", ClubSaveTargetDeserializer::parse));
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Changes(TimeChange recruitmentStart, TimeChange recruitmentEnd,
                          TextChange recruitmentTarget, TextChange externalApplicationUrl) {
        static Changes from(JsonNode node) {
            requireObject(node, "recruitmentStart", "recruitmentEnd", "recruitmentTarget", "externalApplicationUrl");
            return new Changes(optional(node, "recruitmentStart", TimeChange::from),
                    optional(node, "recruitmentEnd", TimeChange::from),
                    optional(node, "recruitmentTarget", TextChange::from),
                    optional(node, "externalApplicationUrl", TextChange::from));
        }

        // 기간 전체 생략은 유지, 두 값을 모두 null로 보내면 기간을 삭제한다.
        public Changes {
            if ((recruitmentStart == null) != (recruitmentEnd == null)) {
                throw new IllegalArgumentException("모집 시작일과 종료일은 함께 변경해야 합니다.");
            }
            if (recruitmentStart != null) {
                Instant start = recruitmentStart.value();
                Instant end = recruitmentEnd.value();
                if ((start == null) != (end == null) || (start != null && end.isBefore(start))) {
                    throw new IllegalArgumentException("모집 기간이 올바르지 않습니다.");
                }
            }
        }
    }

    @Schema(type = "string", format = "date-time", nullable = true)
    public record TimeChange(@JsonValue Instant value) {
        static TimeChange from(JsonNode node) {
            return new TimeChange(node.isNull() ? null : Instant.parse(text(node)));
        }
    }
}
