import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Reorder } from 'framer-motion';
import {
  createApplication,
  generateApplicationDraft,
  updateApplication,
} from '@/apis/application';
import { getServerErrorMessage } from '@/apis/utils/getServerErrorMessage';
import Button from '@/components/common/Button/Button';
import CustomTextArea from '@/components/common/CustomTextArea/CustomTextArea';
import Spinner from '@/components/common/Spinner/Spinner';
import {
  APPLICATION_FORM,
  NAME_QUESTION_ID,
} from '@/constants/applicationForm';
import { ADMIN_EVENT } from '@/constants/eventName';
import INITIAL_FORM_DATA from '@/constants/initialFormData';
import { queryKeys } from '@/constants/queryKeys';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { ApiError, HttpError, NetworkError } from '@/errors';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import { useAdminMutation } from '@/hooks/Queries/useAdminMutation';
import {
  useAiDraftQuota,
  useGetApplication,
} from '@/hooks/Queries/useApplication';
import useDevice from '@/hooks/useDevice';
import LongPressReorderItem from '@/pages/AdminPage/components/LongPressReorderItem/LongPressReorderItem';
import QuestionBuilder from '@/pages/AdminPage/components/QuestionBuilder/QuestionBuilder';
import {
  hasErrors,
  validateApplicationForm,
} from '@/pages/AdminPage/validation/validateApplicationForm';
import { useAdminClubId } from '@/store/useAdminClubStore';
import { PageContainer } from '@/styles/PageContainer.styles';
import {
  ApplicationFormData,
  ApplicationFormMode,
  Question,
} from '@/types/application';
import * as Styled from './ApplicationEditTab.styles';
import { QuestionDivider } from './ApplicationEditTab.styles';
import ApplicationEditTabMobile from './ApplicationEditTabMobile';
import AiDraftCoachmark from './components/AiDraftCoachmark/AiDraftCoachmark';
import { useQuestionEditor } from './hooks/useQuestionEditor';
import { getSaveFailureType } from './utils/getSaveFailureType';
import { hasUserInput } from './utils/hasUserInput';

const AI_DRAFT_LIMIT_ID = 'ai-draft-limit';
const AI_DRAFT_COACHMARK_DESCRIPTION_ID = 'ai-draft-coachmark-description';

const ApplicationEditTab = () => {
  const { applicationFormId: formId } = useParams<{
    applicationFormId?: string;
  }>();
  const { clubId } = useAdminClubId();

  const {
    data: existingFormData,
    isLoading,
    isError,
    error,
  } = useGetApplication(clubId ?? undefined, formId ?? '');

  if (!clubId) return <div>클럽 정보가 없습니다.</div>;

  if (isLoading) {
    return <div>지원서 정보를 불러오는 중...</div>;
  }
  // 받아 둔 지원서가 있는데 백그라운드 재조회만 실패했으면 편집 화면을 그대로 둔다.
  // 실패 안내로 바꾸면 편집 컴포넌트가 언마운트돼 편집 중인 내용이 사라진다.
  if (isError && !existingFormData) {
    return <div>지원서 정보를 불러오는데 실패했습니다. {error.message}</div>;
  }

  // 편집 state는 지원서가 준비된 뒤 마운트할 때 한 번만 초깃값으로 정한다.
  // 같은 지원서를 다시 불러와도 편집 중인 내용을 덮어쓰지 않고, 다른 지원서로 가면 새로 마운트한다.
  return (
    <ApplicationEditor
      key={`${clubId}:${formId ?? 'new'}`}
      clubId={clubId}
      formId={formId}
      initialFormData={existingFormData}
    />
  );
};

const toEditableFormData = (
  savedFormData: ApplicationFormData | undefined,
): ApplicationFormData => {
  if (!savedFormData) return INITIAL_FORM_DATA;
  const questions = savedFormData.questions ?? [];
  return {
    ...savedFormData,
    questions: questions.length > 0 ? questions : INITIAL_FORM_DATA.questions!,
  };
};

