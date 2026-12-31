package moadong.media.dto;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import moadong.util.annotations.UnitTest;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@UnitTest
class UploadProfileImageUrlRequestTest {

    private static Validator validator;

    @BeforeAll
    static void setUp() {
        validator = Validation.buildDefaultValidatorFactory().getValidator();
    }

    @ParameterizedTest
    @ValueSource(strings = {"image/jpeg", "image/jpg", "image/png", "image/gif", "image/bmp", "image/webp"})
    void 허용된_이미지_MIME은_검증을_통과한다(String contentType) {
        Set<ConstraintViolation<UploadProfileImageUrlRequest>> violations =
                validator.validate(new UploadProfileImageUrlRequest("profile.png", contentType));

        assertTrue(violations.isEmpty());
    }

    // contentType은 presigned 서명에 그대로 실려 저장 객체의 Content-Type이 된다.
    // 확장자가 .png여도 text/html로 서명되면 CDN이 HTML로 응답한다.
    @ParameterizedTest
    @ValueSource(strings = {"text/html", "image/svg+xml", "application/javascript", "image/png; charset=utf-8", "IMAGE/PNG",
            " image/png", "image/png\n", "image/jpeg2"})
    void 허용목록_밖의_MIME은_검증에_실패한다(String contentType) {
        Set<ConstraintViolation<UploadProfileImageUrlRequest>> violations =
                validator.validate(new UploadProfileImageUrlRequest("profile.png", contentType));

        assertEquals(1, violations.size());
        assertEquals("contentType", violations.iterator().next().getPropertyPath().toString());
    }
}
