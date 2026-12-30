package moadong.fcm.service;

import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingException;
import com.google.firebase.messaging.TopicManagementResponse;
import moadong.fcm.util.FcmTopicResolver;
import moadong.global.exception.RestApiException;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InjectMocks;
import org.mockito.Mock;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@UnitTest
class StudentFcmSubscriptionServiceTest {

    private static final List<String> OLD_TOKEN = List.of("old-token");
    private static final List<String> NEW_TOKEN = List.of("new-token");

    @Mock
    private FirebaseMessaging firebaseMessaging;

    @Mock
    private FcmTopicResolver fcmTopicResolver;

    @InjectMocks
    private StudentFcmSubscriptionService studentFcmSubscriptionService;

    @BeforeEach
    void setUp() {
        lenient().when(fcmTopicResolver.resolveTopic(anyString())).thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void 옛_토큰_해지가_거부돼도_나머지를_해지하고_이전을_완료한다() throws Exception {
        TopicManagementResponse success = response(0);
        TopicManagementResponse rejected = response(1);
        when(firebaseMessaging.subscribeToTopic(anyList(), anyString())).thenReturn(success);
        when(firebaseMessaging.unsubscribeFromTopic(anyList(), anyString())).thenReturn(rejected);

        assertThatCode(this::transfer).doesNotThrowAnyException();

        verify(firebaseMessaging).subscribeToTopic(NEW_TOKEN, "club-a");
        verify(firebaseMessaging).subscribeToTopic(NEW_TOKEN, "club-b");
        verify(firebaseMessaging).unsubscribeFromTopic(OLD_TOKEN, "club-a");
        verify(firebaseMessaging).unsubscribeFromTopic(OLD_TOKEN, "club-b");
    }

    @Test
    void 옛_토큰_해지_요청이_예외로_실패해도_이전을_완료한다() throws Exception {
        TopicManagementResponse success = response(0);
        when(firebaseMessaging.subscribeToTopic(anyList(), anyString())).thenReturn(success);
        when(firebaseMessaging.unsubscribeFromTopic(anyList(), anyString()))
                .thenThrow(mock(FirebaseMessagingException.class));

        assertThatCode(this::transfer).doesNotThrowAnyException();
    }

    @Test
    void 새_토큰_구독이_실패하면_옛_토큰을_건드리지_않고_중단한다() throws Exception {
        TopicManagementResponse rejected = response(1);
        when(firebaseMessaging.subscribeToTopic(anyList(), anyString())).thenReturn(rejected);

        assertThatThrownBy(this::transfer).isInstanceOf(RestApiException.class);

        verify(firebaseMessaging, never()).unsubscribeFromTopic(anyList(), anyString());
    }

    private void transfer() {
        studentFcmSubscriptionService.transferSubscriptions("student", "old-token", "new-token", List.of("club-a", "club-b"));
    }

    private TopicManagementResponse response(int failureCount) {
        TopicManagementResponse response = mock(TopicManagementResponse.class);
        when(response.getFailureCount()).thenReturn(failureCount);
        return response;
    }
}