interface ApplicationEditorProps {
  clubId: string;
  formId: string | undefined;
  /** 수정할 저장된 지원서. 새 지원서면 undefined */
  initialFormData: ApplicationFormData | undefined;
}

const ApplicationEditor = ({
  clubId,
  formId,
  initialFormData,
}: ApplicationEditorProps) => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const trackEvent = useMixpanelTrack();
  const { isMobile, isTablet } = useDevice();

  const [formData, setFormData] = useState<ApplicationFormData>(() =>
    toEditableFormData(initialFormData),
  );
  const [applicationFormMode, setApplicationFormMode] =
    useState<ApplicationFormMode>(
      initialFormData?.formMode ?? ApplicationFormMode.INTERNAL,
    );
  const [externalApplicationUrl, setExternalApplicationUrl] = useState(
    initialFormData?.externalApplicationUrl ?? '',
  );

  const isMobileLayout = isMobile || isTablet;
  // 모바일 화면에는 AI 초안 버튼이 없으므로 노출 이벤트와 잔여 횟수 조회도 하지 않는다
  const isDraftButtonVisible =
    !isMobileLayout &&
    !formId &&
    applicationFormMode === ApplicationFormMode.INTERNAL;
  const { data: draftQuota, resetAt } = useAiDraftQuota(
    clubId,
    isDraftButtonVisible,
  );
  // 생성 성공/429로 갱신된 값을 즉시 반영 (quota 조회 전·실패 시에도 동작)
  const [remainingOverride, setRemainingOverride] = useState<{
    clubId: typeof clubId;
    resetAt: number;
    previousQuota: typeof draftQuota;
    remaining: number;
  }>();
  const isOverrideCurrent =
    remainingOverride !== undefined &&
    remainingOverride.clubId === clubId &&
    remainingOverride.resetAt === resetAt &&
    remainingOverride.previousQuota === draftQuota;
  const remaining = isOverrideCurrent
    ? remainingOverride.remaining
    : draftQuota?.remaining;
  const isDraftLimitReached = remaining === 0;
  // 저장된 지원서가 AI 초안에서 출발했는지 구분한다
  const [draftSource, setDraftSource] = useState<'manual' | 'ai' | 'template'>(
    'manual',
  );

  const isDraftButtonViewTracked = useRef(false);
  useEffect(() => {
    if (!isDraftButtonVisible || isDraftButtonViewTracked.current) return;
    isDraftButtonViewTracked.current = true;
    trackEvent(ADMIN_EVENT.AI_DRAFT_BUTTON_VIEWED);
  }, [isDraftButtonVisible, trackEvent]);

  // 한 번 본 코치마크는 다시 띄우지 않으므로 마운트 때 저장값만 읽는다
  const [isCoachmarkSeen, setIsCoachmarkSeen] = useState(
    () => localStorage.getItem(STORAGE_KEYS.AI_DRAFT_COACHMARK_SEEN) === 'true',
  );
  // 한도를 다 쓴 상태에서는 버튼이 비활성이라 안내가 의미 없고, 봤다고 기록하면 다음 달에도 못 본다.
  // 남은 횟수를 받기 전에 띄우면 한도를 다 쓴 계정에서 잠깐 떴다 사라지므로 조회가 끝난 뒤에만 띄운다
  const isCoachmarkVisible =
    isDraftButtonVisible &&
    typeof remaining === 'number' &&
    remaining > 0 &&
    !isCoachmarkSeen;
  const isCoachmarkViewTracked = useRef(false);
  useEffect(() => {
    if (!isCoachmarkVisible || isCoachmarkViewTracked.current) return;
    isCoachmarkViewTracked.current = true;
    trackEvent(ADMIN_EVENT.AI_DRAFT_COACHMARK_VIEWED);
  }, [isCoachmarkVisible, trackEvent]);

  const markCoachmarkSeen = () => {
    setIsCoachmarkSeen(true);
    try {
      localStorage.setItem(STORAGE_KEYS.AI_DRAFT_COACHMARK_SEEN, 'true');
    } catch {
      // 저장소가 가득 차 쓰기가 실패해도 닫기와 AI 생성은 이어져야 한다. 다음 방문에 한 번 더 뜨는 것뿐이다
    }
  };

  const handleCoachmarkDismiss = () => {
    trackEvent(ADMIN_EVENT.AI_DRAFT_COACHMARK_DISMISSED);
    markCoachmarkSeen();
  };

  // 저장 실패가 얼마나 자주, 어떤 원인으로 일어나는지 보려고 남긴다
  const trackSaveFailed = (err: Error, isEdit: boolean) => {
    trackEvent(ADMIN_EVENT.APPLICATION_FORM_SAVE_FAILED, {
      is_edit: isEdit,
      form_mode: applicationFormMode,
      error_type: getSaveFailureType(err),
      status: err instanceof HttpError ? err.status : undefined,
      message: err.message,
    });
  };

  const { mutate: createMutate } = useAdminMutation({
    mutationFn: (payload: ApplicationFormData) => createApplication(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.application.all });
      trackEvent(ADMIN_EVENT.APPLICATION_FORM_SAVED, {
        is_edit: false,
        form_mode: applicationFormMode,
        draft_source: draftSource,
      });
      alert('지원서가 성공적으로 생성되었습니다.');
      navigate(`/admin/application-list`);
    },
    onError: (err: Error) => {
      trackSaveFailed(err, false);
      alert(`지원서 생성에 실패했습니다.: ${err.message}`);
    },
  });

  const { mutate: updateMutate } = useAdminMutation({
    mutationFn: ({
      data,
      applicationFormId,
    }: {
      data: ApplicationFormData;
      applicationFormId: string;
    }) => updateApplication(data, applicationFormId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.application.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.application.detail(clubId, formId ?? ''),
      });
      trackEvent(ADMIN_EVENT.APPLICATION_FORM_SAVED, {
        is_edit: true,
        form_mode: applicationFormMode,
        draft_source: draftSource,
      });
      alert('지원서가 성공적으로 수정되었습니다.');
      navigate('/admin/application-list');
    },
    onError: (err: Error) => {
      trackSaveFailed(err, true);
      alert(`지원서 수정에 실패했습니다: ${err.message}`);
    },
  });

  const applyRemainingAndRefetch = (
    period: { clubId: typeof clubId; resetAt: number },
    remaining?: number,
  ) => {
    const filter = {
      queryKey: queryKeys.application.aiDraftQuotas(period.clubId || 'unknown'),
    };
    // 최초 조회가 늦게 도착해 생성 결과를 되돌리지 않도록 먼저 취소한다.
    void queryClient.cancelQueries(filter);
    if (typeof remaining === 'number') {
      setRemainingOverride({ ...period, remaining, previousQuota: draftQuota });
    }
    // 서버가 다음 달에 차감했을 수 있어 요청을 시작한 동아리의 현재 활성 월을 다시 읽는다.
    void queryClient.invalidateQueries(filter);
  };

  const { mutate: generateDraft, isPending: isGenerating } = useAdminMutation({
    mutationFn: generateApplicationDraft,
    // 월말에 시작한 요청이 다음 달에 끝나도 새 달의 횟수를 덮어쓰지 않는다.
    onMutate: () => ({ clubId, resetAt }),
    onSuccess: (draft, _, period) => {
      if (!draft) return;
      const nameQuestion = { ...INITIAL_FORM_DATA.questions![0] };
      const draftQuestions = draft.questions.map((q, index) => ({
        ...q,
        id: index + 2, // id 1은 이름 질문(NAME_QUESTION_ID)이 쓴다
      }));
      setFormData((prev) => ({
        ...prev,
        title: draft.title,
        description: draft.description,
        questions: [nameQuestion, ...draftQuestions],
      }));
      setDraftSource(draft.aiGenerated ? 'ai' : 'template');
      trackEvent(ADMIN_EVENT.AI_DRAFT_GENERATED, {
        ai_generated: draft.aiGenerated,
        question_count: draftQuestions.length,
        remaining: draft.remaining,
      });
      applyRemainingAndRefetch(period, draft.remaining);
      if (!draft.aiGenerated) {
        alert(
          'AI 생성에 실패해 기본 템플릿을 제공했어요. 질문을 직접 다듬어주세요.',
        );
      }
    },
    onError: (err: Error, _, period) => {
      if (err instanceof ApiError && err.status === 429) {
        if (period) applyRemainingAndRefetch(period, 0);
        trackEvent(ADMIN_EVENT.AI_DRAFT_LIMIT_REACHED);
        alert('이번 달 AI 초안 생성 횟수(3회)를 모두 사용했어요.');
        return;
      }
      trackEvent(ADMIN_EVENT.AI_DRAFT_GENERATION_FAILED, {
        status: err instanceof ApiError ? err.status : undefined,
        error_code: err instanceof ApiError ? err.errorCode : undefined,
        message: err.message,
      });
      // err.message는 handleResponse가 기본 문구로 덮어써 서버 문구가 data에만 남는다.
      // 60초 타임아웃·연결 끊김은 NetworkError 문구가 이유를 말해 주므로 그대로 보여 준다.
      alert(
        getServerErrorMessage(
          err,
          err instanceof NetworkError
            ? err.message
            : '지원서 초안 생성에 실패했습니다.',
        ),
      );
    },
  });

  const showDraftLimit = !isGenerating && isDraftLimitReached;

  const getDraftButtonLabel = () => {
    if (isGenerating) return '초안 생성 중…';
    if (showDraftLimit) return '이번 달 0회 남음';
    return (
      <>
        <span aria-hidden='true'>✦</span> AI로 초안 생성
      </>
    );
  };

  const getDraftButtonDescriptionId = () => {
    if (showDraftLimit) return AI_DRAFT_LIMIT_ID;
    if (isCoachmarkVisible) return AI_DRAFT_COACHMARK_DESCRIPTION_ID;
    return undefined;
  };

  const handleGenerateDraft = () => {
    // 보이는지가 아니라 본 적 있는지로 판단한다. 남은 횟수를 받기 전에 눌러도 생성 응답의 남은 횟수로 나중에 뜨지 않게 하려는 것이다
    if (!isCoachmarkSeen) markCoachmarkSeen();
    const hasWrittenContent = hasUserInput(formData);
    trackEvent(ADMIN_EVENT.AI_DRAFT_BUTTON_CLICKED, {
      has_user_input: hasWrittenContent,
      remaining,
    });
    if (
      hasWrittenContent &&
      !confirm('작성 중인 내용을 AI 초안으로 덮어씁니다. 계속할까요?')
    ) {
      trackEvent(ADMIN_EVENT.AI_DRAFT_OVERWRITE_CANCELED);
      return;
    }
    generateDraft();
  };

  const handleFormTitleChange = (value: string) => {
    setFormData((prev) => ({
      ...prev,
      title: value,
    }));
  };

  const handleSubmit = async () => {
    const validationErrors = validateApplicationForm(
      formData,
      applicationFormMode,
      externalApplicationUrl,
    );
    if (hasErrors(validationErrors)) {
      const messages: string[] = [
        ...(validationErrors.title ? [validationErrors.title] : []),
        ...(validationErrors.description ? [validationErrors.description] : []),
        ...Object.values(validationErrors.questions ?? {}),
        ...(validationErrors.externalUrl ? [validationErrors.externalUrl] : []),
      ];
      alert(messages.join('\n'));
      return;
    }

    const payload: ApplicationFormData = {
      title: formData.title,
      description: formData.description,
      semesterYear: formData.semesterYear,
      formMode: applicationFormMode,
    };

    if (applicationFormMode === ApplicationFormMode.INTERNAL) {
      payload.questions = formData.questions;
    } else if (applicationFormMode === ApplicationFormMode.EXTERNAL) {
      payload.externalApplicationUrl = externalApplicationUrl;
    }

    if (formId) {
      updateMutate({
        data: payload,
        applicationFormId: formId,
      });
    } else {
      createMutate(payload);
    }
  };

  if (isMobileLayout) {
    return (
      <ApplicationEditTabMobile
        formData={formData}
        setFormData={setFormData}
        applicationFormMode={applicationFormMode}
        setApplicationFormMode={setApplicationFormMode}
        externalApplicationUrl={externalApplicationUrl}
        setExternalApplicationUrl={setExternalApplicationUrl}
        onSubmit={handleSubmit}
      />
    );
  }

  return (
    <>
      {isGenerating && (
        <Styled.AiLoadingOverlay>
          <Spinner height='auto' />
          <Styled.AiLoadingText role='status'>
            지원서 자동 생성 중...
          </Styled.AiLoadingText>
        </Styled.AiLoadingOverlay>
      )}
      <PageContainer>
        <Styled.HeaderContainer>
          <Styled.ChangeButtonWrapper>
            <Styled.ApplicationFormChangeButton
              $active={applicationFormMode === ApplicationFormMode.INTERNAL}
              onClick={() =>
                setApplicationFormMode(ApplicationFormMode.INTERNAL)
              }
            >
              모아동지원서
            </Styled.ApplicationFormChangeButton>
            <Styled.ApplicationFormChangeButton
              $active={applicationFormMode === ApplicationFormMode.EXTERNAL}
              onClick={() =>
                setApplicationFormMode(ApplicationFormMode.EXTERNAL)
              }
            >
              외부지원서
            </Styled.ApplicationFormChangeButton>
          </Styled.ChangeButtonWrapper>
          {isDraftButtonVisible && (
            <Styled.AiDraftActions>
              {showDraftLimit ? (
                <Styled.AiDraftRemaining id={AI_DRAFT_LIMIT_ID}>
                  다음 달에 다시 이용할 수 있어요.
                </Styled.AiDraftRemaining>
              ) : (
                typeof remaining === 'number' &&
                remaining > 0 && (
                  <Styled.AiDraftRemaining>
                    이번 달 {remaining}회 남음
                  </Styled.AiDraftRemaining>
                )
              )}
              <Styled.AiDraftButton
                type='button'
                onClick={handleGenerateDraft}
                disabled={isGenerating || isDraftLimitReached}
                aria-busy={isGenerating}
                aria-label={
                  showDraftLimit
                    ? 'AI로 초안 생성, 이번 달 0회 남음'
                    : undefined
                }
                title={
                  showDraftLimit
                    ? '이번 달 AI 초안 생성 횟수(3회)를 모두 사용했어요.'
                    : undefined
                }
                aria-describedby={getDraftButtonDescriptionId()}
              >
                {getDraftButtonLabel()}
              </Styled.AiDraftButton>
              {isCoachmarkVisible && (
                <AiDraftCoachmark
                  descriptionId={AI_DRAFT_COACHMARK_DESCRIPTION_ID}
                  onDismiss={handleCoachmarkDismiss}
                />
              )}
            </Styled.AiDraftActions>
          )}
        </Styled.HeaderContainer>
        <Styled.FormTitle
          type='text'
          maxLength={APPLICATION_FORM.APPLICATION_TITLE.maxLength}
          value={formData.title}
          onChange={(e) => handleFormTitleChange(e.target.value)}
          placeholder='지원서 제목을 입력하세요'
        ></Styled.FormTitle>
        {applicationFormMode === ApplicationFormMode.INTERNAL ? (
          <InternalApplicationComponent
            formData={formData}
            setFormData={setFormData}
          />
        ) : (
          <ExternalApplicationComponent
            externalApplicationUrl={externalApplicationUrl}
            setExternalApplicationUrl={setExternalApplicationUrl}
          />
        )}
        <Styled.ButtonWrapper>
          <Button width={'150px'} animated onClick={handleSubmit}>
            저장하기
          </Button>
        </Styled.ButtonWrapper>
      </PageContainer>
    </>
  );
};

