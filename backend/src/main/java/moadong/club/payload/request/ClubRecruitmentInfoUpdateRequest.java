package moadong.club.payload.request;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import java.time.Instant;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

@Getter
@Accessors(fluent = true)
@NoArgsConstructor
public class ClubRecruitmentInfoUpdateRequest {
    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonDeserialize(using = ClubSaveTargetDeserializer.class)
    @JsonProperty private String id;
    @JsonProperty private Instant recruitmentStart;
    @JsonProperty private Instant recruitmentEnd;
    @JsonProperty private String recruitmentTarget;
    @JsonProperty private String externalApplicationUrl;
    @JsonProperty private Boolean sendNotification;
    @JsonIgnore private boolean hasExternalApplicationUrl;

    public ClubRecruitmentInfoUpdateRequest(Instant recruitmentStart, Instant recruitmentEnd,
                                            String recruitmentTarget, String externalApplicationUrl,
                                            Boolean sendNotification) {
        this.recruitmentStart = recruitmentStart;
        this.recruitmentEnd = recruitmentEnd;
        this.recruitmentTarget = recruitmentTarget;
        setExternalApplicationUrl(externalApplicationUrl);
        this.sendNotification = sendNotification;
    }

    // 필드를 생략하면 기존 URL을 유지하고, 명시적인 null이면 삭제하도록 전달 여부를 기록한다.
    @JsonSetter
    public void setExternalApplicationUrl(String value) {
        externalApplicationUrl = value;
        hasExternalApplicationUrl = true;
    }

    public boolean shouldSendNotification() {
        return Boolean.TRUE.equals(sendNotification);
    }
}
