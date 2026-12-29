package moadong.club.entity;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;

import java.util.List;

@Getter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class ClubDescription {

    public static final int MAX_INTRO_LENGTH = 500;
    public static final int MAX_ACTIVITY_LENGTH = 1000;
    public static final int MAX_IDEAL_CANDIDATE_LENGTH = 700;
    public static final int MAX_BENEFITS_LENGTH = 1000;

    private String introDescription;

    private String activityDescription;

    private List<ClubAward> awards;

    private ClubIdealCandidate idealCandidate;

    private String benefits;

    private List<Faq> faqs;

    void validateLengthsAgainst(ClubDescription stored) {
        ClubDescription previous = stored == null ? new ClubDescription() : stored;
        validateLength(introDescription, previous.introDescription, MAX_INTRO_LENGTH,
                ErrorCode.TOO_LONG_INTRO_DESCRIPTION);
        validateLength(activityDescription, previous.activityDescription, MAX_ACTIVITY_LENGTH,
                ErrorCode.TOO_LONG_ACTIVITY_DESCRIPTION);
        validateLength(idealCandidateContent(), previous.idealCandidateContent(), MAX_IDEAL_CANDIDATE_LENGTH,
                ErrorCode.TOO_LONG_IDEAL_CANDIDATE_CONTENT);
        validateLength(benefits, previous.benefits, MAX_BENEFITS_LENGTH, ErrorCode.TOO_LONG_BENEFITS);
    }

    private String idealCandidateContent() {
        return idealCandidate == null ? null : idealCandidate.getContent();
    }

    private static void validateLength(String requested, String stored, int limit, ErrorCode error) {
        // 기존 초과 글은 마지막으로 저장한 길이까지 유지하거나 교체할 수 있다.
        int allowed = Math.max(limit, stored == null ? 0 : stored.length());
        if (requested != null && requested.length() > allowed) {
            throw new RestApiException(error);
        }
    }
}