interface InternalApplicationComponentProps {
  formData: ApplicationFormData;
  setFormData: React.Dispatch<React.SetStateAction<ApplicationFormData>>;
}

const InternalApplicationComponent = ({
  formData,
  setFormData,
}: InternalApplicationComponentProps) => {
  const {
    addQuestion,
    handleReorder,
    removeQuestion,
    handleFormDescriptionChange,
    handleTitleChange,
    handleDescriptionChange,
    handleItemsChange,
    handleTypeChange,
    handleRequiredChange,
  } = useQuestionEditor(formData, setFormData);

  const renderQuestionBuilder = (question: Question, index: number) => (
    <QuestionBuilder
      id={index + 1}
      title={question.title}
      description={question.description}
      options={question.options}
      items={question.items}
      type={question.type}
      // 이름 질문은 순서만 바꿀 수 있고 수정·삭제할 수 없다
      readOnly={question.id === NAME_QUESTION_ID}
      onTitleChange={handleTitleChange(question.id)}
      onDescriptionChange={handleDescriptionChange(question.id)}
      onItemsChange={handleItemsChange(question.id)}
      onTypeChange={handleTypeChange(question.id)}
      onRequiredChange={handleRequiredChange(question.id)}
      onRemoveQuestion={() => removeQuestion(question.id)}
    />
  );

  return (
    <>
      <CustomTextArea
        variant='filled'
        label='지원서 설명'
        value={formData.description}
        onChange={(e) => handleFormDescriptionChange(e.target.value)}
        placeholder={APPLICATION_FORM.APPLICATION_DESCRIPTION.placeholder}
        maxLength={APPLICATION_FORM.APPLICATION_DESCRIPTION.maxLength}
        showMaxChar
        width='100%'
      />
      <Styled.QuestionContainer
        as={Reorder.Group<Question[]>}
        forwardedAs='div'
        axis='y'
        values={formData.questions ?? []}
        onReorder={handleReorder}
      >
        {formData.questions?.map((question, index) => (
          <LongPressReorderItem key={question.id} value={question}>
            {renderQuestionBuilder(question, index)}
          </LongPressReorderItem>
        ))}
      </Styled.QuestionContainer>
      <QuestionDivider />
      <Styled.AddQuestionButton onClick={addQuestion}>
        질문 추가 +
      </Styled.AddQuestionButton>
    </>
  );
};

const ExternalApplicationComponent = ({
  externalApplicationUrl,
  setExternalApplicationUrl,
}: {
  externalApplicationUrl: string;
  setExternalApplicationUrl: React.Dispatch<React.SetStateAction<string>>;
}) => {
  return (
    <>
      <Styled.ExternalApplicationFormContainer>
        <Styled.ExternalApplicationFormTitle>
          링크
        </Styled.ExternalApplicationFormTitle>
        <Styled.ExternalApplicationFormLinkInput
          placeholder='https://~~'
          value={externalApplicationUrl}
          onChange={(e) => setExternalApplicationUrl(e.target.value)}
        />
      </Styled.ExternalApplicationFormContainer>
      <Styled.ExternalApplicationFormHint>
        현재 구글폼, 네이버폼, 에브리타임 링크만 제출가능합니다.
      </Styled.ExternalApplicationFormHint>
    </>
  );
};

export default ApplicationEditTab;
