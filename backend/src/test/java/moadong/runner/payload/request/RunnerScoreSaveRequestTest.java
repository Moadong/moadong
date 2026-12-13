package moadong.runner.payload.request;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.Validation;
import jakarta.validation.Validator;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@UnitTest
class RunnerScoreSaveRequestTest {

    private final Validator validator = Validation.buildDefaultValidatorFactory().getValidator();

    private boolean valid(int score, String runToken) {
        return validator.validate(new RunnerScoreSaveRequest("닉네임", score, "session-1", runToken)).isEmpty();
    }

    @Test
    @DisplayName("점수 상한은 5000이고 99999는 거부한다")
    void scoreUpperBound() {
        assertThat(valid(5000, null)).isTrue();
        assertThat(valid(5001, null)).isFalse();
        assertThat(valid(99999, null)).isFalse();
    }

    @Test
    @DisplayName("배포 1단계라 runToken은 없어도 되지만 100자를 넘으면 거부한다")
    void runTokenOptional() {
        assertThat(valid(100, null)).isTrue();
        assertThat(valid(100, "a".repeat(101))).isFalse();
    }
}
