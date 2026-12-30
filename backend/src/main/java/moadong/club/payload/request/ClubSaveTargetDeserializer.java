package moadong.club.payload.request;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonDeserializer;
import com.fasterxml.jackson.databind.JsonMappingException;
import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import org.bson.types.ObjectId;

// 기존 PUT은 id를 생략할 수 있지만 명시적인 null이나 숫자를 문자열로 변환해 허용하지 않는다.
public final class ClubSaveTargetDeserializer extends JsonDeserializer<String> {
    @Override
    public String getAbsentValue(DeserializationContext context) {
        return null;
    }

    @Override
    public String getNullValue(DeserializationContext context) throws JsonMappingException {
        return context.reportInputMismatch(String.class, "동아리 ID는 null일 수 없습니다.");
    }

    @Override
    public String deserialize(JsonParser parser, DeserializationContext context) throws IOException {
        return parse(parser.readValueAsTree());
    }

    static String parse(JsonNode node) {
        if (!node.isTextual() || !ObjectId.isValid(node.textValue())) {
            throw new IllegalArgumentException("동아리 ID 형식이 올바르지 않습니다.");
        }
        return new ObjectId(node.textValue()).toHexString();
    }
}
