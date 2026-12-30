package moadong.club.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.AllArgsConstructor;
import moadong.club.payload.request.ClubInfoPatchRequest;
import moadong.club.payload.request.ClubInfoRequest;
import moadong.club.payload.request.ClubRecruitmentInfoPatchRequest;
import moadong.club.payload.request.ClubRecruitmentInfoUpdateRequest;
import moadong.club.payload.response.ClubCalendarEventsResponse;
import moadong.club.payload.response.ClubDetailedResponse;
import moadong.club.payload.response.ClubInfoPatchResponse;
import moadong.club.payload.response.ClubRecruitmentInfoPatchResponse;
import moadong.club.service.ClubProfileService;
import moadong.global.payload.Response;
import moadong.user.annotation.CurrentUser;
import moadong.user.payload.CustomUserDetails;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/club")
@AllArgsConstructor
@Tag(name = "Club", description = "클럽 API")
public class ClubProfileController {

    private static final String PUT_TARGET = "id를 보내면 로그인한 계정의 동아리와 대조하고 불일치 시 409(600-23)를 반환합니다.";
    private static final String PATCH_TARGET = "편집 시작 시 조회한 동아리 ID를 expectedClubId로 보냅니다. "
            + "대상 불일치(409, 600-23)는 재적용할 수 없습니다. 같은 동아리의 버전 충돌(409, 100-1)만 재조회 후 재적용합니다. "
            + "구버전 호환을 위해 ID 생략을 허용합니다.";

    private final ClubProfileService clubProfileService;

    @GetMapping("/{clubId}")
    @Operation(summary = "클럽 상세 정보 조회", description = "클럽 상세 정보를 조회합니다.")
    public ResponseEntity<?> getClubDetail(@PathVariable String clubId) {
        ClubDetailedResponse clubDetailedPageResponse = clubProfileService.getClubDetail(clubId);
        return Response.ok(clubDetailedPageResponse);
    }

    @GetMapping("/@{clubName}")
    @Operation(summary = "클럽 상세 정보 조회", description = "클럽 이름을 이용해 상세 정보를 조회합니다.")
    public ResponseEntity<?> getClubDetailByClubName(@PathVariable String clubName) {
        ClubDetailedResponse clubDetailedResponse = clubProfileService.getClubDetailByClubName(clubName);
        return Response.ok(clubDetailedResponse);
    }

    @GetMapping("/{clubId}/calendar-events")
    @Operation(summary = "클럽 행사 일정 조회", description = "클럽 행사 일정을 조회합니다.")
    public ResponseEntity<?> getClubCalendarEvents(@PathVariable String clubId) {
        ClubCalendarEventsResponse response = clubProfileService.getClubCalendarEvents(clubId);
        return Response.ok(response);
    }

    @GetMapping("/@{clubName}/calendar-events")
    @Operation(summary = "클럽 행사 일정 조회", description = "클럽 이름으로 행사 일정을 조회합니다.")
    public ResponseEntity<?> getClubCalendarEventsByClubName(@PathVariable String clubName) {
        ClubCalendarEventsResponse response = clubProfileService.getClubCalendarEventsByClubName(clubName);
        return Response.ok(response);
    }


    @PutMapping("/info")
    @Operation(summary = "클럽 약력 수정", description = "클럽 약력을 수정합니다.<br>"
        + "tags는 최대 2개, 5글자 이내로 입력해야 합니다.<br>"
        + "introduction은 24글자 이내로 입력해야 합니다.<br>" + PUT_TARGET)
    @PreAuthorize("isAuthenticated()")  // 인증 필요
    @SecurityRequirement(name = "BearerAuth")
    public ResponseEntity<?> updateClubInfo(
        @CurrentUser CustomUserDetails user,
        @RequestBody @Validated ClubInfoRequest request) {
        clubProfileService.updateClubInfo(request, user);
        return Response.ok("success update club");
    }

    @PatchMapping("/info")
    @Operation(summary = "조회 버전을 확인하고 클럽 약력의 변경 항목만 수정합니다.", description = PATCH_TARGET)
    @PreAuthorize("isAuthenticated()")
    @SecurityRequirement(name = "BearerAuth")
    public ResponseEntity<Response<ClubInfoPatchResponse>> patchClubInfo(
            @CurrentUser CustomUserDetails user,
            @RequestBody @Validated ClubInfoPatchRequest request) {
        return Response.ok(clubProfileService.patchClubInfo(request, user));
    }

    @PatchMapping("/description")
    @Operation(summary = "조회 버전과 일치하는 동아리 모집정보의 변경 항목만 수정합니다.",
            description = "모집 시작일과 종료일은 함께 변경합니다. 생략은 유지, null은 삭제입니다.<br>" + PATCH_TARGET)
    @PreAuthorize("isAuthenticated()")
    @SecurityRequirement(name = "BearerAuth")
    public ResponseEntity<Response<ClubRecruitmentInfoPatchResponse>> patchClubRecruitmentInfo(
            @CurrentUser CustomUserDetails user,
            @RequestBody ClubRecruitmentInfoPatchRequest request) {
        return Response.ok(clubProfileService.patchClubRecruitmentInfo(request, user));
    }

    @PutMapping("/description")
    @Operation(summary = "클럽 모집정보 수정", description = PUT_TARGET)
    @PreAuthorize("isAuthenticated()")
    @SecurityRequirement(name = "BearerAuth")
    public ResponseEntity<?> updateClubRecruitmentInfo(
        @CurrentUser CustomUserDetails user,
        @RequestBody ClubRecruitmentInfoUpdateRequest request) {
        clubProfileService.updateClubRecruitmentInfo(request, user);
        return Response.ok("success update club");
    }
}
