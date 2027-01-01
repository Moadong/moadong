package moadong.fcm.repository;

import moadong.fcm.entity.StudentFcmToken;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

public interface StudentFcmTokenRepositoryCustom {

    /**
     * 학생이 선택한 구독 목록을 저장하고, 바뀐 동아리를 FCM 반영 대기로 표시한다.
     * @return 읽은 뒤 기기 또는 소유자가 바뀌었으면 false
     */
    boolean requestSubscriptionSync(StudentFcmToken device, List<String> clubIds,
                                    Collection<String> changedClubIds, Instant retryUntil);

    /**
     * 기기, 소유자와 구독 요청이 그대로일 때만 반영 대기를 비운다.
     *
     * @return 반영 대기를 비웠으면 true
     */
    boolean completeSubscriptionSync(StudentFcmToken device);

    /**
     * 읽은 뒤 새 요청이 있었다면, 어느 쪽이 FCM에 나중에 반영됐는지 알 수 없으므로 해당 동아리를 다시 반영 대기로 표시한다.
     */
    void requeueIfChanged(String id, String token, Collection<String> clubIds, Instant readRetryUntil, Instant newRetryUntil);

    /**
     * 반영 대기는 남기고 자동 재시도만 멈춘다. 다음 구독 변경 때 함께 다시 반영된다.
     *
     * @return 읽은 뒤 새 요청이 없어 재시도를 멈췄으면 true
     */
    boolean stopSubscriptionRetry(StudentFcmToken device);
}
