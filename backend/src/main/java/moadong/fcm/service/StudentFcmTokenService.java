package moadong.fcm.service;

import lombok.RequiredArgsConstructor;
import moadong.club.repository.ClubRepository;
import moadong.fcm.entity.FcmToken;
import moadong.fcm.entity.StudentFcmToken;
import moadong.fcm.payload.response.ClubSubscribeListResponse;
import moadong.fcm.payload.response.StudentFcmTokenRotateResponse;
import moadong.fcm.repository.FcmTokenRepository;
import moadong.fcm.repository.StudentFcmTokenRepository;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.global.util.JwtProvider.StudentBearer;
import org.springframework.transaction.annotation.Propagation;
import moadong.user.entity.StudentUser;
import moadong.user.repository.StudentUserRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.retry.annotation.Retryable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import moadong.global.RegexConstants;
import moadong.user.service.StudentAccountActivity;
import java.util.Optional;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class StudentFcmTokenService {

    private final StudentFcmTokenRepository studentFcmTokenRepository;
    private final StudentUserRepository studentUserRepository;
    private final FcmTokenRepository fcmTokenRepository;
    private final StudentFcmSubscriptionService studentFcmSubscriptionService;
    private final FcmAsyncService fcmAsyncService;
    private final ClubRepository clubRepository;
    private final StudentAccountActivity studentAccountActivity;
    private final FcmTokenRegistrationGuard registrationGuard;
    private final ApplicationEventPublisher events;

    private record SubscriptionRequested(String deviceId) {}

    @TransactionalEventListener
    public void syncRegisteredDevice(SubscriptionRequested event) {
        fcmAsyncService.syncStudentSubscriptions(event.deviceId());
    }

    @Transactional
    public StudentFcmTokenRotateResponse rotateFcmToken(String studentId, String newFcmToken) {
        if (studentId == null || studentId.isBlank()) {
            throw new RestApiException(ErrorCode.TOKEN_INVALID);
        }

        registrationGuard.prepareLegacyRegistration(newFcmToken);
        // 기존 익명 앱이 로그인 계정에 연결된 기기를 가져가지 못하게 한다.
        studentFcmTokenRepository.findByToken(newFcmToken)
                .filter(device -> !studentId.equals(device.getStudentId()))
                .filter(device -> !device.getStudentId().matches(RegexConstants.UUID_V4))
                .ifPresent(device -> { throw new RestApiException(ErrorCode.FCMTOKEN_CONFLICT); });
        StudentUser studentUser = upsertStudentUser(studentId);

        StudentFcmToken byStudent = studentFcmTokenRepository.findByStudentId(studentId).orElse(null);
        boolean replaced = false;
        StudentFcmToken saved;

        if (byStudent == null) {
            saved = createOrClaimToken(studentId, newFcmToken);
        } else if (newFcmToken.equals(byStudent.getToken())) {
            byStudent.updateTimestamp();
            saved = studentFcmTokenRepository.save(byStudent);
        } else {
            replaced = true;
            saved = replaceStudentToken(studentId, byStudent, newFcmToken);
        }

        studentUser.updateCurrentFcmToken(saved.getToken());
        studentUserRepository.save(studentUser);

        return new StudentFcmTokenRotateResponse(saved.getToken(), replaced, saved.getTimestamp(), false);
    }

    @Retryable(interceptor = "mongoWriteConflictRetry")
    @Transactional
    public StudentFcmTokenRotateResponse registerAccountDevice(StudentBearer session, String phone, String previousSubject) {
        String accountId = session.subject();
        Long authenticatedAt = session.appleAuthenticatedAt();
        registrationGuard.checkAvailable(phone);
        studentAccountActivity.touchForRegistration(accountId, authenticatedAt);
        StudentFcmToken current = studentFcmTokenRepository.findByStudentId(accountId).orElse(null);
        if (current != null && phone.equals(current.getToken())) {
            if (authenticatedAt != null && (current.getAppleAuthenticatedAt() == null
                    || authenticatedAt > current.getAppleAuthenticatedAt())) {
                current.recordAuthentication(authenticatedAt);
                studentFcmTokenRepository.save(current);
            }
            return new StudentFcmTokenRotateResponse(phone, false, current.getTimestamp(), false);
        }

        StudentFcmToken incoming = studentFcmTokenRepository.findByToken(phone).orElse(null);
        if (incoming != null && (previousSubject == null || !previousSubject.matches(RegexConstants.UUID_V4)
                || !previousSubject.equals(incoming.getStudentId()))) {
            throw new RestApiException(ErrorCode.FCMTOKEN_CONFLICT);
        }

        // 답장 푸시는 studentId로 기기를 찾으므로 소셜 프로필과 별도로 기존 매핑을 유지한다.
        StudentUser binding = upsertStudentUser(accountId);
        Set<String> clubs = new LinkedHashSet<>(current == null ? binding.getDisconnectedClubIds() : current.getClubIds());
        var legacy = registrationGuard.takeLegacyClubs(phone);
        if (incoming == null) {
            // 학생 기기 이력이 있으면 최신 선택을 우선해 이미 해지한 구독을 되살리지 않는다.
            clubs.addAll(legacy);
        } else {
            clubs.addAll(incoming.getClubIds());
            studentUserRepository.findByStudentId(previousSubject)
                    .filter(old -> phone.equals(old.getCurrentFcmToken()))
                    .ifPresent(old -> {
                        old.updateCurrentFcmToken(null);
                        studentUserRepository.save(old);
                    });
        }

        // 구독 반영 대상과 기기 소유자를 함께 저장한다. 롤백된 등록은 FCM을 호출하지 않는다.
        Set<String> pending = new LinkedHashSet<>(clubs);
        pending.addAll(legacy);
        if (incoming != null) pending.addAll(incoming.getPendingClubIds());
        StudentFcmToken target;
        if (current != null) {
            registrationGuard.enqueueDisconnect(current);
            if (incoming != null) studentFcmTokenRepository.delete(incoming);
            current.replaceToken(phone);
            target = current;
        } else {
            target = incoming == null ? StudentFcmToken.builder().token(phone).build() : incoming;
            target.updateStudentId(accountId);
            target.updateTimestamp();
        }
        target.recordAuthentication(authenticatedAt);
        target.updateClubIds(new ArrayList<>(clubs));
        target.requestFullSync(pending, Instant.now().plus(FcmAsyncService.SUBSCRIPTION_RETRY_WINDOW));
        var saved = studentFcmTokenRepository.save(target);
        if (!pending.isEmpty()) events.publishEvent(new SubscriptionRequested(saved.getId()));
        binding.clearDisconnectedClubs();
        binding.updateCurrentFcmToken(phone);
        studentUserRepository.save(binding);
        return new StudentFcmTokenRotateResponse(phone, current != null, target.getTimestamp(), incoming != null);
    }

    @Retryable(interceptor = "mongoWriteConflictRetry")
    @Transactional
    public void disconnectDevice(String accountId, String phone) {
        studentAccountActivity.touch(accountId);
        studentFcmTokenRepository.findByStudentId(accountId)
                .filter(device -> device.getToken().equals(phone))
                .ifPresent(this::detach);
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void disconnectRevokedAppleDevice(String accountId, long revokedAt) {
        var device = studentFcmTokenRepository.findByStudentId(accountId).orElse(null);
        if (device == null) {
            // 기기 문서와 별도로 남은 답장용 매핑만 지운다. 구독과 다른 기기의 토큰은 유지한다.
            studentUserRepository.findByStudentId(accountId)
                    .filter(binding -> binding.getCurrentFcmToken() != null)
                    .ifPresent(binding -> {
                        binding.updateCurrentFcmToken(null);
                        studentUserRepository.save(binding);
                    });
        } else if (device.getAppleAuthenticatedAt() == null || device.getAppleAuthenticatedAt() <= revokedAt) {
            detach(device);
        }
    }

    private void detach(StudentFcmToken device) {
        StudentUser binding = upsertStudentUser(device.getStudentId());
        binding.disconnectDevice(device.getClubIds());
        studentUserRepository.save(binding);
        registrationGuard.enqueueDisconnect(device);
        studentFcmTokenRepository.delete(device);
    }

    @Transactional(readOnly = true)
    public ClubSubscribeListResponse getSubscribedClubs(String studentId) {
        if (studentId == null || studentId.isBlank()) {
            throw new RestApiException(ErrorCode.TOKEN_INVALID);
        }

        return studentFcmTokenRepository.findByStudentId(studentId)
                .map(device -> new ClubSubscribeListResponse(device.getClubIds()))
                .orElseGet(() -> new ClubSubscribeListResponse(studentUserRepository.findByStudentId(studentId)
                        .map(StudentUser::getDisconnectedClubIds).orElseGet(List::of)));
    }

    // 비동기 반영이 저장된 값을 읽어야 하므로 트랜잭션으로 묶지 않고 한 번의 업데이트로 저장한다.
    public void subscribeClubs(String studentId, ArrayList<String> newClubIds) {
        if (studentId == null || studentId.isBlank()) {
            throw new RestApiException(ErrorCode.TOKEN_INVALID);
        }

        StudentFcmToken studentFcmToken = studentFcmTokenRepository.findByStudentId(studentId)
                .orElseThrow(() -> new RestApiException(ErrorCode.FCMTOKEN_NOT_FOUND));

        Set<String> newClubIdSet = Set.copyOf(newClubIds);
        Set<String> oldClubIdSet = Set.copyOf(studentFcmToken.getClubIds());

        Set<String> clubsToSubscribe = new HashSet<>(newClubIdSet);
        clubsToSubscribe.removeAll(oldClubIdSet);

        Set<String> clubsToUnsubscribe = new HashSet<>(oldClubIdSet);
        clubsToUnsubscribe.removeAll(newClubIdSet);

        if (!clubsToSubscribe.isEmpty()) {
            Long countClub = clubRepository.countByIdIn(clubsToSubscribe.stream().toList());

            if (countClub != clubsToSubscribe.size()) {
                throw new RestApiException(ErrorCode.CLUB_NOT_FOUND);
            }
        }

        Set<String> changedClubIds = new HashSet<>(clubsToSubscribe);
        changedClubIds.addAll(clubsToUnsubscribe);
        if (changedClubIds.isEmpty() && studentFcmToken.getPendingClubIds().isEmpty()) {
            return;
        }

        boolean saved = studentFcmTokenRepository.requestSubscriptionSync(
                studentFcmToken,
                List.copyOf(newClubIdSet),
                changedClubIds,
                Instant.now().plus(FcmAsyncService.SUBSCRIPTION_RETRY_WINDOW)
        );
        if (!saved) throw new RestApiException(ErrorCode.FCMTOKEN_CONFLICT);
        fcmAsyncService.syncStudentSubscriptions(studentFcmToken.getId());
    }

    private StudentUser upsertStudentUser(String studentId) {
        Optional<StudentUser> existing = studentUserRepository.findByStudentId(studentId);
        if (existing.isPresent()) {
            StudentUser studentUser = existing.get();
            studentUser.updateLastSeen();
            return studentUserRepository.save(studentUser);
        }

        return studentUserRepository.save(StudentUser.builder()
                .studentId(studentId)
                .build());
    }

    private StudentFcmToken createOrClaimToken(String studentId, String newFcmToken) {
        Optional<StudentFcmToken> byToken = studentFcmTokenRepository.findByToken(newFcmToken);
        if (byToken.isPresent()) {
            StudentFcmToken studentFcmToken = byToken.get();
            studentFcmToken.updateStudentId(studentId);
            studentFcmToken.updateTimestamp();
            return studentFcmTokenRepository.save(studentFcmToken);
        }

        Optional<FcmToken> legacyToken = fcmTokenRepository.findFcmTokenByToken(newFcmToken);
        if (legacyToken.isPresent()) {
            FcmToken legacy = legacyToken.get();
            return studentFcmTokenRepository.save(StudentFcmToken.builder()
                    .studentId(studentId)
                    .token(newFcmToken)
                    .clubIds(new ArrayList<>(legacy.getClubIds()))
                    .timestamp(legacy.getTimestamp())
                    .build());
        }

        return studentFcmTokenRepository.save(StudentFcmToken.builder()
                .studentId(studentId)
                .token(newFcmToken)
                .build());
    }

    private StudentFcmToken replaceStudentToken(String studentId, StudentFcmToken byStudent, String newFcmToken) {
        Optional<StudentFcmToken> byToken = studentFcmTokenRepository.findByToken(newFcmToken);
        if (byToken.isPresent() && !byToken.get().getId().equals(byStudent.getId())) {
            studentFcmTokenRepository.delete(byToken.get());
        }

        String oldFcmToken = byStudent.getToken();
        List<String> finalClubIds = resolveFinalClubIds(byStudent, newFcmToken);
        if (!finalClubIds.isEmpty()) {
            studentFcmSubscriptionService.transferSubscriptions(studentId, oldFcmToken, newFcmToken, finalClubIds);
        }

        byStudent.replaceToken(newFcmToken);
        byStudent.updateClubIds(finalClubIds);
        return studentFcmTokenRepository.save(byStudent);
    }

    private List<String> resolveFinalClubIds(StudentFcmToken byStudent, String newFcmToken) {
        if (!byStudent.getClubIds().isEmpty()) {
            return new ArrayList<>(byStudent.getClubIds());
        }

        return fcmTokenRepository.findFcmTokenByToken(newFcmToken)
                .map(legacy -> new ArrayList<>(legacy.getClubIds()))
                .orElseGet(ArrayList::new);
    }
}
