package moadong.club.payload.request;

import com.fasterxml.jackson.annotation.JsonValue;
import com.fasterxml.jackson.databind.JsonNode;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.Set;
import java.util.function.Function;

public final class ClubPatchFields {
    private ClubPatchFields() {}

    static long requireVersion(JsonNode body) {
        JsonNode version = body.path("version");
        if (!version.isIntegralNumber() || !version.canConvertToLong() || version.longValue() < 0) {
            throw new IllegalArgumentException("조회 버전이 필요합니다.");
        }
        return version.longValue();
    }

    static void requireObject(JsonNode node, String... keys) {
        if (!node.isObject() || node.isEmpty()) {
            throw new IllegalArgumentException("비어 있지 않은 객체가 필요합니다.");
        }
        var allowed = Set.of(keys);
        node.fieldNames().forEachRemaining(key -> {
            if (!allowed.contains(key)) {
                throw new IllegalArgumentException("허용되지 않은 수정 항목입니다.");
            }
        });
    }

    static <T> T optional(JsonNode node, String key, Function<JsonNode, T> parse) {
        return node.has(key) ? parse.apply(node.get(key)) : null;
    }

    static String text(JsonNode node) {
        if (!node.isTextual()) {
            throw new IllegalArgumentException("문자열이 필요합니다.");
        }
        return node.textValue();
    }

    // 필드 생략은 null, 명시적인 삭제는 new TextChange(null)로 구분한다.
    @Schema(implementation = String.class, nullable = true)
    public record TextChange(@JsonValue String value) {
        static TextChange from(JsonNode value) {
            return new TextChange(value.isNull() ? null : text(value));
        }

        static String resolve(TextChange change, String stored) {
            return change == null ? stored : change.value();
        }
    }
}
