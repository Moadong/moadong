import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { getServerErrorMessage } from '@/apis/utils/getServerErrorMessage';
import AttachErrorIcon from '@/assets/images/icons/feedback/feedback_image_attach_error.svg?react';
import AttachMaxIcon from '@/assets/images/icons/feedback/feedback_image_attach_max.svg?react';
import AttachIcon from '@/assets/images/icons/feedback/feedback_image_attach.svg?react';
import Button from '@/components/common/Button/Button';
import ConfirmModal from '@/components/common/ConfirmModal/ConfirmModal';
import Toast from '@/components/common/Toast/Toast';
import WebviewTopBar from '@/components/common/WebviewTopBar/WebviewTopBar';
import { PAGE_VIEW, USER_EVENT } from '@/constants/eventName';
import {
  FEEDBACK_CONTENT_MAX_LENGTH,
  FEEDBACK_CONTENT_MIN_LENGTH,
  FEEDBACK_CONTENT_PLACEHOLDER,
  FEEDBACK_IMAGE_MAX_COUNT,
  FEEDBACK_TYPE_META,
  FEEDBACK_TYPE_ORDER,
} from '@/constants/feedback';
import { ALLOWED_IMAGE_TYPES, MAX_FILE_SIZE } from '@/constants/uploadLimit';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import useTrackPageView from '@/hooks/Mixpanel/useTrackPageView';
import {
  useCreateFeedback,
  useUploadFeedbackImages,
} from '@/hooks/Queries/useFeedback';
import type { FeedbackType } from '@/types/feedback';
import type { ImageItem, LocalItem } from '@/types/imageItem';
import FeedbackImageGrid from './components/FeedbackImageGrid';
import FeedbackTag from './components/FeedbackTag';
import * as Styled from './FeedbackWritePage.styles';

/** 시안 11366:20088 */
const EXIT_MODAL = {
  title: '작성 중인 편지를 삭제할까요?',
  description: '작성한 내용은 복구할 수 없습니다.',
};

const SAVE_MODAL = {
  title: '편지를 전송하시겠습니까?',
  description: '전송된 편지는 수정하거나 삭제할 수 없습니다.',
};

const parseFeedbackType = (value?: string): FeedbackType | undefined =>
  FEEDBACK_TYPE_ORDER.find((type) => type.toLowerCase() === value);

type AttachError = 'count' | 'size' | 'type' | null;

/** File.type은 string이라 리터럴 튜플 그대로는 비교할 수 없다 */
const ALLOWED_TYPES: readonly string[] = ALLOWED_IMAGE_TYPES;

const SUBMIT_ERROR_FALLBACK = '전송에 실패했어요. 잠시 후 다시 시도해주세요.';

const ATTACH_ERROR_LABEL: Record<NonNullable<AttachError>, string> = {
  count: `최대 ${FEEDBACK_IMAGE_MAX_COUNT}장까지 첨부할 수 있어요.`,
  size: '10MB 이하 이미지만 첨부할 수 있어요.',
  type: '이미지 파일만 첨부할 수 있어요.',
};

const getImageSrc = (item: ImageItem) =>
  item.type === 'uploaded' ? item.url : item.previewUrl;

/**
 * 시안 Component 13(11435:18202)의 4가지 상태.
 * 용량 초과는 시안에 없지만 에러 상태 슬롯을 그대로 쓴다 — 문구는 임시다.
 */
const getAttachState = (imageCount: number, attachError: AttachError) => {
  if (attachError) {
    return {
      Icon: AttachErrorIcon,
      label: ATTACH_ERROR_LABEL[attachError],
      variant: 'error' as const,
    };
  }
  if (imageCount >= FEEDBACK_IMAGE_MAX_COUNT) {
    return {
      Icon: AttachMaxIcon,
      label: `(${imageCount}/${FEEDBACK_IMAGE_MAX_COUNT})`,
      variant: 'max' as const,
    };
  }
  if (imageCount > 0) {
    return {
      Icon: AttachIcon,
      label: `(${imageCount}/${FEEDBACK_IMAGE_MAX_COUNT})`,
      variant: 'default' as const,
    };
  }
  return {
    Icon: AttachIcon,
    label: '화면 캡처 첨부 (선택)',
    variant: 'default' as const,
  };
};

