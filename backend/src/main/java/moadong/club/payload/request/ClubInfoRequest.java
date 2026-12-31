package moadong.club.payload.request;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import moadong.club.payload.dto.ClubDescriptionDto;
import moadong.club.enums.ClubCategory;
import moadong.club.enums.ClubDivision;
import moadong.global.annotation.PhoneNumber;

import java.util.List;
import java.util.Map;

public record ClubInfoRequest(
    @NotBlank
    String name,
    ClubCategory category,
    ClubDivision division,
    List<String> tags,
    String introduction,
    String presidentName,
    @NotNull
    ClubDescriptionDto description,
    @PhoneNumber
    String presidentPhoneNumber,
    Map<String, String> socialLinks,
    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonDeserialize(using = ClubSaveTargetDeserializer.class)
    String id
) {
    public ClubInfoRequest(String name, ClubCategory category, ClubDivision division, List<String> tags,
                           String introduction, String presidentName, ClubDescriptionDto description,
                           String presidentPhoneNumber, Map<String, String> socialLinks) {
        this(name, category, division, tags, introduction, presidentName, description, presidentPhoneNumber,
                socialLinks, null);
    }
}
