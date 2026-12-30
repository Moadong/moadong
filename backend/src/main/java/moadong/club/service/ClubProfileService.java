package moadong.club.service;

import com.mongodb.MongoException;
import lombok.AllArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import moadong.analytics.service.ClubAnalyticsRecordService;
import moadong.calendar.service.CalendarAggregationService;
import moadong.club.entity.Club;
import moadong.club.payload.dto.ClubCalendarEventResult;
import moadong.club.payload.dto.ClubDetailedResult;
import moadong.club.payload.request.ClubInfoPatchRequest;
import moadong.club.payload.request.ClubInfoRequest;
import moadong.club.payload.request.ClubRecruitmentInfoPatchRequest;
import moadong.club.payload.request.ClubRecruitmentInfoUpdateRequest;
import moadong.club.payload.request.ClubStateUpdateRequest;
import moadong.club.payload.response.ClubCalendarEventsResponse;
import moadong.club.payload.response.ClubDetailedResponse;
import moadong.club.payload.response.ClubInfoPatchResponse;
import moadong.club.payload.response.ClubListResponse;
import moadong.club.payload.response.ClubRecruitmentInfoPatchResponse;
import moadong.club.repository.ClubDetailRepository;
import moadong.club.repository.ClubDetailRepository.ClubWithCalendar;
import moadong.club.repository.ClubRepository;
import moadong.club.util.RecruitmentStateCalculator;
import moadong.club.util.RecruitmentStateNotificationBuilder;
import moadong.fcm.port.PushNotificationPort;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.global.util.ObjectIdConverter;
import moadong.user.payload.CustomUserDetails;
import org.bson.types.ObjectId;
import org.javers.core.Javers;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.List;
import java.util.Optional;
import java.util.function.Supplier;

@Service
@AllArgsConstructor
@Slf4j
public class ClubProfileService {

    private final ClubRepository clubRepository;
    private final ClubDetailRepository clubDetailRepository;
    private final RecruitmentStateCalculator recruitmentStateCalculator;
    private final RecruitmentStateNotificationBuilder recruitmentStateNotificationBuilder;
    private final PushNotificationPort pushNotificationPort;
    private final Javers javers;
    private final CalendarAggregationService calendarAggregationService;
    private final ClubAnalyticsRecordService clubAnalyticsRecordService;

    @Transactional
    public void updateClubInfo(ClubInfoRequest request, CustomUserDetails user) {
        Club club = findOwnedClub(user, request.id());
        validateClubNameUnique(club.getId(), request.name());
        club.update(request);
        Club saved = saveClub(club);
        javers.commit(user.getUsername(), saved);
    }

    @Transactional
    public ClubInfoPatchResponse patchClubInfo(ClubInfoPatchRequest request, CustomUserDetails user) {
        Club club = findOwnedClub(user, request.expectedClubId());
        return patchClubInfo(club, request, user);
    }

    @Transactional
    public ClubInfoPatchResponse patchClubInfoByClubId(String clubId, ClubInfoPatchRequest request,
                                                      CustomUserDetails user) {
        Club club = findClub(clubId);
        return patchClubInfo(club, request, user);
    }

    private ClubInfoPatchResponse patchClubInfo(Club club, ClubInfoPatchRequest request, CustomUserDetails user) {
        checkVersion(club, request.version());
        validateClubNameUnique(club.getId(), request.changes().name());
        club.patchInfo(request.changes());
        Club saved = saveClub(club);
        javers.commit(user.getUsername(), saved);
        return ClubInfoPatchResponse.of(saved);
    }

    @Transactional
    public void updateClubRecruitmentInfo(ClubRecruitmentInfoUpdateRequest request, CustomUserDetails user) {
        Club club = findOwnedClub(user, request.id());
        club.update(request);
        saveRecruitment(club, user, request.shouldSendNotification());
    }

    @Transactional
    public void updateClubRecruitmentInfoByClubId(String clubId, ClubRecruitmentInfoUpdateRequest request,
                                                  CustomUserDetails user) {
        Club club = findClub(clubId);
        club.update(request);
        saveRecruitment(club, user, request.shouldSendNotification());
    }

