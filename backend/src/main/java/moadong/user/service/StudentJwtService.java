package moadong.user.service;

import lombok.RequiredArgsConstructor;
import moadong.global.RegexConstants;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.global.util.JwtProvider;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class StudentJwtService {

    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtProvider jwtProvider;

    // 이전 익명 토큰은 구독 이전의 증명일 뿐이다. 현재 요청의 인증은 별도로 필수 검증한다.
    public String previousAnonymousId(String previousToken) {
        if (previousToken == null || previousToken.isBlank()) return null;
        try {
            String subject = jwtProvider.extractStudentBearerSubject(previousToken);
            return subject.matches(RegexConstants.UUID_V4) ? subject : null;
        } catch (RestApiException e) {
            if (e.getErrorCode() != ErrorCode.TOKEN_INVALID) throw e;
            return null;
        }
    }

    public String extractStudentId(String authorizationHeader) {
        return extractStudentBearer(authorizationHeader).subject();
    }

    public JwtProvider.StudentBearer extractStudentBearer(String authorizationHeader) {
        if (authorizationHeader == null || !authorizationHeader.startsWith(BEARER_PREFIX)) {
            throw new RestApiException(ErrorCode.TOKEN_INVALID);
        }

        String token = authorizationHeader.substring(BEARER_PREFIX.length());
        return jwtProvider.extractStudentBearer(token);
    }
}
