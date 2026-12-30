package moadong.club.payload.response;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.time.Instant;
import moadong.club.entity.Club;
import moadong.club.enums.ClubRecruitmentStatus;

public record ClubRecruitmentInfoPatchResponse(SavedRecruitment club) {
    public record SavedRecruitment(
            String id, long version,
            @JsonFormat(shape = JsonFormat.Shape.STRING) Instant recruitmentStart,
            @JsonFormat(shape = JsonFormat.Shape.STRING) Instant recruitmentEnd,
            String recruitmentTarget, String externalApplicationUrl, ClubRecruitmentStatus recruitmentStatus
    ) {}

    public static ClubRecruitmentInfoPatchResponse of(Club saved) {
        var info = saved.getClubRecruitmentInformation();
        var start = info.getRecruitmentStart();
        var end = info.getRecruitmentEnd();
        return new ClubRecruitmentInfoPatchResponse(new SavedRecruitment(
                saved.getId(), saved.getVersion(), start == null ? null : start.toInstant(),
                end == null ? null : end.toInstant(), info.getRecruitmentTarget(),
                info.getExternalApplicationUrl(), info.getClubRecruitmentStatus()));
    }
}
