package moadong.club.payload.dto;

import lombok.Builder;
import moadong.club.entity.Club;
import moadong.club.entity.ClubRecruitmentInformation;

import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

@Builder
public record ClubDetailedResult(
        String id,
        Long version,
        String name,
        String logo,
        String cover,
        List<String> tags,
        String state,
        List<String> feeds,
        String introduction,
        ClubDescriptionDto description,
        String presidentName,
        String presidentPhoneNumber,
        String recruitmentStart,
        String recruitmentEnd,
        String recruitmentTarget,
        String recruitmentStatus,
        String externalApplicationUrl,
        Map<String, String> socialLinks,
        String category,
        String division,
        String lastModifiedDate,
        List<ClubCalendarEventResult> calendarEvents,
        boolean hasCalendarConnection
) {

    public static ClubDetailedResult of(Club club) {
        return of(club, List.of(), false);
    }

    public static ClubDetailedResult of(Club club, List<ClubCalendarEventResult> calendarEvents) {
        return of(club, calendarEvents, calendarEvents != null && !calendarEvents.isEmpty());
    }

    public static ClubDetailedResult of(Club club, List<ClubCalendarEventResult> calendarEvents, boolean hasCalendarConnection) {
        ClubRecruitmentInformation clubRecruitmentInformation = club.getClubRecruitmentInformation();

        String start = "미정";
        String end = "미정";
        if (clubRecruitmentInformation.hasRecruitmentPeriod()) {
            DateTimeFormatter formatter = DateTimeFormatter.ofPattern("yyyy.MM.dd HH:mm");
            start = clubRecruitmentInformation.getRecruitmentStart().format(formatter);
            end = clubRecruitmentInformation.getRecruitmentEnd().format(formatter);
        }

        String lastModifiedDate = "";
        if (club.getClubRecruitmentInformation().getLastModifiedDate() != null) {
            DateTimeFormatter formatter = DateTimeFormatter.ofPattern("yyyy.MM.dd HH:mm");
            lastModifiedDate = club.getClubRecruitmentInformation().getLastModifiedDate().format(formatter);
        }

        return ClubDetailedResult.builder()
                .version(club.getVersion())
                .id(club.getId() == null ? "" : club.getId())
                .name(club.getName() == null ? "" : club.getName())
                .logo(clubRecruitmentInformation.getLogo() == null ? ""
                        : clubRecruitmentInformation.getLogo())
                .cover(clubRecruitmentInformation.getCover() == null ? ""
                        : clubRecruitmentInformation.getCover())
                .tags(clubRecruitmentInformation.getTags() == null ? List.of()
                        : clubRecruitmentInformation.getTags())
                .state(club.getState() == null ? "" : club.getState().name())
                .feeds(clubRecruitmentInformation.getFeedImages() == null ? List.of()
                        : clubRecruitmentInformation.getFeedImages())
                .category(club.getCategory() == null ? "" : club.getCategory())
                .division(club.getDivision() == null ? "" : club.getDivision())
                .introduction(clubRecruitmentInformation.getIntroduction() == null ? ""
                        : clubRecruitmentInformation.getIntroduction())
                .description(ClubDescriptionDto.from(club.getClubDescription()))
                .presidentName(clubRecruitmentInformation.getPresidentName() == null ? ""
                        : clubRecruitmentInformation.getPresidentName())
                .presidentPhoneNumber(
                        clubRecruitmentInformation.getPresidentTelephoneNumber() == null ? ""
                                : clubRecruitmentInformation.getPresidentTelephoneNumber())
                .recruitmentStart(start)
                .recruitmentEnd(end)
                .recruitmentTarget(clubRecruitmentInformation.getRecruitmentTarget() == null ? ""
                        : clubRecruitmentInformation.getRecruitmentTarget())
                .recruitmentStatus(clubRecruitmentInformation.getClubRecruitmentStatus() == null
                        ? "" : clubRecruitmentInformation.getClubRecruitmentStatus().toString())
                .externalApplicationUrl(club.getClubRecruitmentInformation().getExternalApplicationUrl() == null ? "" :
                        club.getClubRecruitmentInformation().getExternalApplicationUrl())
                .socialLinks(club.getSocialLinks() == null ? Map.of()
                        : club.getSocialLinks())
                .lastModifiedDate(lastModifiedDate)
                .calendarEvents(calendarEvents == null ? List.of() : calendarEvents)
                .hasCalendarConnection(hasCalendarConnection)
                .build();
    }

}
