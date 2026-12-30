package moadong.club.entity;

import jakarta.persistence.Column;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import moadong.club.enums.ClubRecruitmentStatus;
import moadong.club.payload.request.ClubInfoPatchRequest;
import moadong.club.payload.request.ClubInfoRequest;
import moadong.club.payload.request.ClubRecruitmentInfoPatchRequest;
import moadong.club.payload.request.ClubRecruitmentInfoUpdateRequest;
import moadong.global.RegexConstants;
import org.checkerframework.common.aliasing.qual.Unique;
import org.javers.core.metamodel.annotation.DiffIgnore;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;

@AllArgsConstructor
@Getter
@Builder(toBuilder = true)
public class ClubRecruitmentInformation {

//    @Id
//    private String id;

    @Column(length = 1024)
    @Unique
    @DiffIgnore
    private String logo;

    @Column(length = 1024)
    @Unique
    @DiffIgnore
    private String cover;

    @Column(length = 30)
    private String introduction;

    @Column(length = 5)
    private String presidentName;

    @Pattern(regexp = RegexConstants.PHONE_NUMBER, message = "전화번호 형식이 올바르지 않습니다.")
    @Column(length = 13)
    @DiffIgnore
    private String presidentTelephoneNumber;

    private Instant recruitmentStart;

    private Instant recruitmentEnd;

    private String recruitmentTarget;

    @DiffIgnore
    String externalApplicationUrl;

    @DiffIgnore
    private List<String> feedImages;

    private List<String> tags;

    @Enumerated(EnumType.STRING)
    @NotNull
    @DiffIgnore
    private ClubRecruitmentStatus clubRecruitmentStatus;

    @DiffIgnore
    private LocalDateTime lastModifiedDate;

    public void updateLogo(String logo) {
        this.logo = logo;
    }

    public void updateRecruitmentStatus(ClubRecruitmentStatus status) {
        this.clubRecruitmentStatus = status;
    }

    public void updateDescription(ClubRecruitmentInfoUpdateRequest request) {
        this.recruitmentStart = request.recruitmentStart();
        this.recruitmentEnd = request.recruitmentEnd();
        this.recruitmentTarget = request.recruitmentTarget();
        if (request.hasExternalApplicationUrl()) {
            this.externalApplicationUrl = request.externalApplicationUrl();
        }
    }

    public void patchRecruitment(ClubRecruitmentInfoPatchRequest.Changes changes) {
        if (changes.recruitmentStart() != null) {
            recruitmentStart = changes.recruitmentStart().value();
            recruitmentEnd = changes.recruitmentEnd().value();
        }
        if (changes.recruitmentTarget() != null) recruitmentTarget = changes.recruitmentTarget().value();
        if (changes.externalApplicationUrl() != null) externalApplicationUrl = changes.externalApplicationUrl().value();
    }

    public boolean hasRecruitmentPeriod() {
        return recruitmentStart != null && recruitmentEnd != null;
    }

    public ZonedDateTime getRecruitmentStart() {
        ZoneId seoulZone = ZoneId.of("Asia/Seoul");
        if (recruitmentStart == null) {
            return null;
        }
        return recruitmentStart.atZone(seoulZone);
    }

    public ZonedDateTime getRecruitmentEnd() {
        ZoneId seoulZone = ZoneId.of("Asia/Seoul");
        if (recruitmentEnd == null) {
            return null;
        }
        return recruitmentEnd.atZone(seoulZone);
    }

    public int getFeedAmounts() {
        return this.feedImages.size();
    }

    public void updateFeedImages(List<String> feedImages) {
        this.feedImages = feedImages;
    }

    public void update(ClubInfoRequest request) {
        this.introduction = request.introduction();
        this.presidentName = request.presidentName();
        this.presidentTelephoneNumber = request.presidentPhoneNumber();
        this.tags = request.tags();
    }

    public void patchInfo(ClubInfoPatchRequest.Changes changes) {
        if (changes.introduction() != null) introduction = changes.introduction();
        if (changes.presidentName() != null) presidentName = changes.presidentName();
        if (changes.presidentPhoneNumber() != null) presidentTelephoneNumber = changes.presidentPhoneNumber();
        if (changes.tags() != null) tags = changes.tags();
    }

    public void updateCover(String cover) {
        this.cover = cover;
    }

    private void setLastModifiedDate(LocalDateTime lastModifiedDate) {
        this.lastModifiedDate = lastModifiedDate;
    }

    public void updateLastModifiedDate() {
        setLastModifiedDate(LocalDateTime.now());
    }
}