    @Transactional
    public ClubRecruitmentInfoPatchResponse patchClubRecruitmentInfo(ClubRecruitmentInfoPatchRequest request,
                                                                     CustomUserDetails user) {
        return patchRecruitment(findOwnedClub(user, request.expectedClubId()), request, user);
    }

    @Transactional
    public ClubRecruitmentInfoPatchResponse patchClubRecruitmentInfoByClubId(
            String clubId, ClubRecruitmentInfoPatchRequest request, CustomUserDetails user) {
        return patchRecruitment(findClub(clubId), request, user);
    }

    private Club findOwnedClub(CustomUserDetails user, String expectedClubId) {
        Club club = clubRepository.findClubByUserId(user.getId())
                .orElseThrow(() -> new RestApiException(ErrorCode.CLUB_NOT_FOUND));
        // 저장 대상은 인증으로만 결정한다. 구버전이 ID를 생략한 경우에만 대조를 건너뛴다.
        if (expectedClubId != null && !expectedClubId.equals(club.getId())) {
            throw new RestApiException(ErrorCode.CLUB_SAVE_TARGET_MISMATCH);
        }
        return club;
    }

    private Club findClub(String clubId) {
        return clubRepository.findClubById(ObjectIdConverter.convertString(clubId))
                .orElseThrow(() -> new RestApiException(ErrorCode.CLUB_NOT_FOUND));
    }

    private ClubRecruitmentInfoPatchResponse patchRecruitment(Club club, ClubRecruitmentInfoPatchRequest request,
                                                              CustomUserDetails user) {
        checkVersion(club, request.version());
        club.getClubRecruitmentInformation().patchRecruitment(request.changes());
        return ClubRecruitmentInfoPatchResponse.of(saveRecruitment(club, user, request.sendNotification()));
    }

    private void checkVersion(Club club, long version) {
        // 조회 이후 변경은 여기서, 검사 이후의 동시 쓰기는 저장소의 @Version으로 막는다.
        if (club.getVersion() == null || club.getVersion() != version) {
            throw new RestApiException(ErrorCode.CONCURRENCY_CONFLICT);
        }
    }

    private Club saveRecruitment(Club club, CustomUserDetails user, boolean sendNotification) {
        var info = club.getClubRecruitmentInformation();
        boolean changed = recruitmentStateCalculator.calculate(club, info.getRecruitmentStart(), info.getRecruitmentEnd());
        info.updateLastModifiedDate();
        Club saved = clubRepository.save(club);
        javers.commit(user.getUsername(), saved);
        if (changed && sendNotification) {
            notifyAfterCommit(club);
        }
        return saved;
    }