const FeedbackWritePage = () => {
  useTrackPageView(PAGE_VIEW.FEEDBACK_WRITE_PAGE);
  const trackEvent = useMixpanelTrack();
  const { type: typeParam } = useParams<{ type: string }>();
  const navigate = useNavigate();
  const { mutate: createFeedback, isPending } = useCreateFeedback();
  const { mutateAsync: uploadImages } = useUploadFeedbackImages();

  const [content, setContent] = useState('');
  /**
   * 올라간 사진은 그 칸을 URL로 바꿔 끼워, 다시 보낼 때 그 장은 건너뛴다(활동사진 편집과 같은 구조).
   * 미리보기 URL은 고르는 순간 한 번만 만든다. 렌더 중에 만들면 매 렌더마다 새 URL이 생기고,
   * 이펙트에서 만들면 setState가 연쇄 렌더를 부른다. 목록에서 빠지거나 올라가면 해제한다.
   */
  const [images, setImages] = useState<ImageItem[]>([]);
  const [attachError, setAttachError] = useState<AttachError>(null);
  const [openedModal, setOpenedModal] = useState<'exit' | 'save' | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  /**
   * unmount 시 해제하려면 만들어 둔 URL 전부를 알아야 하는데 images 클로저로는 첫 렌더 값만 잡힌다.
   * 이미 해제된 URL을 다시 해제해도 아무 일도 일어나지 않아 중복 해제는 문제되지 않는다.
   */
  const createdPreviewsRef = useRef<string[]>([]);
  useEffect(
    () => () =>
      createdPreviewsRef.current.forEach((preview) =>
        URL.revokeObjectURL(preview),
      ),
    [],
  );

  /**
   * 업로드·재전송·전송을 한 번에 하나만 돌린다. isPending은 렌더 결과라 렌더 전에 두 번 눌리면
   * 둘 다 false를 읽고 전송된다. 재전송이 겹치면 앞선 결과를 반영하는 사이 목록이 바뀐다.
   */
  const busyRef = useRef(false);

  const feedbackType = parseFeedbackType(typeParam);
  // React Compiler가 프로퍼티 접근을 조기 반환 위로 끌어올려도 안전하도록 구조분해를 피한다.
  const meta = feedbackType ? FEEDBACK_TYPE_META[feedbackType] : null;
  if (!feedbackType || !meta) return <Navigate to='/feedback/write' replace />;

  const canSubmit = content.trim().length >= FEEDBACK_CONTENT_MIN_LENGTH;
  const attachState = getAttachState(images.length, attachError);
  const isAttachFull = images.length >= FEEDBACK_IMAGE_MAX_COUNT;
  const isUploading = images.some(
    (item) => item.type === 'local' && item.status === 'uploading',
  );
  const isBusy = isUploading || isPending;

  const handleBack = () => {
    if (content.length === 0) {
      navigate(-1);
      return;
    }
    setOpenedModal('exit');
  };

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    // 같은 파일을 다시 고를 수 있도록 비운다. 안 그러면 change 이벤트가 안 난다.
    event.target.value = '';

    // accept는 파일 선택 UI의 힌트일 뿐이라 허용하지 않은 형식도 넘어온다.
    // 서버가 저장 시점에 막지만, 그전에 걸러야 사용자가 이유를 안다.
    if (files.some((file) => !ALLOWED_TYPES.includes(file.type))) {
      setAttachError('type');
      return;
    }

    // 용량 초과가 하나라도 있으면 선택을 반영하지 않는다
    if (files.some((file) => file.size > MAX_FILE_SIZE)) {
      setAttachError('size');
      return;
    }

    // 시안의 (2/4) → (4/4) 흐름대로 여러 번 나눠 골라도 쌓인다
    const picked = files.map(
      (file): LocalItem => ({
        type: 'local',
        file,
        previewUrl: URL.createObjectURL(file),
        status: 'pending',
      }),
    );
    createdPreviewsRef.current.push(...picked.map((item) => item.previewUrl));

    const merged = [...images, ...picked];
    const kept = merged.slice(0, FEEDBACK_IMAGE_MAX_COUNT);
    // 넘친 건 방금 고른 사진뿐이다
    const dropped = picked.slice(FEEDBACK_IMAGE_MAX_COUNT - images.length);

    dropped.forEach((item) => URL.revokeObjectURL(item.previewUrl));

    setAttachError(merged.length > FEEDBACK_IMAGE_MAX_COUNT ? 'count' : null);
    setImages(kept);
  };

  const handleImageRemove = (index: number) => {
    const target = images[index];
    if (target.type === 'local') URL.revokeObjectURL(target.previewUrl);
    setAttachError(null);
    setImages(images.filter((_, i) => i !== index));
  };

  /**
   * 넘긴 파일만 올리고 그 칸을 제자리에서 바꾼다. 성공한 칸은 URL이 되고, 실패한 칸은 재전송을 기다린다.
   * setImages가 반영되기 전에 호출부가 URL을 모아야 해서 결과 Map을 돌려준다.
   */
  const uploadFiles = async (files: File[]) => {
    const isTarget = (item: ImageItem): item is LocalItem =>
      item.type === 'local' && files.includes(item.file);

    setImages((prev) =>
      prev.map((item) =>
        isTarget(item) ? { ...item, status: 'uploading' } : item,
      ),
    );

    let urlByFile = new Map<File, string>();
    try {
      ({ urlByFile } = await uploadImages(files));
    } catch {
      // 발급 요청 자체가 실패하면 넘긴 파일 전부를 실패로 둔다
    }

    // 업데이터는 순수해야 해서 미리보기 해제는 밖에서 한다.
    // 업로드 중에는 추가·삭제를 막아 두어 이 렌더의 images로 찾아도 대상이 같다.
    images
      .filter(isTarget)
      .filter((item) => urlByFile.has(item.file))
      .forEach((item) => URL.revokeObjectURL(item.previewUrl));

    setImages((prev) =>
      prev.map((item): ImageItem => {
        if (!isTarget(item)) return item;
        const url = urlByFile.get(item.file);
        return url ? { type: 'uploaded', url } : { ...item, status: 'failed' };
      }),
    );

    return urlByFile;
  };

  const handleImageRetry = async (index: number) => {
    const target = images[index];
    if (busyRef.current || target.type !== 'local') return;
    if (target.status !== 'failed') return;

    busyRef.current = true;
    await uploadFiles([target.file]);
    busyRef.current = false;
  };

  /** 아직 안 올라간 사진을 먼저 올리고, 모든 사진이 URL이 됐을 때만 편지를 보낸다 */
  const handleSubmit = async () => {
    // 확인 모달은 전송 중에도 떠 있어서 다시 누를 수 있다. 중복 전송을 막는다.
    if (busyRef.current) return;
    busyRef.current = true;

    const localFiles = images
      .filter((item): item is LocalItem => item.type === 'local')
      .map((item) => item.file);
    const urlByFile =
      localFiles.length > 0
        ? await uploadFiles(localFiles)
        : new Map<File, string>();

    const imageUrls = images.flatMap((item) => {
      const url =
        item.type === 'uploaded' ? item.url : urlByFile.get(item.file);
      return url ? [url] : [];
    });
    const failedCount = images.length - imageUrls.length;

    // 사진이 일부만 붙은 편지는 보내지 않는다. 실패한 칸에 재전송 버튼이 뜬다.
    if (failedCount > 0) {
      busyRef.current = false;
      trackEvent(USER_EVENT.FEEDBACK_SUBMIT_FAILED, {
        type: feedbackType,
        image_count: images.length,
        message: `사진 ${failedCount}장 업로드 실패`,
      });
      setOpenedModal(null);
      setSubmitError(
        `사진 ${failedCount}장을 올리지 못했어요. 실패한 사진을 다시 보내주세요.`,
      );
      return;
    }

    createFeedback(
      {
        type: feedbackType,
        content: content.trim(),
        images: imageUrls.length > 0 ? imageUrls : undefined,
      },
      {
        onSuccess: () => {
          trackEvent(USER_EVENT.FEEDBACK_SUBMITTED, {
            type: feedbackType,
            content_length: content.trim().length,
            image_count: images.length,
          });
          navigate('/feedback/complete', { replace: true });
        },
        // 이미지가 R2에 없거나(601-2) 길이 검증에 걸리면 조용히 막힌다.
        onError: (error) => {
          busyRef.current = false;
          trackEvent(USER_EVENT.FEEDBACK_SUBMIT_FAILED, {
            type: feedbackType,
            image_count: images.length,
            message: error instanceof Error ? error.message : 'unknown',
          });

          // 모달을 닫아 토스트가 보이게 한다. 작성한 내용과 사진은 그대로 남아 다시 시도할 수 있다.
          setOpenedModal(null);
          setSubmitError(getServerErrorMessage(error, SUBMIT_ERROR_FALLBACK));
        },
      },
    );
  };

  const cancelExit = () => setOpenedModal(null);

  /** 작성 화면까지 와서 보내지 않고 나간 경우. 퍼널에서 제일 큰 누수 지점이다 */
  const handleExitConfirm = () => {
    trackEvent(USER_EVENT.FEEDBACK_WRITE_ABANDONED, {
      type: feedbackType,
      content_length: content.trim().length,
      image_count: images.length,
    });
    navigate(-1);
  };

  return (
    <Styled.Container>
      <WebviewTopBar title='편지 작성' onBack={handleBack} />
      <Styled.Content>
        <Styled.Heading>
          <Styled.HeadingTop>
            <FeedbackTag
              label={meta.tagLabel}
              backgroundColor={meta.backgroundColor}
              color={meta.accentColor}
              Icon={meta.Icon}
            />
            <Styled.Title>{meta.title}</Styled.Title>
          </Styled.HeadingTop>
          <Styled.Description>{meta.description}</Styled.Description>
        </Styled.Heading>

        <Styled.ContentField>
          <Styled.TextArea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            maxLength={FEEDBACK_CONTENT_MAX_LENGTH}
            placeholder={FEEDBACK_CONTENT_PLACEHOLDER}
            aria-label='피드백 내용'
          />
          <Styled.CharCount>
            <Styled.CharCountValue $active={content.length > 0}>
              {content.length}
            </Styled.CharCountValue>
            /{FEEDBACK_CONTENT_MAX_LENGTH}
          </Styled.CharCount>
        </Styled.ContentField>

        {/* 업로드 중에 사진이 늘면 전송할 URL을 모으는 사이 목록이 바뀌므로 막는다 */}
        <Styled.AttachButton $disabled={isAttachFull || isBusy}>
          <Styled.AttachIconBox>
            <attachState.Icon width={36} height={28} aria-hidden />
          </Styled.AttachIconBox>
          <Styled.AttachLabel $variant={attachState.variant}>
            {attachState.label}
          </Styled.AttachLabel>
          <Styled.HiddenFileInput
            type='file'
            accept={ALLOWED_IMAGE_TYPES.join(',')}
            multiple
            disabled={isAttachFull || isBusy}
            onChange={handleImageChange}
          />
        </Styled.AttachButton>

        <FeedbackImageGrid
          srcs={images.map(getImageSrc)}
          statuses={images.map((item) =>
            item.type === 'local' ? item.status : undefined,
          )}
          onRemove={handleImageRemove}
          onRetry={handleImageRetry}
          disabled={isBusy}
        />
      </Styled.Content>

      <Styled.BottomArea>
        <Button
          onClick={() => setOpenedModal('save')}
          disabled={!canSubmit || isBusy}
        >
          저장하기
        </Button>
      </Styled.BottomArea>

      <ConfirmModal
        isOpen={openedModal === 'exit'}
        {...EXIT_MODAL}
        initialFocus='secondary'
        onClose={cancelExit}
        actions={[
          {
            label: '취소',
            variant: 'secondary',
            onClick: cancelExit,
          },
          { label: '삭제', variant: 'danger', onClick: handleExitConfirm },
        ]}
      />
      <ConfirmModal
        isOpen={openedModal === 'save'}
        {...SAVE_MODAL}
        onClose={() => setOpenedModal(null)}
        actions={[
          {
            label: '취소',
            variant: 'secondary',
            onClick: () => setOpenedModal(null),
          },
          { label: '확인', variant: 'primary', onClick: handleSubmit },
        ]}
      />

      <Toast
        isOpen={submitError !== null}
        onClose={() => setSubmitError(null)}
        message={submitError ?? ''}
      />
    </Styled.Container>
  );
};

export default FeedbackWritePage;
