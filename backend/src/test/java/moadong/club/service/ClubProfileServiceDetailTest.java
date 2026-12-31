package moadong.club.service;

import com.mongodb.MongoException;
import moadong.analytics.service.ClubAnalyticsRecordService;
import moadong.calendar.service.CalendarAggregationService;
import moadong.club.entity.Club;
import moadong.club.repository.ClubDetailRepository;
import moadong.club.repository.ClubDetailRepository.ClubWithCalendar;
import moadong.club.repository.ClubRepository;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.util.annotations.UnitTest;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.dao.InvalidDataAccessResourceUsageException;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@UnitTest
class ClubProfileServiceDetailTest {

    @InjectMocks
    private ClubProfileService service;
    @Mock
    private ClubDetailRepository clubDetailRepository;
    @Mock
    private ClubRepository clubRepository;
    @Mock
    private CalendarAggregationService calendarAggregationService;
    @Mock
    private ClubAnalyticsRecordService analytics;

    private final ObjectId id = new ObjectId();
    private final Club club = new Club(id.toHexString(), "owner");

    @Test
    void 상세_조회는_집계_결과를_사용하고_조회수를_한_번만_기록한다() {
        when(clubDetailRepository.findById(id))
                .thenReturn(Optional.of(new ClubWithCalendar(club, null, null, true)));

        var response = service.getClubDetail(id.toHexString());

        assertThat(response.club().hasCalendarConnection()).isTrue();
        verifyNoInteractions(clubRepository, calendarAggregationService);
        verify(analytics, never()).recordDetailAggregateFallback();
        verify(analytics).recordDetailView(club.getId(), club.getName());
    }

    @Test
    @ExtendWith(OutputCaptureExtension.class)
    void 이름_조회_집계가_실패하면_기존_개별_조회로_연동_여부를_확인한다(CapturedOutput output) {
        when(clubDetailRepository.findByName("밴드부"))
                .thenThrow(new InvalidDataAccessResourceUsageException("sensitive query",
                        new MongoException(40324, "sensitive server details")));
        when(clubRepository.findClubByName("밴드부")).thenReturn(Optional.of(club));
        when(calendarAggregationService.hasAnyCalendarConnection(club.getId())).thenReturn(true);

        var response = service.getClubDetailByClubName("밴드부");

        assertThat(response.club().hasCalendarConnection()).isTrue();
        assertThat(output.getAll()).contains("cause=MongoException", "mongoCode=40324")
                .doesNotContain("sensitive query", "sensitive server details");
        verify(analytics).recordDetailAggregateFallback();
        verify(analytics).recordDetailView(club.getId(), club.getName());
    }

    @Test
    void 동아리가_없으면_재조회나_통계_기록_없이_예외를_던진다() {
        when(clubDetailRepository.findByName("없음")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getClubDetailByClubName("없음"))
                .isInstanceOf(RestApiException.class)
                .extracting(e -> ((RestApiException) e).getErrorCode())
                .isEqualTo(ErrorCode.CLUB_NOT_FOUND);
        verifyNoInteractions(clubRepository, calendarAggregationService, analytics);
    }
}
