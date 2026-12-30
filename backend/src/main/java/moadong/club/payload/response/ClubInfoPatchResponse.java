package moadong.club.payload.response;

import java.util.List;
import java.util.Map;
import moadong.club.entity.Club;
import moadong.club.payload.dto.ClubDescriptionDto;

// 저장과 무관한 캘린더 연동 여부 등은 조회하지 않고 실제 저장된 편집 항목과 버전만 돌려준다.
public record ClubInfoPatchResponse(SavedInfo club) {
    public record SavedInfo(
            String id, long version, String name, String category, String division,
            List<String> tags, String introduction, String presidentName, String presidentPhoneNumber,
            Map<String, String> socialLinks, ClubDescriptionDto description
    ) {}

    public static ClubInfoPatchResponse of(Club saved) {
        var info = saved.getClubRecruitmentInformation();
        return new ClubInfoPatchResponse(new SavedInfo(
                saved.getId(), saved.getVersion(), saved.getName(), saved.getCategory(), saved.getDivision(),
                info.getTags(), info.getIntroduction(), info.getPresidentName(), info.getPresidentTelephoneNumber(),
                saved.getSocialLinks(), ClubDescriptionDto.from(saved.getClubDescription())));
    }
}
