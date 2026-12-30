package moadong.club.payload.request;

import static moadong.club.payload.request.ClubPatchFields.*;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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

public record ClubInfoPatchRequest(long version, @Valid Changes changes,
                                   @JsonInclude(JsonInclude.Include.NON_NULL) String expectedClubId) {

    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public static ClubInfoPatchRequest from(JsonNode body) {
        requireObject(body, "version", "changes", "expectedClubId");
        return new ClubInfoPatchRequest(requireVersion(body), Changes.from(body.path("changes")),
                optional(body, "expectedClubId", ClubSaveTargetDeserializer::parse));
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
            String name = optional(node, "name", ClubPatchFields::text);
            if (name != null && name.isBlank()) {
                throw new IllegalArgumentException("동아리 이름은 비울 수 없습니다.");
            }
            return new Changes(name,
                    optional(node, "category", value -> ClubCategory.valueOf(text(value))),
                    optional(node, "division", value -> ClubDivision.valueOf(text(value))),
                    optional(node, "tags", ClubInfoPatchRequest::strings),
                    optional(node, "introduction", ClubPatchFields::text),
                    optional(node, "presidentName", ClubPatchFields::text),
                    optional(node, "presidentPhoneNumber", ClubPatchFields::text),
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
    private static List<String> strings(JsonNode node) {
        return list(node, ClubPatchFields::text);
    }

    private static <T> List<T> list(JsonNode node, Function<JsonNode, T> parse) {
        if (!node.isArray()) {
            throw new IllegalArgumentException("목록이 필요합니다.");
        }
        return StreamSupport.stream(node.spliterator(), false).map(parse).toList();
    }
}
