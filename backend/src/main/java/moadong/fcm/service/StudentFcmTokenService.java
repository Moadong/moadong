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
import moadong.user.entity.StudentUser;
import moadong.user.repository.StudentUserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import moadong.global.RegexConstants;
import moadong.user.entity.enums.UserStatus;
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

    @Transactional
    public StudentFcmTokenRotateResponse rotateFcmToken(String studentId, String newFcmToken) {
        if (studentId == null || studentId.isBlank()) {
            throw new RestApiException(ErrorCode.TOKEN_INVALID);
        }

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

    @Transactional
    public StudentFcmTokenRotateResponse registerAccountDevice(String accountId, String phone, String previousSubject) {
        requireAccount(accountId);
        StudentFcmToken current = studentFcmTokenRepository.findByStudentId(accountId).orElse(null);
        if (current != null && phone.equals(current.getToken())) {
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
        if (incoming != null) {
            clubs.addAll(incoming.getClubIds());
            studentUserRepository.findByStudentId(previousSubject)
                    .filter(old -> phone.equals(old.getCurrentFcmToken()))
                    .ifPresent(old -> {
                        old.updateCurrentFcmToken(null);
                        studentUserRepository.save(old);
                    });
        }

        List<String> merged = new ArrayList<>(clubs);
        StudentFcmToken target;
        if (current != null) {
            studentFcmSubscriptionService.transferSubscriptions(accountId, current.getToken(), phone, merged);
            if (incoming != null) studentFcmTokenRepository.delete(incoming);
            current.replaceToken(phone);
            target = current;
        } else {
            studentFcmSubscriptionService.restore(accountId, phone, merged);
            target = incoming == null ? StudentFcmToken.builder().token(phone).build() : incoming;
            target.updateStudentId(accountId);
            target.updateTimestamp();
        }
        if (incoming != null) {
            List<String> removed = incoming.getPendingClubIds().stream().filter(id -> !clubs.contains(id)).toList();
            studentFcmSubscriptionService.disconnect(accountId, phone, removed);
        }
        target.updateClubIds(merged);
        studentFcmTokenRepository.save(target);
        binding.clearDisconnectedClubs();
        binding.updateCurrentFcmToken(phone);
        studentUserRepository.save(binding);
        return new StudentFcmTokenRotateResponse(phone, current != null, target.getTimestamp(), incoming != null);
    }

    @Transactional
    public void disconnectDevice(String accountId, String phone) {
        requireAccount(accountId);
        studentFcmTokenRepository.findByStudentId(accountId)
                .filter(device -> device.getToken().equals(phone))
                .ifPresent(device -> {
                    StudentUser binding = upsertStudentUser(accountId);
                    binding.disconnectDevice(device.getClubIds());
                    studentUserRepository.save(binding);
                    Set<String> topics = new HashSet<>(device.getClubIds());
                    topics.addAll(device.getPendingClubIds());
                    studentFcmSubscriptionService.disconnect(accountId, phone, List.copyOf(topics));
                    studentFcmTokenRepository.delete(device);
                });
    }

    private void requireAccount(String accountId) {
        studentUserRepository.findById(accountId)
                .filter(user -> user.getProvider() != null && user.getStatus() == UserStatus.ACTIVE)
                .orElseThrow(() -> new RestApiException(ErrorCode.TOKEN_INVALID));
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

        studentFcmTokenRepository.requestSubscriptionSync(
                studentFcmToken.getId(),
                List.copyOf(newClubIdSet),
                changedClubIds,
                Instant.now().plus(FcmAsyncService.SUBSCRIPTION_RETRY_WINDOW)
        );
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
