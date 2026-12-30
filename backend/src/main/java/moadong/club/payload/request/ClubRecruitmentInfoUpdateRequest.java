package moadong.club.payload.request;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonSetter;
import java.time.Instant;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.experimental.Accessors;

@Getter
@Accessors(fluent = true)
@NoArgsConstructor
public class ClubRecruitmentInfoUpdateRequest {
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

    // 기존 관리자 화면은 URL을 보내지 않고 운영자 포털은 삭제할 때 null을 보낸다.
    @JsonSetter
    public void setExternalApplicationUrl(String value) {
        externalApplicationUrl = value;
        hasExternalApplicationUrl = true;
    }

    public boolean shouldSendNotification() {
        return Boolean.TRUE.equals(sendNotification);
    }
}
