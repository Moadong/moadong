package moadong.club;

import static moadong.fixture.ClubDescriptionFixture.*;
import static moadong.club.ClubDescriptionMvc.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

import java.util.Map;
import java.util.Optional;
import moadong.club.entity.Club;
import moadong.club.payload.request.ClubInfoPatchRequest;
import moadong.club.repository.ClubRepository;
import moadong.club.service.ClubProfileService;
import moadong.util.annotations.UnitTest;
import org.javers.core.Javers;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.springframework.test.util.ReflectionTestUtils;

@UnitTest
class ClubInfoPatchApiTest {
    @Mock ClubRepository repository;
    @Mock Javers javers;
    @InjectMocks ClubProfileService service;
    private ClubDescriptionMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = new ClubDescriptionMvc(service);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{'changes':{'name':'변경'}}",
            "{'version':null,'changes':{'name':'변경'}}",
            "{'version':-1,'changes':{'name':'변경'}}",
            "{'version':0.5,'changes':{'name':'변경'}}",
            "{'version':'0','changes':{'name':'변경'}}",
            "{'version':0,'changes':{'name':'변경'},'state':'AVAILABLE'}",
            "{'version':0}", "{'version':0,'changes':null}", "{'version':0,'changes':{}}"
    })
    void 버전과_변경분을_엄격히_검증한다(String json) throws Exception {
        rejectInvalid(JSON.readTree(json.replace('\'', '"')));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{'initialPublishPending':true}",
            "{'id':'other'}", "{'version':2}", "{'state':'AVAILABLE'}", "{'name':'  '}",
            "{'name':null}", "{'name':123}", "{'category':'없음'}", "{'division':null}",
            "{'tags':[null]}", "{'tags':null}", "{'presidentPhoneNumber':'123'}",
            "{'socialLinks':{'$set':'bad'}}", "{'socialLinks':{'instagram':42}}",
            "{'description':null}", "{'description':{}}", "{'description':{'typo':'x'}}",
            "{'description':{'idealCandidate':{'tags':['12345678901']}}}",
            "{'description':{'idealCandidate':{'typo':'x'}}}",
            "{'description':{'faqs':[null]}}",
            "{'description':{'faqs':[{'question':'Q','answer':'A','typo':'x'}]}}",
            "{'description':{'awards':[{'year':1899,'semesterTerm':'FIRST','achievements':[]}]}}"
    })
    void 허용하지_않은_필드나_잘못된_값은_조회하지_않고_거절한다(String json) throws Exception {
        rejectInvalid(Map.of("version", 0, "changes", JSON.readTree(json.replace('\'', '"'))));
    }

    private void rejectInvalid(Object body) throws Exception {
        for (String path : new String[]{PROFILE, ADMIN}) {
            assertThat(mvc.patch(path, "club", body).getResponse().getStatus()).isEqualTo(400);
        }
        verifyNoInteractions(repository, javers);
    }

    @Test
    void 요청_직렬화에서_본문_생략과_명시적_null을_구분한다() throws Exception {
        var input = JSON.readTree("""
                {"version":0,"changes":{"description":{"introDescription":"수정","benefits":null,
                  "idealCandidate":{"content":null}}}}
                """);
        var parsed = JSON.treeToValue(input, ClubInfoPatchRequest.class);
        assertThat(JSON.readTree(JSON.writeValueAsBytes(parsed))).isEqualTo(input);
    }

    @Test
    void 저장된_버전이_없어도_임의로_0으로_간주하지_않는다() throws Exception {
        Club club = existing(intro("기존"));
        when(repository.findClubByUserId(USER_ID)).thenReturn(Optional.of(club));
        var result = mvc.patch(PROFILE, club.getId(), Map.of("version", 0, "changes", Map.of("name", "변경")));
        assertThat(result.getResponse().getStatus()).isEqualTo(409);
        assertThat(club.getName()).isNotEqualTo("변경");
        verify(repository, never()).save(any());
        verifyNoInteractions(javers);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{'tags':['가','나','다','라']}",
            "{'tags':['123456']}",
            "{'introduction':'1234567890123456789012345'}"
    })
    void 기존_태그와_한_줄_소개_제한을_지킨다(String changes) throws Exception {
        Club club = existing(intro("기존"));
        ReflectionTestUtils.setField(club, "version", 0L);
        when(repository.findClubByUserId(USER_ID)).thenReturn(Optional.of(club));
        var fields = JSON.readTree(changes.replace('\'', '"'));
        var result = mvc.patch(PROFILE, club.getId(), Map.of("version", 0, "changes", fields));
        assertThat(result.getResponse().getStatus()).isEqualTo(400);
        verify(repository, never()).save(any());
        verifyNoInteractions(javers);
    }

    @Test
    void 중복_이름은_버전_충돌과_구분한다() throws Exception {
        Club club = existing(intro("기존"));
        ReflectionTestUtils.setField(club, "version", 1L);
        when(repository.findClubByUserId(USER_ID)).thenReturn(Optional.of(club));
        when(repository.existsByNameAndIdNot("중복", club.getId())).thenReturn(true);
        var result = mvc.patch(PROFILE, club.getId(), Map.of("version", 1, "changes", Map.of("name", "중복")));
        assertThat(result.getResponse().getStatus()).isEqualTo(409);
        assertThat(JSON.readTree(result.getResponse().getContentAsByteArray()).path("statuscode").asText())
                .isEqualTo("600-11");
        verify(repository, never()).save(any());
        verifyNoInteractions(javers);
    }
}
