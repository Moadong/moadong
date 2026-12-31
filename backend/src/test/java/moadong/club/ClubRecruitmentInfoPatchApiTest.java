package moadong.club;

import static moadong.fixture.ClubDescriptionFixture.*;
import static moadong.club.ClubDescriptionMvc.JSON;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

import java.util.Map;
import java.util.Optional;
import moadong.club.repository.ClubRepository;
import moadong.club.service.ClubProfileService;
import moadong.club.util.RecruitmentStateCalculator;
import moadong.fcm.port.PushNotificationPort;
import moadong.util.annotations.UnitTest;
import org.javers.core.Javers;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.test.util.ReflectionTestUtils;

@UnitTest
class ClubRecruitmentInfoPatchApiTest {
    private static final String PATH = "/api/club/description";

    @Mock ClubRepository repository;
    @Mock Javers javers;
    @Mock PushNotificationPort push;
    @Mock RecruitmentStateCalculator calculator;
    @InjectMocks ClubProfileService service;

    @ParameterizedTest
    @ValueSource(strings = {
            "{'changes':{'recruitmentTarget':'학생'}}",
            "{'version':null,'changes':{'recruitmentTarget':'학생'}}",
            "{'version':-1,'changes':{'recruitmentTarget':'학생'}}",
            "{'version':'0','changes':{'recruitmentTarget':'학생'}}",
            "{'version':1.5,'changes':{'recruitmentTarget':'학생'}}",
            "{'version':0,'changes':{'recruitmentTarget':'학생'},'id':'other'}",
            "{'version':0,'changes':{'recruitmentTarget':'학생'},'sendNotification':'true'}",
            "{'version':0}", "{'version':0,'changes':null}", "{'version':0,'changes':{}}",
            "{'version':0,'changes':{'state':'AVAILABLE'}}",
            "{'version':0,'changes':{'sendNotification':true}}",
            "{'version':0,'changes':{'externalApplicationUrl':123}}",
            "{'version':0,'changes':{'recruitmentTarget':[]}}",
            "{'version':0,'changes':{'recruitmentStart':null}}",
            "{'version':0,'changes':{'recruitmentEnd':'2030-04-01T00:00:00Z'}}",
            "{'version':0,'changes':{'recruitmentStart':'2030-03-01T00:00:00Z','recruitmentEnd':null}}",
            "{'version':0,'changes':{'recruitmentStart':'invalid','recruitmentEnd':'2030-04-01T00:00:00Z'}}",
            "{'version':0,'changes':{'recruitmentStart':'2030-04-01T00:00:00Z','recruitmentEnd':'2030-03-01T00:00:00Z'}}"
    })
    void 잘못된_버전과_변경분은_조회_전에_거절한다(String input) throws Exception {
        var body = JSON.readTree(input.replace('\'', '"'));
        var mvc = new ClubDescriptionMvc(service);
        for (String path : new String[]{PATH, "/api/admin/club/{clubId}/description"}) {
            assertThat(mvc.patch(path, "unused", body).getResponse().getStatus()).isEqualTo(400);
        }
        verifyNoInteractions(repository, javers, calculator, push);
    }

    @Test
    void 저장된_버전이_없으면_0으로_간주하지_않는다() throws Exception {
        var club = existing(intro("소개"));
        when(repository.findClubByUserId(USER_ID)).thenReturn(Optional.of(club));
        var body = Map.of("version", 0, "changes", Map.of("recruitmentTarget", "전 학년"));
        assertThat(new ClubDescriptionMvc(service).patch(PATH, club.getId(), body).getResponse().getStatus())
                .isEqualTo(409);
        verify(repository, never()).save(any());
        verifyNoInteractions(javers, calculator, push);
    }

    @Test
    void 버전_검사_이후_저장_충돌도_409이며_이력과_알림은_남기지_않는다() throws Exception {
        var club = existing(intro("소개"));
        ReflectionTestUtils.setField(club, "version", 3L);
        when(repository.findClubByUserId(USER_ID)).thenReturn(Optional.of(club));
        when(calculator.calculate(any(), any(), any())).thenReturn(true);
        when(repository.save(club)).thenThrow(new OptimisticLockingFailureException("conflict"));
        var body = Map.of("version", 3, "changes", Map.of("recruitmentTarget", "전 학년"), "sendNotification", true);
        var result = new ClubDescriptionMvc(service).patch(PATH, club.getId(), body);
        assertThat(result.getResponse().getStatus()).isEqualTo(409);
        verifyNoInteractions(javers, push);
    }
}
