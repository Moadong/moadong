package moadong.club.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import lombok.AllArgsConstructor;
import moadong.club.payload.request.ClubApplicantDeleteRequest;
import moadong.club.payload.request.ClubApplicantEditRequest;
import moadong.club.payload.request.ClubApplicationFormCreateRequest;
import moadong.club.payload.request.ClubApplicationFormEditRequest;
import moadong.club.service.AiApplicationDraftService;
import moadong.club.service.ClubApplyAdminService;
import moadong.global.payload.Response;
import moadong.sse.service.ApplicantsStatusShareSse;
import moadong.user.annotation.CurrentUser;
import moadong.user.payload.CustomUserDetails;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;


@RestController
@RequestMapping("/api/club")
@AllArgsConstructor
@Tag(name = "Club_Apply_Admin", description = "클럽 지원서 관리자 API")
public class ClubApplyAdminController {

    private final ClubApplyAdminService clubApplyAdminService;
    private final ApplicantsStatusShareSse sse;
    private final AiApplicationDraftService aiApplicationDraftService;

    @PostMapping("/application")
    @Operation(summary = "클럽 지원서 양식 생성", description = "클럽 지원서 양식을 생성합니다")
    @PreAuthorize("isAuthenticated()")
    @SecurityRequirement(name = "BearerAuth")
    public ResponseEntity<?> createClubApplicationForm(@CurrentUser CustomUserDetails user,
                                                       @RequestBody @Validated ClubApplicationFormCreateRequest request) {
        clubApplyAdminService.createClubApplicationForm(user, request);
        return Response.ok("success create application");
    }

    @PatchMapping("/application/{applicationFormId}")
    @Operation(summary = "클럽 지원서 양식 수정",
            description = "클럽 지원서 양식을 부분적으로 수정합니다.<br>" +
                    "수정 가능한 정보는 다음과 같습니다.<br>" +
                    "- 지원서 제목 (title)<br>" +
                    "- 지원서 설명 (description)<br>" +
                    "- 활성화 여부 (active)<br>" +
                    "- 질문 목록 (questions)<br>" +
                    "- 모집 학년도 (semesterYear)"
    )
    @PreAuthorize("isAuthenticated()")
    @SecurityRequirement(name = "BearerAuth")
    public ResponseEntity<?> editClubApplicationForm(@PathVariable String applicationFormId,
                                                     @CurrentUser CustomUserDetails user,
                                                     @RequestBody @Validated ClubApplicationFormEditRequest request) {
        clubApplyAdminService.editClubApplication(applicationFormId, user, request);
        return Response.ok("success edit application");
    }

    @GetMapping("/application")
    @Operation(summary = "클럽의 모든 지원서 양식 목록 불러오기", description = "클럽의 모든 지원서 양식들을 연도·활성화 여부별로 분류하여 불러옵니다")
    @PreAuthorize("isAuthenticated()")
    @SecurityRequirement(name = "BearerAuth")
    public ResponseEntity<?> getClubApplications(@CurrentUser CustomUserDetails user) {
        return Response.ok(clubApplyAdminService.getClubApplicationForms(user));
    }

    @DeleteMapping("/application/{applicationFormId}")
    @Operation(summary = "클럽 지원서 양식 삭제", description = "클럽의 지원서 양식을 삭제합니다")
    @PreAuthorize("isAuthenticated()")
    @SecurityRequirement(name = "BearerAuth")
    public ResponseEntity<?> deleteClubApplicationForm(@PathVariable String applicationFormId,
                                                       @CurrentUser CustomUserDetails user) {
        clubApplyAdminService.deleteClubApplicationForm(applicationFormId, user);
        return Response.ok("success delete application");
    }

    @PostMapping("/application/{applicationFormId}/duplicate")
    @Operation(summary = "클럽 지원서 양식 복제", description = "클럽의 지원서 양식을 복제합니다")
    @PreAuthorize("isAuthenticated()")
    @SecurityRequirement(name = "BearerAuth")
    public ResponseEntity<?> duplicateClubApplicationForm(@PathVariable String applicationFormId,
                                                          @CurrentUser CustomUserDetails user) {
        clubApplyAdminService.duplicateClubApplicationForm(applicationFormId, user);
        return Response.ok("success duplicate application");
    }

