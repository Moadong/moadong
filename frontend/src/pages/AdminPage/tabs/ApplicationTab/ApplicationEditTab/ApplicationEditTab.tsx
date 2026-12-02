import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Reorder } from 'framer-motion';
import {
  createApplication,
  generateApplicationDraft,
  updateApplication,
} from '@/apis/application';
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
import { ApiError, HttpError } from '@/errors';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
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
import { useQuestionEditor } from './hooks/useQuestionEditor';
import { getSaveFailureType } from './utils/getSaveFailureType';
import { hasUserInput } from './utils/hasUserInput';

const AI_DRAFT_MONTHLY_LIMIT = 3;
const AI_DRAFT_LIMIT_REACHED_MESSAGE = `이번 달 AI 초안 생성 횟수(${AI_DRAFT_MONTHLY_LIMIT}회)를 모두 사용했어요.`;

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
  // AI 초안을 쓸 수 있는 화면(데스크톱·새 지원서·모아동지원서). 모바일에는 시작 카드도 상단 버튼도 없으므로 노출 이벤트와 잔여 횟수 조회도 하지 않는다
  const isAiDraftAvailable =
    !isMobileLayout &&
    !formId &&
    applicationFormMode === ApplicationFormMode.INTERNAL;
  const { data: draftQuota } = useAiDraftQuota(clubId, isAiDraftAvailable);
  // 생성 성공/429로 갱신된 값을 즉시 반영 (quota 조회 전·실패 시에도 동작)
  const [remainingOverride, setRemainingOverride] = useState<number>();
  const remaining = remainingOverride ?? draftQuota?.remaining;
  const isDraftLimitReached = remaining === 0;
  // 저장된 지원서가 AI 초안에서 출발했는지 구분한다
  const [draftSource, setDraftSource] = useState<'manual' | 'ai' | 'template'>(
    'manual',
  );

  // 새 모아동 지원서는 빈 양식 대신 시작 방법(AI 초안 / 직접 작성)부터 고르게 한다
  const [hasChosenStart, setHasChosenStart] = useState(false);
  const isStartChoiceVisible = isAiDraftAvailable && !hasChosenStart;
  const isHeaderDraftButtonVisible =
    isAiDraftAvailable && !isStartChoiceVisible;
  const chooseStart = (option: 'ai' | 'blank') => {
    setHasChosenStart(true);
    trackEvent(ADMIN_EVENT.APPLICATION_START_OPTION_SELECTED, { option });
  };

  // AI 초안 진입점(시작 카드·상단 버튼)이 보일 때 진입점마다 한 번씩 남긴다
  const draftEntry = isStartChoiceVisible ? 'start_choice' : 'header';
  const trackedDraftEntries = useRef(new Set<string>());
  useEffect(() => {
    if (!isAiDraftAvailable || trackedDraftEntries.current.has(draftEntry))
      return;
    trackedDraftEntries.current.add(draftEntry);
    trackEvent(ADMIN_EVENT.AI_DRAFT_BUTTON_VIEWED, { entry: draftEntry });
  }, [isAiDraftAvailable, draftEntry, trackEvent]);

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

  const { mutate: createMutate } = useMutation({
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

  const { mutate: updateMutate } = useMutation({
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

  const { mutate: generateDraft, isPending: isGenerating } = useMutation({
    mutationFn: generateApplicationDraft,
    onSuccess: (draft) => {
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
      if (typeof draft.remaining === 'number') {
        setRemainingOverride(draft.remaining);
      }
      if (!draft.aiGenerated) {
        alert(
          'AI 생성에 실패해 기본 템플릿을 제공했어요. 질문을 직접 다듬어주세요.',
        );
      }
    },
    onError: (err: Error) => {
      if (err instanceof ApiError && err.status === 429) {
        setRemainingOverride(0);
        trackEvent(ADMIN_EVENT.AI_DRAFT_LIMIT_REACHED);
        alert(AI_DRAFT_LIMIT_REACHED_MESSAGE);
        return;
      }
      trackEvent(ADMIN_EVENT.AI_DRAFT_GENERATION_FAILED, {
        status: err instanceof ApiError ? err.status : undefined,
        message: err.message,
      });
      alert(`지원서 초안 생성에 실패했습니다: ${err.message}`);
    },
  });

  const handleGenerateDraft = (entry: 'start_choice' | 'header') => {
    const hasWrittenContent = hasUserInput(formData);
    trackEvent(ADMIN_EVENT.AI_DRAFT_BUTTON_CLICKED, {
      entry,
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
          <Styled.AiLoadingText>지원서 자동 생성 중...</Styled.AiLoadingText>
        </Styled.AiLoadingOverlay>
      )}
      {/* 생성 결과가 확인 없이 폼을 덮어쓰므로 생성 중에는 키보드로도 폼에 들어가지 못하게 한다 */}
      <PageContainer inert={isGenerating}>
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
              onClick={() => {
                setApplicationFormMode(ApplicationFormMode.EXTERNAL);
                // 외부 링크를 고른 사람이 모아동지원서로 돌아오면 쓰던 편집 화면을 그대로 보여 준다
                setHasChosenStart(true);
              }}
            >
              외부지원서
            </Styled.ApplicationFormChangeButton>
          </Styled.ChangeButtonWrapper>
          {isHeaderDraftButtonVisible && (
            <Styled.AiDraftActions>
              {typeof remaining === 'number' && (
                <Styled.AiDraftRemaining>
                  이번 달 {remaining}회 남음
                </Styled.AiDraftRemaining>
              )}
              <Styled.AiDraftButton
                onClick={() => handleGenerateDraft('header')}
                disabled={isGenerating || isDraftLimitReached}
                title={
                  isDraftLimitReached
                    ? AI_DRAFT_LIMIT_REACHED_MESSAGE
                    : undefined
                }
              >
                ✨ AI로 초안 생성
              </Styled.AiDraftButton>
            </Styled.AiDraftActions>
          )}
        </Styled.HeaderContainer>
        {isStartChoiceVisible ? (
          <Styled.StartChoiceSection aria-labelledby='start-choice-heading'>
            <Styled.StartChoiceHeading id='start-choice-heading'>
              지원서를 어떻게 시작할까요?
            </Styled.StartChoiceHeading>
            <Styled.StartChoiceList>
              <Styled.StartChoiceCard
                type='button'
                $primary
                disabled={isDraftLimitReached}
                onClick={() => {
                  chooseStart('ai');
                  handleGenerateDraft('start_choice');
                }}
              >
                <Styled.StartChoiceTitle>
                  ✨ AI로 만들기
                </Styled.StartChoiceTitle>
                <Styled.StartChoiceDescription>
                  동아리 정보를 바탕으로 제목·설명·질문을 채워 드려요. 만든 뒤에
                  자유롭게 고칠 수 있어요.
                </Styled.StartChoiceDescription>
                {isDraftLimitReached ? (
                  <Styled.StartChoiceMeta>
                    {AI_DRAFT_LIMIT_REACHED_MESSAGE}
                  </Styled.StartChoiceMeta>
                ) : (
                  typeof remaining === 'number' && (
                    <Styled.StartChoiceMeta>
                      이번 달 {remaining}회 남음
                    </Styled.StartChoiceMeta>
                  )
                )}
              </Styled.StartChoiceCard>
              <Styled.StartChoiceCard
                type='button'
                onClick={() => chooseStart('blank')}
              >
                <Styled.StartChoiceTitle>
                  빈 양식에서 직접
                </Styled.StartChoiceTitle>
                <Styled.StartChoiceDescription>
                  제목과 질문을 처음부터 직접 작성해요.
                </Styled.StartChoiceDescription>
              </Styled.StartChoiceCard>
            </Styled.StartChoiceList>
          </Styled.StartChoiceSection>
        ) : (
          <>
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
          </>
        )}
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
