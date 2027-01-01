package moadong.global.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public enum ErrorCode {
    CONCURRENCY_CONFLICT(HttpStatus.CONFLICT, "100-1","다른 사용자가 먼저 수정했습니다. 페이지를 새로고침 후 다시 이용해주세요"),

    // 600xx: Club 관련 오류
    CLUB_NOT_FOUND(HttpStatus.NOT_FOUND, "600-1", "동아리가 존재하지 않습니다."),
    CLUB_INFORMATION_NOT_FOUND(HttpStatus.NOT_FOUND, "600-2", "동아리 상세 정보가 존재하지 않습니다."),
    CLUB_FEED_IMAGES_NOT_FOUND(HttpStatus.NOT_FOUND, "600-3", "동아리 피드가 존재하지 않습니다."),
    CLUB_ID_INVALID(HttpStatus.BAD_REQUEST, "600-4", "올바르지 않은 클럽 요청입니다."),
    CLUB_SEARCH_FAILED(HttpStatus.BAD_REQUEST, "600-5", "검색 중 오류가 발생했습니다."),
    CLUB_DIVISION_INVALID(HttpStatus.BAD_REQUEST, "600-6", "올바르지 않은 분과입니다."),
    CLUB_CATEGORY_INVALID(HttpStatus.BAD_REQUEST, "600-7", "올바르지 않은 분류입니다."),
    TOO_MANY_TAGS(HttpStatus.BAD_REQUEST, "600-8", "태그는 최대 3개까지 입력할 수 있습니다."),
    TOO_LONG_TAG(HttpStatus.BAD_REQUEST, "600-9", "태그는 최대 5글자까지 입력할 수 있습니다."),
    TOO_LONG_INTRODUCTION(HttpStatus.BAD_REQUEST, "600-10", "소개는 최대 24글자까지 입력할 수 있습니다."),
    CLUB_NAME_ALREADY_EXISTS(HttpStatus.CONFLICT, "600-11", "이미 사용 중인 동아리 이름입니다."),
    CLICK_COOLDOWN(HttpStatus.TOO_MANY_REQUESTS, "600-12", "클릭 요청이 너무 빠릅니다. 잠시 후 다시 시도해주세요."),
    CLICK_COUNT_INVALID(HttpStatus.BAD_REQUEST, "600-13", "클릭 수는 1 이상 5 이하이어야 합니다."),
    CLICK_RATE_LIMITED(HttpStatus.TOO_MANY_REQUESTS, "600-14", "비정상적인 요청이 감지되었습니다. 30초 후 다시 시도해주세요."),
    CLICK_TIMESTAMP_INVALID(HttpStatus.BAD_REQUEST, "600-15", "클릭 시각이 유효하지 않습니다."),
    CLICK_GAME_ENDED(HttpStatus.GONE, "600-16", "클릭 이벤트가 종료되었습니다."),
    AI_DRAFT_LIMIT_EXCEEDED(HttpStatus.TOO_MANY_REQUESTS, "600-17", "이번 달 AI 초안 생성 횟수(3회)를 모두 사용했습니다."),
    AI_DRAFT_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "600-18", "지금은 AI 초안을 생성할 수 없습니다. 잠시 후 다시 시도해주세요."),
    TOO_LONG_INTRO_DESCRIPTION(HttpStatus.BAD_REQUEST, "600-19", "동아리 소개의 글자 수가 허용 범위를 초과했습니다."),
    TOO_LONG_ACTIVITY_DESCRIPTION(HttpStatus.BAD_REQUEST, "600-20", "활동의 글자 수가 허용 범위를 초과했습니다."),
    TOO_LONG_IDEAL_CANDIDATE_CONTENT(HttpStatus.BAD_REQUEST, "600-21", "인재상의 글자 수가 허용 범위를 초과했습니다."),
    TOO_LONG_BENEFITS(HttpStatus.BAD_REQUEST, "600-22", "혜택의 글자 수가 허용 범위를 초과했습니다."),
    CLUB_SAVE_TARGET_MISMATCH(HttpStatus.CONFLICT, "600-23", "편집 중인 동아리와 로그인한 계정의 동아리가 다릅니다. 계정을 확인해 주세요."),

    // 601xx: 파일/미디어 관련 오류
    IMAGE_UPLOAD_FAILED(HttpStatus.INTERNAL_SERVER_ERROR, "601-1", "이미지 업로드에 실패하였습니다."),
    FILE_NOT_FOUND(HttpStatus.NOT_FOUND, "601-2", "이미지 파일을 찾을 수 없습니다."),
    TOO_MANY_FILES(HttpStatus.PAYLOAD_TOO_LARGE, "601-3", "이미지 파일이 최대치보다 많습니다."),
    IMAGE_DELETE_FAILED(HttpStatus.INTERNAL_SERVER_ERROR, "601-4", "이미지 삭제에 실패하였습니다"),
    KOREAN_FILE_NAME(HttpStatus.INTERNAL_SERVER_ERROR, "601-5", "파일명의 한국어를 인코딩할 수 없습니다."),
    FILE_TRANSFER_ERROR(HttpStatus.BAD_REQUEST, "601-6", "파일을 올바른 형식으로 변경할 수 없습니다."),
    UNSUPPORTED_FILE_TYPE(HttpStatus.BAD_REQUEST, "601-7", "파일의 확장자가 올바르지 않습니다."),
    INVALID_FILE_URL(HttpStatus.BAD_REQUEST, "601-8", "올바르지 않은 파일 URL입니다."),
    FILE_DELETE_FAILED(HttpStatus.INTERNAL_SERVER_ERROR, "601-9", "파일 삭제에 실패하였습니다."),
    FILE_TOO_LARGE(HttpStatus.PAYLOAD_TOO_LARGE, "601-10", "파일 용량이 제한을 초과했습니다."),

    // 700xx: 사용자/권한 관련 오류
    USER_ALREADY_EXIST(HttpStatus.BAD_REQUEST, "700-1", "이미 존재하는 계정입니다."),
    USER_NOT_EXIST(HttpStatus.BAD_REQUEST, "700-2", "존재하지 않는 계정입니다."),
    USER_INVALID_FORMAT(HttpStatus.BAD_REQUEST, "700-3", "올바르지 않은 유저 형식입니다."),
    USER_INVALID_LOGIN(HttpStatus.BAD_REQUEST, "700-4", "올바르지 않은 로그인"),
    USER_UNAUTHORIZED(HttpStatus.FORBIDDEN, "700-5", "권한이 없습니다."),

    // 701xx: 토큰 관련 오류
    TOKEN_INVALID(HttpStatus.UNAUTHORIZED, "701-1", "유효하지 않은 토큰입니다."),
    TOKEN_EXPIRED(HttpStatus.UNAUTHORIZED, "701-2", "토큰이 만료되었습니다."),
    REFRESH_STATE_CHANGED(HttpStatus.CONFLICT, "701-3", "로그인 상태가 변경되었습니다. 계정을 다시 확인해주세요."),
    REFRESH_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "701-4", "로그인 상태를 확인할 수 없습니다. 잠시 후 다시 시도해주세요."),

    // 702xx: 비밀번호 정책
    PASSWORD_SAME_AS_USERID(HttpStatus.BAD_REQUEST, "702-1", "아이디와 동일한 비밀번호는 설정할 수 없습니다."),
    PASSWORD_SAME_AS_OLD(HttpStatus.BAD_REQUEST,"702-2","이전 비밀번호와 동일한 비밀번호는 설정할 수 없습니다."),

    // 800xx: 지원서/문항 관련
    APPLICATION_NOT_FOUND(HttpStatus.NOT_FOUND, "800-1", "지원서 양식이 존재하지 않습니다."),
    SHORT_EXCEED_LENGTH(HttpStatus.BAD_REQUEST, "800-2", "단답형 최대 글자를 초과하였습니다."),
    LONG_EXCEED_LENGTH(HttpStatus.BAD_REQUEST, "800-3", "장문형 최대 글자를 초과하였습니다."),
    QUESTION_NOT_FOUND(HttpStatus.NOT_FOUND, "800-4", "존재하지 않은 질문입니다."),
    REQUIRED_QUESTION_MISSING(HttpStatus.BAD_REQUEST, "800-5", "필수 응답 질문이 누락되었습니다."),
    ACTIVE_APPLICATION_NOT_FOUND(HttpStatus.NOT_FOUND, "800-6", "활성화된 지원서 양식이 존재하지 않습니다."),
    NOT_ALLOWED_EXTERNAL_URL(HttpStatus.BAD_REQUEST, "800-8", "형식에 맞지않은 외부지원서 URL 입니다."),
    DUPLICATE_QUESTIONS_ITEMS(HttpStatus.BAD_REQUEST, "800-9", "중복된 질문 선택지가 존재합니다."),
    APPLICATION_REQUIRED_FIELDS_MISSING(HttpStatus.BAD_REQUEST, "800-10", "지원서 양식에 필요한 필드가 누락되었습니다."),
    EXTERNAL_APPLICATION_URL_MISSING(HttpStatus.BAD_REQUEST, "800-11", "외부 링크가 누락되었습니다."),

    // 900xx: 기타 시스템 오류
    AES_CIPHER_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "900-1", "암호화 중 오류가 발생했습니다."),
    APPLICANT_NOT_FOUND(HttpStatus.NOT_FOUND, "900-2", "지원서가 존재하지 않습니다."),
    
    // 901xx: FCM 관련 오류
    FCMTOKEN_CLEANUP_PENDING(HttpStatus.CONFLICT, "901-8", "이전 계정의 알림을 정리하고 있습니다. 잠시 후 다시 시도해 주세요."),
    FCMTOKEN_CONFLICT(HttpStatus.CONFLICT, "901-9", "다른 사용자에게 연결된 기기입니다."),
    FCMTOKEN_NOT_FOUND(HttpStatus.NOT_FOUND, "901-1", "존재하지 않는 토큰입니다."),
    FCMTOKEN_SUBSCRIBE_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "901-2", "동아리 구독중에 오류가 발생 하였습니다."),
    FCMMESSAGE_SEND_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "901-3", "FCM 메시지 전송 중 오류가 발생했습니다."),
    FCM_SCHEDULE_NOT_FOUND(HttpStatus.NOT_FOUND, "901-4", "FCM 예약 알림이 존재하지 않습니다."),
    FCM_SCHEDULE_INVALID_TIME(HttpStatus.BAD_REQUEST, "901-5", "예약 시각은 현재 시각보다 이후여야 합니다."),
    FCM_SCHEDULE_NOT_CANCELABLE(HttpStatus.CONFLICT, "901-6", "이미 발송 중이거나 처리 완료된 예약 알림은 취소할 수 없습니다."),
    FCM_SCHEDULE_INVALID_REQUEST(HttpStatus.BAD_REQUEST, "901-7", "FCM 예약 알림 요청이 올바르지 않습니다."),

    // 902xx: 홍보게시판 오류
    PROMOTION_ARTICLE_NOT_FOUND(HttpStatus.NOT_FOUND, "902-1", "홍보 게시글이 존재하지 않습니다."),
    PROMOTION_CLUB_NOT_APPROVED(HttpStatus.FORBIDDEN, "902-2", "심사가 완료된 동아리만 홍보 게시글을 작성하거나 수정할 수 있습니다."),

    // 903xx: 통계/분석 오류
    STATISTICS_DATE_RANGE_INVALID(HttpStatus.BAD_REQUEST, "903-2", "통계 조회 기간이 올바르지 않습니다."),
    STATISTICS_EVENT_INVALID(HttpStatus.BAD_REQUEST, "903-4", "통계 이벤트 요청이 올바르지 않습니다."),
    STATISTICS_EVENT_RATE_LIMITED(HttpStatus.TOO_MANY_REQUESTS, "903-5", "통계 이벤트 요청이 너무 많습니다."),

    // 904xx: 우체통(피드백) 오류
    FEEDBACK_NOT_FOUND(HttpStatus.NOT_FOUND, "904-1", "피드백이 존재하지 않습니다."),
    LETTER_NOT_FOUND(HttpStatus.NOT_FOUND, "904-2", "편지가 존재하지 않습니다."),
    LETTER_CATEGORY_NOT_BROADCASTABLE(HttpStatus.BAD_REQUEST, "904-4", "전체 발행은 UPDATE 또는 STORY 편지만 가능합니다."),
    LETTER_DRAFT_NOT_FOUND(HttpStatus.NOT_FOUND, "904-5", "편지 초안이 존재하지 않습니다."),
    FEEDBACK_STATUS_NOT_CHANGEABLE(HttpStatus.BAD_REQUEST, "904-6", "답장 완료 상태는 답장 발행으로만 설정되며 되돌릴 수 없습니다."),
    FEEDBACK_IMAGE_UPLOAD_RATE_LIMITED(HttpStatus.TOO_MANY_REQUESTS, "904-7", "사진 업로드 요청이 너무 많습니다. 잠시 후 다시 시도해주세요."),
    FEEDBACK_PROMPT_NOT_FOUND(HttpStatus.NOT_FOUND, "904-8", "피드백 프롬프트가 존재하지 않습니다."),
    FEEDBACK_PROMPT_INVALID_REQUEST(HttpStatus.BAD_REQUEST, "904-9", "피드백 프롬프트 요청이 올바르지 않습니다."),
    FEEDBACK_PROMPT_POLICY_INVALID(HttpStatus.BAD_REQUEST, "904-10", "피드백 재노출 정책이 올바르지 않습니다."),
    FEEDBACK_PROMPT_REASON_LIMIT_EXCEEDED(HttpStatus.BAD_REQUEST, "904-11", "피드백 선택지는 최대 8개까지 등록할 수 있습니다."),
    FEEDBACK_PROMPT_COMMENT_TOO_LONG(HttpStatus.BAD_REQUEST, "904-12", "피드백 의견은 최대 500자까지 입력할 수 있습니다."),
    FEEDBACK_PROMPT_ACTIVE_DUPLICATED(HttpStatus.CONFLICT, "904-13", "같은 트리거에 활성화된 피드백 프롬프트가 이미 존재합니다."),
    LETTER_REQUEST_ID_MISMATCH(HttpStatus.CONFLICT, "904-14", "다른 발행 요청에서 이미 사용한 requestId입니다."),
    FEEDBACK_REPLY_OUTDATED(HttpStatus.CONFLICT, "904-15", "그 사이 다른 답장이 발행되었습니다. 목록을 새로고침한 뒤 다시 확인해주세요."),

    // 950xx: Notion 연동 오류
    NOTION_CONFIG_MISSING(HttpStatus.INTERNAL_SERVER_ERROR, "950-1", "Notion 서버 환경변수가 설정되지 않았습니다."),
    NOTION_TOKEN_EXCHANGE_FAILED(HttpStatus.BAD_REQUEST, "950-2", "Notion 토큰 교환에 실패했습니다."),
    NOTION_TOKEN_EMPTY(HttpStatus.INTERNAL_SERVER_ERROR, "950-3", "Notion 토큰 응답이 비어있습니다."),
    NOTION_TOKEN_SAVE_FAILED(HttpStatus.INTERNAL_SERVER_ERROR, "950-4", "Notion 토큰 저장에 실패했습니다."),
    NOTION_TOKEN_DECRYPT_FAILED(HttpStatus.INTERNAL_SERVER_ERROR, "950-5", "Notion 토큰 복호화에 실패했습니다."),
    NOTION_NOT_CONNECTED(HttpStatus.BAD_REQUEST, "950-6", "Notion 연결 정보가 없습니다. 먼저 OAuth 연동을 진행해주세요."),
    NOTION_DATABASE_NOT_SET(HttpStatus.BAD_REQUEST, "950-7", "저장된 Notion databaseId가 없습니다. 먼저 데이터베이스를 선택해주세요."),
    NOTION_DATABASE_ID_REQUIRED(HttpStatus.BAD_REQUEST, "950-8", "databaseId가 필요합니다."),
    NOTION_CLUB_NOT_FOUND(HttpStatus.BAD_REQUEST, "950-9", "연동할 동아리 정보를 찾을 수 없습니다."),
    NOTION_SEARCH_FAILED(HttpStatus.BAD_GATEWAY, "950-10", "Notion DB 목록 조회에 실패했습니다."),
    NOTION_DATABASE_QUERY_FAILED(HttpStatus.BAD_GATEWAY, "950-11", "Notion DB 조회에 실패했습니다."),

    // 960xx: Google Calendar 연동 오류
    GOOGLE_CONFIG_MISSING(HttpStatus.INTERNAL_SERVER_ERROR, "960-1", "Google Calendar 설정이 누락되었습니다."),
    GOOGLE_TOKEN_EXCHANGE_FAILED(HttpStatus.BAD_REQUEST, "960-2", "Google 토큰 교환에 실패했습니다."),
    GOOGLE_TOKEN_REFRESH_FAILED(HttpStatus.BAD_REQUEST, "960-3", "Google 토큰 갱신에 실패했습니다."),
    GOOGLE_NOT_CONNECTED(HttpStatus.NOT_FOUND, "960-4", "Google Calendar가 연결되지 않았습니다."),
    GOOGLE_CALENDAR_NOT_SELECTED(HttpStatus.BAD_REQUEST, "960-5", "캘린더가 선택되지 않았습니다."),
    GOOGLE_API_FAILED(HttpStatus.BAD_GATEWAY, "960-6", "Google API 호출에 실패했습니다."),
    GOOGLE_CLUB_NOT_FOUND(HttpStatus.BAD_REQUEST, "960-7", "연동할 동아리 정보를 찾을 수 없습니다."),
    GOOGLE_INVALID_TIME_FORMAT(HttpStatus.BAD_REQUEST, "960-8", "시간 형식이 올바르지 않습니다. RFC3339 형식을 사용해주세요."),
    GOOGLE_INVALID_TIME_RANGE(HttpStatus.BAD_REQUEST, "960-9", "시작 시간은 종료 시간보다 이전이어야 합니다."),

    CUSTOM_EVENT_CLUB_NOT_FOUND(HttpStatus.BAD_REQUEST, "970-1", "동아리 정보를 찾을 수 없습니다."),
    CUSTOM_EVENT_NOT_FOUND(HttpStatus.NOT_FOUND, "970-2", "커스텀 캘린더 이벤트를 찾을 수 없습니다."),
    CUSTOM_EVENT_INVALID_DATE_FORMAT(HttpStatus.BAD_REQUEST, "970-3", "날짜 형식이 올바르지 않습니다. YYYY-MM-DD 형식을 사용해주세요."),
    CUSTOM_EVENT_INVALID_DATE_RANGE(HttpStatus.BAD_REQUEST, "970-4", "시작일은 종료일보다 이전이거나 같아야 합니다."),
    CUSTOM_EVENT_INVALID_FIELD_VALUE(HttpStatus.BAD_REQUEST, "970-5", "이벤트 유형, 색상 또는 반복 주기 값이 올바르지 않습니다."),
    CUSTOM_EVENT_INVALID_DELETE_SCOPE(HttpStatus.BAD_REQUEST, "970-6", "삭제 범위 값이 올바르지 않습니다."),

    HIDDEN_EVENT_CLUB_NOT_FOUND(HttpStatus.BAD_REQUEST, "971-1", "동아리 정보를 찾을 수 없습니다."),
    HIDDEN_EVENT_INVALID_SOURCE(HttpStatus.BAD_REQUEST, "971-2", "숨김 처리할 수 없는 이벤트 소스입니다."),

    // 980xx: 소셜 로그인 오류
    APPLE_NOTIFICATION_INVALID(HttpStatus.UNAUTHORIZED, "980-5", "유효하지 않은 Apple 계정 알림입니다."),
    APPLE_KEYS_UNAVAILABLE(HttpStatus.SERVICE_UNAVAILABLE, "980-6", "Apple 공개키를 조회하지 못했습니다."),
    SOCIAL_OAUTH_TOKEN_FAILED(HttpStatus.BAD_REQUEST, "980-1", "소셜 로그인 토큰 교환에 실패했습니다."),
    SOCIAL_OAUTH_FAILED(HttpStatus.BAD_GATEWAY, "980-2", "소셜 로그인 사용자 정보 조회에 실패했습니다."),
    STUDENT_ACCOUNT_MISMATCH(HttpStatus.BAD_REQUEST, "980-4", "가입한 소셜 계정으로 다시 인증해 주세요."),
    STUDENT_USER_NOT_FOUND(HttpStatus.UNAUTHORIZED, "980-3", "존재하지 않는 학생 사용자입니다."),

    // 990xx: 러너 게임 오류
    RUNNER_NICKNAME_ALREADY_TAKEN(HttpStatus.CONFLICT, "990-1", "이미 사용 중인 닉네임입니다. 다른 닉네임을 입력해주세요."),
    RUNNER_SCORE_NOT_FOUND(HttpStatus.NOT_FOUND, "990-2", "해당 닉네임의 점수를 찾을 수 없습니다."),
    RUNNER_RUN_TOKEN_INVALID(HttpStatus.BAD_REQUEST, "990-3", "게임 기록을 확인할 수 없습니다. 다시 플레이해주세요."),
    RUNNER_SCORE_NOT_PLAUSIBLE(HttpStatus.BAD_REQUEST, "990-4", "플레이 시간으로 나올 수 없는 점수입니다.")
    ;

    private final HttpStatus httpStatus;
    private final String code;
    private final String message;

    ErrorCode(HttpStatus httpStatus, String code, String message) {
        this.httpStatus = httpStatus;
        this.code = code;
        this.message = message;
    }
}
