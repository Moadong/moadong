package moadong.club.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import moadong.club.enums.ClubRecruitmentStatus;
import moadong.club.enums.ClubState;
import moadong.club.payload.request.ClubInfoPatchRequest;
import moadong.club.payload.request.ClubInfoRequest;
import moadong.club.payload.request.ClubRecruitmentInfoUpdateRequest;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import org.javers.core.metamodel.annotation.DiffIgnore;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.Version;
import org.springframework.data.domain.Persistable;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;
import org.springframework.util.StringUtils;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Document("clubs")
@AllArgsConstructor
@Getter
public class Club implements Persistable<String> {

    @Id
    private String id;

    @Indexed(name = "uk_club_name_not_blank", unique = true,
            partialFilter = "{ \"name\": { \"$type\": \"string\", \"$gt\": \"\" } }")
    private String name;

    private String category;

    private String division;

    private ClubState state;

    private String userId;

    @DiffIgnore
    private Map<String, String> socialLinks;

    @Field("recruitmentInformation")
    private ClubRecruitmentInformation clubRecruitmentInformation;

    @Field("description")
    private ClubDescription clubDescription;

    @Version
    private Long version;

    // 기존 문서의 누락·null은 자동 공개 대상이 아니다. 신규 동아리 계정만 명시적으로 설정한다.
    @JsonIgnore
    @Getter(AccessLevel.NONE)
    private Boolean initialPublishPending;

    public static Club forRegistration(String id, String userId) {
        Club club = new Club(id, userId);
        club.initialPublishPending = true;
        return club;
    }

    public boolean isInitialPublishPending() {
        return Boolean.TRUE.equals(initialPublishPending) && state == ClubState.UNAVAILABLE;
    }

    public Club() {
        this.name = "";
        this.category = "";
        this.division = "";
        this.state = ClubState.UNAVAILABLE;
        this.clubRecruitmentInformation = ClubRecruitmentInformation.builder().build();
        this.clubDescription = ClubDescription.builder().build();
    }

    public Club(String userId) {
        this.name = "";
        this.category = "";
        this.division = "";
        this.state = ClubState.UNAVAILABLE;
        this.clubRecruitmentInformation = ClubRecruitmentInformation.builder().build();
        this.userId = userId;
        this.clubDescription = ClubDescription.builder().build();
    }

    public Club(String id, String userId) {
        this.id = id;
        this.name = "";
        this.category = "";
        this.division = "";
        this.state = ClubState.UNAVAILABLE;
        this.clubRecruitmentInformation = ClubRecruitmentInformation.builder().build();
        this.userId = userId;
        this.clubDescription = ClubDescription.builder().build();
    }

    @Builder
    public Club(String name, String category, String division,
                String userId,
                ClubRecruitmentInformation clubRecruitmentInformation) {
        this.name = name;
        this.category = category;
        this.division = division;
        this.userId = userId;
        this.clubRecruitmentInformation = clubRecruitmentInformation;
        this.clubDescription = ClubDescription.builder().build();
    }

    public void update(ClubInfoRequest request) {
        validateTags(request.tags());
        validateIntroduction(request.introduction());
        ClubDescription nextDescription = request.description().toEntity();
        nextDescription.validateLengthsAgainst(this.clubDescription);

        this.name = request.name();
        this.category = request.category().name();
        this.division = request.division().name();
        this.socialLinks = request.socialLinks();
        this.clubRecruitmentInformation.update(request);
        this.clubDescription = nextDescription;
        publishIfReady();
    }

    public void patchInfo(ClubInfoPatchRequest.Changes changes) {
        if (changes.tags() != null) {
            validateTags(changes.tags());
        }
        if (changes.introduction() != null) {
            validateIntroduction(changes.introduction());
        }
        if (changes.description() != null) {
            ClubDescription next = changes.description().applyTo(clubDescription);
            next.validateLengthsAgainst(clubDescription);
            clubDescription = next;
        }

        if (changes.name() != null) name = changes.name();
        if (changes.category() != null) category = changes.category().name();
        if (changes.division() != null) division = changes.division().name();
        if (changes.socialLinks() != null) {
            var links = socialLinks == null ? new HashMap<String, String>() : new HashMap<>(socialLinks);
            changes.socialLinks().forEach((key, value) -> {
                if (value == null) links.remove(key);
                else links.put(key, value);
            });
            socialLinks = links;
        }
        clubRecruitmentInformation.patchInfo(changes);
        publishIfReady();
    }

    private void publishIfReady() {
        if (isInitialPublishPending() && StringUtils.hasText(name)
                && StringUtils.hasText(category) && StringUtils.hasText(division)) {
            updateState(ClubState.AVAILABLE);
        }
    }

    private void validateTags(List<String> tags) {
        if (tags.size() > 3) {
            throw new RestApiException(ErrorCode.TOO_MANY_TAGS);
        }

        for (String tag : tags) {
            if (tag.length() > 5) {
                throw new RestApiException(ErrorCode.TOO_LONG_TAG);
            }
        }
    }

    private void validateIntroduction(String introduction) {
        if (introduction.length() > 24) {
            throw new RestApiException(ErrorCode.TOO_LONG_INTRODUCTION);
        }
    }

    public void update(ClubRecruitmentInfoUpdateRequest request) {
        clubRecruitmentInformation.updateDescription(request);
    }

    public void updateLogo(String logo) {
        this.clubRecruitmentInformation.updateLogo(logo);
    }

    public void updateCover(String cover) {
        this.clubRecruitmentInformation.updateCover(cover);
    }

    public void updateFeedImages(List<String> feedImages) {
        this.clubRecruitmentInformation.updateFeedImages(feedImages);
    }

    public void updateRecruitmentStatus(ClubRecruitmentStatus clubRecruitmentStatus) {
        this.clubRecruitmentInformation.updateRecruitmentStatus(clubRecruitmentStatus);
    }

    public void updateState(ClubState state) {
        // 최초 저장 전 운영자가 같은 UNAVAILABLE을 지정해도 자동 공개를 해제한다.
        this.initialPublishPending = false;
        this.state = state;
    }

    @Override
    public boolean isNew() {
        return this.version == null;
    }
}
