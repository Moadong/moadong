package moadong.club.payload.request;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonValue;
import com.fasterxml.jackson.databind.JsonNode;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.StreamSupport;
import moadong.club.entity.ClubDescription;
import moadong.club.entity.ClubIdealCandidate;
import moadong.club.enums.ClubCategory;
import moadong.club.enums.ClubDivision;
import moadong.club.enums.SemesterTerm;
import moadong.club.payload.dto.ClubAwardDto;
import moadong.club.payload.dto.FaqDto;
import moadong.global.annotation.PhoneNumber;

public record ClubInfoPatchRequest(long version, @Valid Changes changes) {

    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public static ClubInfoPatchRequest from(JsonNode body) {
        requireObject(body, "version", "changes");
        JsonNode version = body.path("version");
        if (!version.isIntegralNumber() || !version.canConvertToLong() || version.longValue() < 0) {
            throw new IllegalArgumentException("조회 버전이 필요합니다.");
        }
        return new ClubInfoPatchRequest(version.longValue(), Changes.from(body.path("changes")));
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Changes(
            String name, ClubCategory category, ClubDivision division, List<String> tags,
            String introduction, String presidentName, @PhoneNumber String presidentPhoneNumber,
            Map<String, String> socialLinks, @Valid Description description
    ) {
        static Changes from(JsonNode node) {
            requireObject(node, "name", "category", "division", "tags", "introduction",
                    "presidentName", "presidentPhoneNumber", "socialLinks", "description");
            String name = optional(node, "name", ClubInfoPatchRequest::text);
            if (name != null && name.isBlank()) {
                throw new IllegalArgumentException("동아리 이름은 비울 수 없습니다.");
            }
            return new Changes(name,
                    optional(node, "category", value -> ClubCategory.valueOf(text(value))),
                    optional(node, "division", value -> ClubDivision.valueOf(text(value))),
                    optional(node, "tags", ClubInfoPatchRequest::strings),
                    optional(node, "introduction", ClubInfoPatchRequest::text),
                    optional(node, "presidentName", ClubInfoPatchRequest::text),
                    optional(node, "presidentPhoneNumber", ClubInfoPatchRequest::text),
                    optional(node, "socialLinks", Changes::links),
                    optional(node, "description", Description::from));
        }

        private static Map<String, String> links(JsonNode node) {
            requireObject(node, "instagram", "youtube", "x");
            Map<String, String> result = new HashMap<>();
            node.fields().forEachRemaining(entry -> result.put(entry.getKey(),
                    entry.getValue().isNull() ? null : text(entry.getValue())));
            return result;
        }
    }

    // 필드 생략은 null, 명시적인 삭제는 new TextChange(null)로 구분한다.
    @Schema(implementation = String.class, nullable = true)
    public record TextChange(@JsonValue String value) {
        static TextChange from(JsonNode value) {
            return new TextChange(value.isNull() ? null : text(value));
        }

        static String resolve(TextChange change, String stored) {
            return change == null ? stored : change.value();
        }
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Description(
            TextChange introDescription, TextChange activityDescription, TextChange benefits,
            @Valid Candidate idealCandidate,
            @Valid List<ClubAwardDto> awards, @Valid List<FaqDto> faqs
    ) {
        static Description from(JsonNode node) {
            requireObject(node, "introDescription", "activityDescription", "benefits",
                    "idealCandidate", "awards", "faqs");
            return new Description(
                    optional(node, "introDescription", TextChange::from),
                    optional(node, "activityDescription", TextChange::from),
                    optional(node, "benefits", TextChange::from),
                    optional(node, "idealCandidate", Candidate::from),
                    optional(node, "awards", value -> list(value, Description::award)),
                    optional(node, "faqs", value -> list(value, Description::faq)));
        }

        private static ClubAwardDto award(JsonNode node) {
            requireObject(node, "year", "semesterTerm", "achievements");
            JsonNode year = node.path("year");
            if (!year.isIntegralNumber() || !year.canConvertToInt()) {
                throw new IllegalArgumentException("수상 연도가 필요합니다.");
            }
            return new ClubAwardDto(year.intValue(), SemesterTerm.valueOf(text(node.path("semesterTerm"))),
                    strings(node.path("achievements")));
        }

        private static FaqDto faq(JsonNode node) {
            requireObject(node, "question", "answer");
            return new FaqDto(text(node.path("question")), text(node.path("answer")));
        }

        public ClubDescription applyTo(ClubDescription stored) {
            ClubDescription old = stored == null ? new ClubDescription() : stored;
            return ClubDescription.builder()
                    .introDescription(TextChange.resolve(introDescription, old.getIntroDescription()))
                    .activityDescription(TextChange.resolve(activityDescription, old.getActivityDescription()))
                    .benefits(TextChange.resolve(benefits, old.getBenefits()))
                    .idealCandidate(idealCandidate == null ? old.getIdealCandidate()
                            : idealCandidate.applyTo(old.getIdealCandidate()))
                    .awards(awards == null ? old.getAwards() : awards.stream().map(ClubAwardDto::toEntity).toList())
                    .faqs(faqs == null ? old.getFaqs() : faqs.stream().map(FaqDto::toEntity).toList())
                    .build();
        }
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Candidate(List<@Size(max = 10) String> tags, TextChange content) {
        static Candidate from(JsonNode node) {
            requireObject(node, "tags", "content");
            return new Candidate(optional(node, "tags", ClubInfoPatchRequest::strings),
                    optional(node, "content", TextChange::from));
        }

        ClubIdealCandidate applyTo(ClubIdealCandidate stored) {
            ClubIdealCandidate old = stored == null ? new ClubIdealCandidate() : stored;
            return new ClubIdealCandidate(tags == null ? old.getTags() : tags,
                    TextChange.resolve(content, old.getContent()));
        }
    }

    // 전역 Jackson 설정과 무관하게 이 API에서 허용한 키와 자료형만 받는다.
    private static void requireObject(JsonNode node, String... keys) {
        if (!node.isObject() || node.isEmpty()) {
            throw new IllegalArgumentException("비어 있지 않은 객체가 필요합니다.");
        }
        var allowed = Set.of(keys);
        node.fieldNames().forEachRemaining(key -> {
            if (!allowed.contains(key)) {
                throw new IllegalArgumentException("허용되지 않은 수정 항목입니다.");
            }
        });
    }

    private static <T> T optional(JsonNode node, String key, Function<JsonNode, T> parse) {
        return node.has(key) ? parse.apply(node.get(key)) : null;
    }

    private static String text(JsonNode node) {
        if (!node.isTextual()) {
            throw new IllegalArgumentException("문자열이 필요합니다.");
        }
        return node.textValue();
    }

    private static List<String> strings(JsonNode node) {
        return list(node, ClubInfoPatchRequest::text);
    }

    private static <T> List<T> list(JsonNode node, Function<JsonNode, T> parse) {
        if (!node.isArray()) {
            throw new IllegalArgumentException("목록이 필요합니다.");
        }
        return StreamSupport.stream(node.spliterator(), false).map(parse).toList();
    }
}