    private void notifyAfterCommit(Club club) {
        var payload = recruitmentStateNotificationBuilder.build(club,
                club.getClubRecruitmentInformation().getClubRecruitmentStatus());
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            pushNotificationPort.send(payload);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                pushNotificationPort.send(payload);
            }
        });
    }

    public ClubListResponse getAllClubsForAdmin() {
        List<Club> all = clubRepository.findAll();
        List<ClubListResponse.ClubListResponseItem> items = all.stream()
                .map(c -> new ClubListResponse.ClubListResponseItem(
                        c.getId() != null ? c.getId() : "",
                        c.getName() != null ? c.getName() : "",
                        c.getUserId() != null ? c.getUserId() : "",
                        c.getState(),
                        c.isInitialPublishPending()
                ))
                .toList();
        return new ClubListResponse(items);
    }

    public ClubDetailedResponse getClubDetail(String clubId) {
        ObjectId objectId = ObjectIdConverter.convertString(clubId);
        return loadClubDetail(() -> clubDetailRepository.findById(objectId),
                () -> clubRepository.findClubById(objectId));
    }

    public ClubDetailedResponse getClubDetailByClubName(String clubName) {
        return loadClubDetail(() -> clubDetailRepository.findByName(clubName),
                () -> clubRepository.findClubByName(clubName));
    }

    private ClubDetailedResponse loadClubDetail(Supplier<Optional<ClubWithCalendar>> aggregate,
                                                Supplier<Optional<Club>> fallback) {
        Club club;
        boolean hasCalendarConnection;
        try {
            ClubWithCalendar detail = aggregate.get()
                    .orElseThrow(() -> new RestApiException(ErrorCode.CLUB_NOT_FOUND));
            club = detail.club();
            hasCalendarConnection = detail.hasCalendarConnection();
        } catch (DataAccessException e) {
            clubAnalyticsRecordService.recordDetailAggregateFallback();
            Throwable cause = e.getMostSpecificCause();
            log.warn("동아리 상세 집계 실패로 개별 조회 전환. error={}, cause={}, mongoCode={}",
                    e.getClass().getSimpleName(), cause.getClass().getSimpleName(),
                    cause instanceof MongoException mongoException ? mongoException.getCode() : null);
            club = fallback.get().orElseThrow(() -> new RestApiException(ErrorCode.CLUB_NOT_FOUND));
            hasCalendarConnection = calendarAggregationService.hasAnyCalendarConnection(club.getId());
        }

        ClubDetailedResult clubDetailedResult = ClubDetailedResult.of(club, List.of(), hasCalendarConnection);
        clubAnalyticsRecordService.recordDetailView(club.getId(), club.getName());
        return new ClubDetailedResponse(clubDetailedResult);
    }

    public ClubCalendarEventsResponse getClubCalendarEvents(String clubId) {
        ObjectId objectId = ObjectIdConverter.convertString(clubId);
        Club club = clubRepository.findClubById(objectId)
                .orElseThrow(() -> new RestApiException(ErrorCode.CLUB_NOT_FOUND));

        List<ClubCalendarEventResult> calendarEvents = calendarAggregationService.getAggregatedEvents(club.getId());
        return new ClubCalendarEventsResponse(calendarEvents);
    }

    public ClubCalendarEventsResponse getClubCalendarEventsByClubName(String clubName) {
        Club club = clubRepository.findClubByName(clubName)
                .orElseThrow(() -> new RestApiException(ErrorCode.CLUB_NOT_FOUND));

        List<ClubCalendarEventResult> calendarEvents = calendarAggregationService.getAggregatedEvents(club.getId());
        return new ClubCalendarEventsResponse(calendarEvents);
    }

    @Transactional
    public void updateClubInfoByClubId(String clubId, ClubInfoRequest request, CustomUserDetails user) {
        ObjectId objectId = ObjectIdConverter.convertString(clubId);
        Club club = clubRepository.findClubById(objectId)
                .orElseThrow(() -> new RestApiException(ErrorCode.CLUB_NOT_FOUND));
        validateClubNameUnique(club.getId(), request.name());
        club.update(request);
        Club saved = saveClub(club);
        javers.commit(user.getUsername(), saved);
    }

    @Transactional
    public void updateClubStateByClubId(String clubId, ClubStateUpdateRequest request, CustomUserDetails user) {
        ObjectId objectId = ObjectIdConverter.convertString(clubId);
        Club club = clubRepository.findClubById(objectId)
                .orElseThrow(() -> new RestApiException(ErrorCode.CLUB_NOT_FOUND));
        club.updateState(request.state());
        Club saved = clubRepository.save(club);
        javers.commit(user.getUsername(), saved);
    }

    private void validateClubNameUnique(String clubId, String name) {
        if (name == null || name.isBlank()) {
            return;
        }

        if (clubRepository.existsByNameAndIdNot(name, clubId)) {
            throw new RestApiException(ErrorCode.CLUB_NAME_ALREADY_EXISTS);
        }
    }

    // 레이스 컨디션을 위한 시큐어 코딩
    private Club saveClub(Club club) {
        try {
            return clubRepository.save(club);
        } catch (DuplicateKeyException e) {
            throw new RestApiException(ErrorCode.CLUB_NAME_ALREADY_EXISTS);
        }
    }
}
