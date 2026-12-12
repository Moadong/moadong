package moadong.club.service;

import io.opentelemetry.api.trace.Span;
import io.opentelemetry.context.Scope;
import java.time.Duration;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import moadong.anthropic.dto.DraftQuestion;
import moadong.anthropic.service.AnthropicQuestionGenerator;
import moadong.anthropic.tracing.MixpanelAiTracing;
import moadong.club.entity.Club;
import moadong.club.payload.response.ClubAiDraftQuotaResponse;
import moadong.club.payload.response.ClubApplicationDraftResponse;
import moadong.club.payload.response.ClubApplicationDraftResponse.ItemDto;
import moadong.club.payload.response.ClubApplicationDraftResponse.OptionsDto;
import moadong.club.payload.response.ClubApplicationDraftResponse.QuestionDto;
import moadong.club.repository.ClubRepository;
import moadong.global.exception.ErrorCode;
import moadong.global.exception.RestApiException;
import moadong.user.payload.CustomUserDetails;
import org.springframework.core.io.ClassPathResource;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class AiApplicationDraftService {

    private static final Set<String> ALLOWED_TYPES =
            Set.of("SHORT_TEXT", "LONG_TEXT", "CHOICE", "MULTI_CHOICE");
    private static final Set<String> CHOICE_TYPES = Set.of("CHOICE", "MULTI_CHOICE");
    private static final int MAX_TITLE = 50;
    private static final int MAX_DESCRIPTION = 300;
    private static final int MAX_ITEM = 20;

    // 동아리당 월 AI 초안 생성 한도 (Anthropic API 비용 방어)
    private static final int MONTHLY_LIMIT = 3;
    // 오래된 월별 카운터 키 자동 청소용 TTL (정확한 월말 계산 불필요)
    private static final Duration KEY_TTL = Duration.ofDays(62);
    private static final String COUNT_KEY_PREFIX = "ai-draft:count:";
    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    // 스크립트 본문과 인자 설명은 resources/redis/*.lua에 있다.
    // 경로가 틀리면 첫 실행에서 오류가 나고 incrementMonthlyUsage의 fail-closed catch가 받아 AI 생성이 항상 꺼지므로,
    // 테스트가 두 스크립트의 로드를 확인한다(그래서 package-private).
    static final RedisScript<Long> COUNT_SCRIPT =
            RedisScript.of(new ClassPathResource("redis/ai-draft-count.lua"), Long.class);
    static final RedisScript<Long> GRANT_SCRIPT =
            RedisScript.of(new ClassPathResource("redis/ai-draft-grant.lua"), Long.class);

    private final ClubRepository clubRepository;
    private final AnthropicQuestionGenerator generator;
    private final StringRedisTemplate stringRedisTemplate;
    private final MixpanelAiTracing tracing;

    public ClubApplicationDraftResponse generateDraft(CustomUserDetails user) {
        Club club = clubRepository.findClubByUserId(user.getId())
                .orElseThrow(() -> new RestApiException(ErrorCode.CLUB_NOT_FOUND));

        // 증가와 환불이 같은 월 키를 쓰도록 한 번만 계산한다. AI 호출 중 월이 바뀌어도
        // 환불이 다음 달 키를 -1로 만들지 않게 하기 위함이다.
        String key = monthlyKey(club.getId());
        Long counted = incrementMonthlyUsage(key);
        if (counted == null) {
            // 카운트를 못 했으니 AI를 부르지 않는다. 템플릿을 주면 작성 중인 폼을 덮어쓰고
            // remaining도 알 수 없으므로, 503으로 알려 폼과 남은 횟수 표시를 그대로 두게 한다.
            throw new RestApiException(ErrorCode.AI_DRAFT_UNAVAILABLE);
        }
        long used = counted;
        if (used > MONTHLY_LIMIT) {
            log.warn("AI 초안 생성 월 한도({}회) 초과로 차단. clubId={}, used={}",
                    MONTHLY_LIMIT, club.getId(), used);
            throw new RestApiException(ErrorCode.AI_DRAFT_LIMIT_EXCEEDED);
        }

        List<DraftQuestion> aiQuestions = List.of();
        Span agentSpan = tracing.startAgentSpan(user.getId());
        try (Scope ignored = MixpanelAiTracing.makeCurrent(agentSpan)) {
            aiQuestions = generator.generate(AiDraftPrompts.SYSTEM, AiDraftPrompts.buildUserPrompt(club))
                    .stream()
                    .filter(this::isValid)
                    .toList();
        } catch (Exception e) {
            MixpanelAiTracing.recordError(agentSpan, e);
            log.error("AI 지원서 초안 생성 실패, 템플릿으로 폴백. clubName={}", club.getName(), e);
        } finally {
            MixpanelAiTracing.end(agentSpan);
        }

        boolean aiGenerated = !aiQuestions.isEmpty();
        if (!aiGenerated && used > 0) {
            // AI 결과를 주지 못한 경우(실패·타임아웃·전량 필터) 소모한 횟수를 환불한다.
            used = refundMonthlyUsage(key, used);
        }
        List<QuestionDto> questions = assemble(aiQuestions);
        int remaining = (int) Math.max(0, MONTHLY_LIMIT - used);
        return new ClubApplicationDraftResponse(
                buildTitle(club), buildDescription(club), questions, aiGenerated, remaining);
    }

    public ClubAiDraftQuotaResponse getQuota(CustomUserDetails user) {
        Club club = clubRepository.findClubByUserId(user.getId())
                .orElseThrow(() -> new RestApiException(ErrorCode.CLUB_NOT_FOUND));

        long used = readMonthlyUsage(club.getId());
        int remaining = (int) Math.max(0, MONTHLY_LIMIT - used);
        return new ClubAiDraftQuotaResponse(MONTHLY_LIMIT, (int) used, remaining);
    }

    // 개발자 전용: 지정 동아리의 이번 달 사용 횟수를 amount만큼 차감해 추가 부여한다.
    public ClubAiDraftQuotaResponse grantQuota(String clubId, int amount) {
        if (!clubRepository.existsById(clubId)) {
            throw new RestApiException(ErrorCode.CLUB_NOT_FOUND);
        }
        Long newUsed = stringRedisTemplate.execute(
                GRANT_SCRIPT,
                List.of(monthlyKey(clubId)),
                String.valueOf(amount));
        long used = newUsed == null ? 0L : newUsed;
        log.info("AI 초안 quota 수동 부여. clubId={}, amount={}, used={}", clubId, amount, used);
        int remaining = (int) Math.max(0, MONTHLY_LIMIT - used);
        return new ClubAiDraftQuotaResponse(MONTHLY_LIMIT, (int) used, remaining);
    }

    private String monthlyKey(String clubId) {
        return COUNT_KEY_PREFIX + clubId + ":" + YearMonth.now(KST);
    }

    // 한도 미만이면 월별 카운터를 원자적으로 1 증가시키고 증가 후 값을, 한도에 도달했으면 증가 없이
    // 한도를 넘는 값을 반환한다.
    // 카운트하지 못했으면(Redis 장애, 결과 없음) null을 반환해 AI 호출 없이 503으로 끝내게 한다(fail-closed).
    // 숫자 센티널을 쓰지 않는 이유: 환불 DECR이 grantQuota의 0 클램프와 겹치면 카운터가 음수가 될 수 있어
    // 스크립트의 정상 반환값과 구분되지 않는다.
    private Long incrementMonthlyUsage(String key) {
        try {
            Long count = stringRedisTemplate.execute(
                    COUNT_SCRIPT,
                    List.of(key),
                    String.valueOf(KEY_TTL.getSeconds()),
                    String.valueOf(MONTHLY_LIMIT));
            if (count == null) {
                log.warn("AI 초안 생성 카운트 결과 없음, AI 호출 없이 503 응답. key={}", key);
            }
            return count;
        } catch (Exception e) {
            log.warn("AI 초안 생성 카운트 실패, AI 호출 없이 503 응답. key={}", key, e);
            return null;
        }
    }

    // aiGenerated=false로 결과를 주지 못한 경우 증가분을 되돌리고(DECR) 남은 사용 횟수를 반환한다.
    // Redis 장애 시에는 차감을 유지하고 로그만 남긴다.
    private long refundMonthlyUsage(String key, long currentUsed) {
        try {
            Long count = stringRedisTemplate.opsForValue().decrement(key);
            return count == null ? currentUsed : count;
        } catch (Exception e) {
            log.warn("AI 초안 생성 카운트 환불 실패, 차감 유지. key={}", key, e);
            return currentUsed;
        }
    }

    // 카운터를 증가시키지 않고 현재 사용 횟수만 읽는다 (quota 조회용).
    // Redis 장애 시에는 0으로 처리하여 조회가 실패하지 않도록 한다.
    private long readMonthlyUsage(String clubId) {
        try {
            String value = stringRedisTemplate.opsForValue().get(monthlyKey(clubId));
            return value == null ? 0L : Long.parseLong(value);
        } catch (Exception e) {
            log.warn("AI 초안 quota 조회 실패, 0으로 처리. clubId={}", clubId, e);
            return 0L;
        }
    }

    private boolean isValid(DraftQuestion q) {
        if (q.title() == null || q.title().isBlank() || q.title().length() > MAX_TITLE) {
            return false;
        }
        if (q.description() != null && q.description().length() > MAX_DESCRIPTION) {
            return false;
        }
        if (q.type() == null || !ALLOWED_TYPES.contains(q.type())) {
            return false;
        }
        List<String> items = q.items() == null ? List.of() : q.items();
        if (CHOICE_TYPES.contains(q.type())) {
            return !items.isEmpty() && items.stream()
                    .allMatch(v -> v != null && !v.isBlank() && v.length() <= MAX_ITEM);
        }
        return true;
    }

    private List<QuestionDto> assemble(List<DraftQuestion> aiQuestions) {
        List<QuestionDto> questions = new ArrayList<>();
        questions.add(new QuestionDto(1, "연락처", "연락 가능한 전화번호를 입력해주세요.",
                "PHONE_NUMBER", new OptionsDto(true), List.of()));
        questions.add(new QuestionDto(2, "학과와 학번을 입력해주세요", "예: 컴퓨터공학과 20학번",
                "SHORT_TEXT", new OptionsDto(true), List.of()));

        long nextId = 3;
        for (DraftQuestion q : aiQuestions) {
            String description = q.description() == null ? "" : q.description();
            List<ItemDto> items = CHOICE_TYPES.contains(q.type())
                    ? q.items().stream().map(ItemDto::new).toList()
                    : List.<ItemDto>of();
            questions.add(new QuestionDto(nextId++, q.title(), description, q.type(),
                    new OptionsDto(q.required()), items));
        }
        return questions;
    }

    private String buildTitle(Club club) {
        String title = club.getName() + " 신입 부원 모집 지원서";
        return title.length() > 50 ? title.substring(0, 50) : title;
    }

    private String buildDescription(Club club) {
        String intro = club.getClubRecruitmentInformation() == null
                ? null : club.getClubRecruitmentInformation().getIntroduction();
        StringBuilder sb = new StringBuilder("안녕하세요, ").append(club.getName()).append("입니다.\n");
        if (intro != null && !intro.isBlank()) {
            sb.append(intro).append("\n");
        }
        sb.append("\n아래 지원서를 작성해 지원해주세요!");
        return sb.toString();
    }
}
