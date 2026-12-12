package moadong.club.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import moadong.club.entity.Club;
import moadong.club.entity.ClubRecruitmentInformation;
import moadong.club.enums.ClubRecruitmentStatus;
import moadong.club.repository.ClubRepository;
import moadong.club.util.RecruitmentStateCalculator;
import moadong.club.util.RecruitmentStateNotificationBuilder;
import moadong.fcm.port.PushNotificationPort;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.ZonedDateTime;
import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "scheduling.enabled", havingValue = "true", matchIfMissing = true)
public class RecruitmentStateChecker {

    private final ClubRepository clubRepository;
    private final RecruitmentStateCalculator recruitmentStateCalculator;
    private final RecruitmentStateNotificationBuilder recruitmentStateNotificationBuilder;
    private final PushNotificationPort pushNotificationPort;

    // Pod 기동 시각 편차로 인한 중복 실행을 막기 위해 cron을 사용하고, 변경 없는 짧은 실행 뒤 재진입을 막기 위해 최소 10초 락 유지
    @Scheduled(cron = "0 */10 * * * *", zone = "Asia/Seoul")
    @SchedulerLock(name = "RecruitmentStateChecker", lockAtMostFor = "1m", lockAtLeastFor = "10s")
    public void performTask() {
        List<Club> clubs = clubRepository.findAll();
        for (Club club : clubs) {
            ClubRecruitmentInformation recruitInfo = club.getClubRecruitmentInformation();
            ZonedDateTime recruitmentStartDate = recruitInfo.getRecruitmentStart();
            ZonedDateTime recruitmentEndDate = recruitInfo.getRecruitmentEnd();
            if (recruitInfo.getClubRecruitmentStatus() == ClubRecruitmentStatus.ALWAYS) {
                continue;
            }
            boolean changed = recruitmentStateCalculator.calculate(club, recruitmentStartDate, recruitmentEndDate);
            if (!changed) {
                continue;
            }

            clubRepository.save(club);
            pushNotificationPort.send(
                    recruitmentStateNotificationBuilder.build(
                            club,
                            club.getClubRecruitmentInformation().getClubRecruitmentStatus()
                    )
            );
        }
    }
}
