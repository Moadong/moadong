package moadong.fcm.service;

import moadong.fcm.entity.StudentFcmToken;
import moadong.fcm.repository.StudentFcmTokenRepository;
import moadong.global.exception.RestApiException;
import moadong.user.repository.StudentUserRepository;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.Test;
import org.mockito.InjectMocks;
import org.mockito.Mock;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@UnitTest
class StudentFcmTokenServiceTest {
    static final String ANON = "4046e011-460a-4252-a969-448ea02eafc2";
    @Mock StudentFcmTokenRepository tokens;
    @Mock StudentUserRepository users;
    @Mock StudentFcmSubscriptionService subscriptions;
    @Mock FcmTokenRegistrationGuard registrationGuard;
    @InjectMocks StudentFcmTokenService service;

    private StudentFcmToken device(String owner, String token, String... clubs) {
        StudentFcmToken record = StudentFcmToken.builder().id(owner).studentId(owner)
                .token(token).clubIds(new ArrayList<>(List.of(clubs))).build();
        when(tokens.findByToken(token)).thenReturn(Optional.of(record));
        return record;
    }

    @Test
    void 다른_계정으로_기기_구독을_가져가지_않는다() {
        device("previous-account", "phone", "private");
        assertThatThrownBy(() -> service.rotateFcmToken(ANON, "phone"))
                .isInstanceOf(RestApiException.class);
        verify(tokens, never()).save(any());
    }
}