    @PostMapping("/application/ai-draft")
    @Operation(summary = "AI 지원서 초안 생성",
            description = "동아리 상세 정보를 바탕으로 지원서 초안(제목·설명·질문 목록)을 생성합니다.<br>"
                    + "AI 생성 실패 시에도 200으로 기본 템플릿 문항을 반환하며, aiGenerated=false로 표시됩니다.<br>"
                    + "월 한도 초과 시 429, 사용 횟수를 확인할 수 없으면(Redis 장애) 503을 반환합니다.")
    @PreAuthorize("isAuthenticated()")
    @SecurityRequirement(name = "BearerAuth")
    public ResponseEntity<?> generateApplicationDraft(@CurrentUser CustomUserDetails user) {
        return Response.ok(aiApplicationDraftService.generateDraft(user));
    }

    @GetMapping("/application/ai-draft/quota")
    @Operation(summary = "AI 지원서 초안 생성 잔여 횟수 조회",
            description = "이번 달 AI 초안 생성 한도(limit)와 사용(used)·잔여(remaining) 횟수를 조회합니다.<br>"
                    + "카운트를 증가시키지 않는 읽기 전용 조회입니다.")
    @PreAuthorize("isAuthenticated()")
    @SecurityRequirement(name = "BearerAuth")
    public ResponseEntity<?> getApplicationDraftQuota(@CurrentUser CustomUserDetails user) {
        return Response.ok(aiApplicationDraftService.getQuota(user));
    }

    @GetMapping("/apply/info/{applicationFormId}")
    @Operation(summary = "클럽 지원자 현황", description = "클럽 지원자 현황을 불러옵니다")
    @PreAuthorize("isAuthenticated()")
    @SecurityRequirement(name = "BearerAuth")
    public ResponseEntity<?> getApplyInfo(@PathVariable String applicationFormId,
                                          @CurrentUser CustomUserDetails user) {
        return Response.ok(clubApplyAdminService.getClubApplyInfo(applicationFormId, user));
    }

    @PutMapping("/applicant/{applicationFormId}")
    @Operation(summary = "지원자의 지원서 정보 변경",
            description = "여러 지원자의 지원서 정보를 일괄 수정합니다.<br>"
                    + "요청 본문은 ClubApplicantEditRequest 객체의 배열이며, 각 원소는 applicantId, memo, status를 포함합니다."
    )
    @PreAuthorize("isAuthenticated()")
    @SecurityRequirement(name = "BearerAuth")
    public ResponseEntity<?> editApplicantDetail(@PathVariable String applicationFormId,
                                                 @RequestBody @Valid @NotEmpty List<ClubApplicantEditRequest> request,
                                                 @CurrentUser CustomUserDetails user) {
        clubApplyAdminService.editApplicantDetail(applicationFormId, request, user);
        return Response.ok("success edit applicant");
    }

    @DeleteMapping("/applicant/{applicationFormId}")
    @Operation(summary = "지원자 삭제",
            description = "클럽 지원자의 지원서를 삭제합니다"
    )
    @PreAuthorize("isAuthenticated()")
    @SecurityRequirement(name = "BearerAuth")
    public ResponseEntity<?> removeApplicant(@PathVariable String applicationFormId,
                                             @RequestBody @Validated ClubApplicantDeleteRequest request,
                                             @CurrentUser CustomUserDetails user) {
        clubApplyAdminService.deleteApplicant(applicationFormId, request, user);
        return Response.ok("success delete applicant");
    }

    @GetMapping(value = "/applicant/{applicationFormId}/sse", produces = "text/event-stream")
    @Operation(summary = "지원자 상태 변경 실시간 이벤트",
            description = "지원자의 상태 변경을 실시간으로 받아볼 수 있는 SSE 엔드포인트입니다.")
    @PreAuthorize("isAuthenticated()")
    @SecurityRequirement(name = "BearerAuth")
    public SseEmitter getApplicantStatusEvents(HttpServletResponse response,
                                              @PathVariable String applicationFormId,
                                               @CurrentUser CustomUserDetails user) {
        response.addHeader("X-Accel-Buffering", "no");
        response.addHeader("Cache-Control", "no-cache");
        return sse.createSseSession(applicationFormId, user);
    }

}
