import { useRef, useState, type ReactNode } from 'react';
import { addDays, format, setYear } from 'date-fns';
import { ko } from 'date-fns/locale';
import ClubConflictDialog from '@/components/common/ClubConflictDialog/ClubConflictDialog';
import ClubSessionDialog from '@/components/common/ClubSessionDialog/ClubSessionDialog';
import InputField from '@/components/common/InputField/InputField';
import Modal from '@/components/common/Modal/Modal';
import RotationNotice from '@/components/common/RotationNotice/RotationNotice';
import ToggleButton from '@/components/common/ToggleButton/ToggleButton';
import {
  FAR_FUTURE_YEAR,
  RECRUIT_PERIOD_CHANGE_DAYS_MAX,
} from '@/constants/adminFieldLimits';
import { ADMIN_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import { useUpdateClubDescription } from '@/hooks/Queries/useClub';
import useClubSaveGuard from '@/hooks/useClubSaveGuard';
import { ClubDetail } from '@/types/club';
import {
  Period,
  periodChanges,
  periodLabel,
  readPeriod,
  RecruitmentDetail,
  samePeriod,
  validVersion,
} from '@/utils/recruitmentEdit';
import * as Styled from './RecruitmentPeriodModal.styles';

const formatPreview = (date: Date) => format(date, 'M월 d일', { locale: ko });

const formatShort = (date: Date | null) =>
  date ? format(date, 'MM.dd', { locale: ko }) : '?';

interface RecruitmentPeriodModalProps {
  isOpen: boolean;
  isAdminVerified: boolean;
  onClose: () => void;
  clubDetail: ClubDetail;
  onSuccess: () => void;
}

const RecruitmentPeriodModal = (props: RecruitmentPeriodModalProps) =>
  props.isOpen ? <PeriodEditor key={props.clubDetail.id} {...props} /> : null;

type Proposal = {
  period: Period;
  actionType: 'earlyClose' | 'extend' | 'switchToAlways' | 'exitAlways';
  days: number | null;
};

function PeriodEditor({
  isAdminVerified = false,
  onClose,
  clubDetail,
  onSuccess,
}: RecruitmentPeriodModalProps) {
  // 기간 연장의 기준은 모달을 연 시점에 고정한다.
  const [base, setBase] = useState<RecruitmentDetail>(clubDetail);
  const guard = useClubSaveGuard(base.id, isAdminVerified);
  const [retry, setRetry] = useState<Proposal | null>(null);
  const [conflict, setConflict] = useState<'open' | 'dismissed' | null>(null);
  const pending = useRef(false);
  const [earlyCloseDays, setEarlyCloseDays] = useState('');
  const [extendDays, setExtendDays] = useState('');
  const [switchToAlways, setSwitchToAlways] = useState(false);

  const trackEvent = useMixpanelTrack();
  const { mutate: updateClubDescription, isPending } =
    useUpdateClubDescription();

  const isAlways = base.recruitmentStatus === 'ALWAYS';
  const current = readPeriod(base);
  const { start: currentStart, end: currentEnd } = current;

  const today = new Date();
  const earlyCloseNum = parseInt(earlyCloseDays, 10);
  const extendNum = parseInt(extendDays, 10);

  // 조기 마감일이 지금 마감일보다 늦으면 "조기 마감"이라는 이름으로 기간이 늘어난다.
  // 상시 모집은 마감일이 먼 미래라 해당 없다.
  const isEarlyCloseTooLate =
    !isAlways &&
    !!currentEnd &&
    earlyCloseNum > 0 &&
    addDays(today, earlyCloseNum) >= currentEnd;
  const validEarlyClose =
    earlyCloseDays !== '' && earlyCloseNum > 0 && !isEarlyCloseTooLate;
  const validExtend = extendDays !== '' && extendNum > 0 && !!currentEnd;

  const isExitingAlways = isAlways && switchToAlways;
  const canSubmit =
    (retry ||
      validEarlyClose ||
      validExtend ||
      (!isAlways && switchToAlways) ||
      isExitingAlways) &&
    !isPending;

  const earlyClosePreview = validEarlyClose
    ? addDays(today, earlyCloseNum)
    : null;
  const extendPreview =
    validExtend && currentEnd ? addDays(currentEnd, extendNum) : null;

  // 일수 없이 상시 모집을 해제하면 바로 마감한다. 시작일이 이미 지났으면 시작일 대신 오늘로 마감해
  // 과거 날짜가 마감일로 저장되지 않게 한다.
  const exitAlwaysEnd =
    currentStart && currentStart > today ? currentStart : today;
  const exitAlwaysDefaultDate =
    isExitingAlways && !validEarlyClose ? exitAlwaysEnd : null;

  const validateDaysInput = (value: string): boolean => {
    if (value === '') return true;
    if (!/^\d+$/.test(value)) return false;
    if (parseInt(value, 10) > RECRUIT_PERIOD_CHANGE_DAYS_MAX) return false;
    return true;
  };

  const handleEarlyCloseDaysChange = (value: string) => {
    if (!validateDaysInput(value)) return;
    setEarlyCloseDays(value);
    if (isAlways) {
      setSwitchToAlways(value !== '');
    } else {
      setExtendDays('');
      setSwitchToAlways(false);
    }
  };

  const handleExtendDaysChange = (value: string) => {
    if (!validateDaysInput(value)) return;
    setExtendDays(value);
    setEarlyCloseDays('');
    setSwitchToAlways(false);
  };

  const handleToggleAlways = () => {
    setSwitchToAlways((prev) => {
      const next = !prev;
      if (!isAlways && next) {
        setEarlyCloseDays('');
        setExtendDays('');
      }
      return next;
    });
  };

  const handleClose = () => {
    if (!pending.current) onClose();
  };

  function save(proposal: Proposal) {
    if (!guard.current() || pending.current || isPending) return;
    if (!validVersion(base.version)) {
      alert('모집 정보를 다시 조회해주세요.');
      return;
    }
    const { period, actionType, days } = proposal;
    if (!period.start || !period.end || period.start > period.end) {
      alert('모집 시작일과 종료일을 확인해주세요.');
      return;
    }
    pending.current = true;
    updateClubDescription(
      {
        expectedClubId: base.id,
        version: base.version,
        changes: periodChanges(period),
      },
      {
        onSuccess: ({ kind, club }) => {
          pending.current = false;
          if (!guard.current()) return;
          if (kind === 'conflict') {
            const latest = readPeriod(club);
            if (samePeriod(latest, period)) {
              alert('이미 같은 모집 기간으로 저장됐어요.');
              onClose();
              return;
            }
            setBase(club);
            setRetry(proposal);
            setConflict(samePeriod(current, latest) ? null : 'open');
            return;
          }
          trackEvent(ADMIN_EVENT.RECRUITMENT_PERIOD_CHANGED, {
            club_id: base.id,
            action_type: actionType,
            days,
            previous_status: base.recruitmentStatus,
          });
          onClose();
          onSuccess();
        },
        onError: (error) => {
          pending.current = false;
          if (guard.handleError(error, alert)) return;
          alert('모집 기간 변경에 실패했어요. 다시 시도해주세요.');
        },
      },
    );
  }

  const handleConfirm = () => {
    if (conflict) return setConflict('open');
    if (retry) return save(retry);
    let newEnd: Date;
    let actionType: Proposal['actionType'];
    let days: number | null = null;

    if (isExitingAlways) {
      actionType = 'exitAlways';
      if (validEarlyClose) {
        newEnd = addDays(today, earlyCloseNum);
        days = earlyCloseNum;
      } else {
        newEnd = exitAlwaysEnd;
      }
    } else if (!isAlways && switchToAlways) {
      actionType = 'switchToAlways';
      newEnd = setYear(currentStart ?? today, FAR_FUTURE_YEAR);
    } else if (validEarlyClose) {
      actionType = 'earlyClose';
      days = earlyCloseNum;
      newEnd = addDays(today, earlyCloseNum);
    } else if (validExtend && currentEnd) {
      actionType = 'extend';
      days = extendNum;
      newEnd = addDays(currentEnd, extendNum);
    } else {
      return;
    }

    save({ period: { start: currentStart, end: newEnd }, actionType, days });
  };

  // 권한 재조회가 실패하거나 충돌 선택 중이어도 토큰 확인부터 재시도한다.
  // 안내가 화면을 교체하는 동안 초안과 충돌 제안은 PeriodEditor에 유지한다.
  const withRotationNotice = (content: ReactNode) => (
    <RotationNotice>{content}</RotationNotice>
  );

  if (!isAdminVerified || guard.isLocked)
    return withRotationNotice(<ClubSessionDialog resume={guard.resume} />);
  if (conflict === 'open' && retry) {
    return withRotationNotice(
      <ClubConflictDialog
        label='모집 기간'
        latest={periodLabel(current)}
        mine={periodLabel(retry.period)}
        close={() => setConflict('dismissed')}
        choose={(choice) => {
          if (choice === 'latest') onClose();
          else setConflict(null);
        }}
      />,
    );
  }

  const currentPeriodText = isAlways
    ? '상시 모집 중'
    : `${formatShort(currentStart)} ~ ${formatShort(currentEnd)}`;

  const earlyCloseDisabled = !isAlways && switchToAlways;

  const getEarlyClosePreviewText = () => {
    if (earlyClosePreview) return `→ ${formatPreview(earlyClosePreview)} 마감`;
    if (isEarlyCloseTooLate && currentEnd)
      return `→ ${formatPreview(currentEnd)} 전이어야 해요`;
    return '→ 날짜 미리보기';
  };

  const editor = (
    <Modal isOpen onClose={handleClose}>
      <Styled.Dialog
        role='dialog'
        aria-modal='true'
        aria-label='모집 기간 변경'
      >
        <Styled.Body>
          <Styled.Title>모집 기간 변경</Styled.Title>
          <Styled.PeriodDescription>
            현재 모집 기간: {currentPeriodText}
          </Styled.PeriodDescription>

          <Styled.Divider />

          {retry ? (
            <Styled.PeriodDescription role='status'>
              다른 관리자가 먼저 저장했어요. 아래 기간을 적용하려면 확인을
              눌러주세요.
              <br />
              {periodLabel(retry.period)}
            </Styled.PeriodDescription>
          ) : (
            <Styled.FieldsContainer>
              <Styled.FieldGroup>
                <Styled.FieldLabel>조기 마감</Styled.FieldLabel>
                <Styled.InputRow>
                  <Styled.InputFieldWrapper>
                    <InputField
                      width='100%'
                      showClearButton={false}
                      placeholder='0'
                      ariaLabel='조기 마감 일수'
                      value={earlyCloseDays}
                      onChange={(e) =>
                        handleEarlyCloseDaysChange(e.target.value)
                      }
                      disabled={isPending || earlyCloseDisabled}
                    />
                  </Styled.InputFieldWrapper>
                  <Styled.InputSuffix>일 뒤 마감</Styled.InputSuffix>
                  {/* 확인이 꺼진 이유(마감일 이후)가 이 문구로만 드러나서 스크린 리더에도 바뀔 때 읽힌다 */}
                  <Styled.Preview
                    $empty={!earlyClosePreview}
                    $error={isEarlyCloseTooLate}
                    aria-live='polite'
                  >
                    {getEarlyClosePreviewText()}
                  </Styled.Preview>
                </Styled.InputRow>
              </Styled.FieldGroup>

              {!isAlways && (
                <Styled.FieldGroup>
                  <Styled.FieldLabel>기간 연장</Styled.FieldLabel>
                  <Styled.InputRow>
                    <Styled.InputFieldWrapper>
                      <InputField
                        width='100%'
                        showClearButton={false}
                        placeholder='0'
                        ariaLabel='기간 연장 일수'
                        value={extendDays}
                        onChange={(e) => handleExtendDaysChange(e.target.value)}
                        disabled={isPending || switchToAlways}
                      />
                    </Styled.InputFieldWrapper>
                    <Styled.InputSuffix>일 연장</Styled.InputSuffix>
                    <Styled.Preview $empty={!extendPreview}>
                      {extendPreview
                        ? `→ ${formatPreview(extendPreview)}까지 연장`
                        : '→ 날짜 미리보기'}
                    </Styled.Preview>
                  </Styled.InputRow>
                </Styled.FieldGroup>
              )}

              <Styled.AlwaysToggleWrapper>
                <ToggleButton
                  disabled={isPending}
                  active={switchToAlways}
                  aria-pressed={switchToAlways}
                  onClick={handleToggleAlways}
                >
                  {isAlways ? '상시 모집 해제' : '상시 모집으로 전환'}
                </ToggleButton>
                {isAlways &&
                  switchToAlways &&
                  !validEarlyClose &&
                  exitAlwaysDefaultDate && (
                    <Styled.AlwaysToggleHint>
                      일수 미입력 시 {formatPreview(exitAlwaysDefaultDate)}{' '}
                      기준으로 마감 설정
                    </Styled.AlwaysToggleHint>
                  )}
              </Styled.AlwaysToggleWrapper>
            </Styled.FieldsContainer>
          )}
        </Styled.Body>

        <Styled.Footer>
          <Styled.FooterButton
            type='button'
            disabled={isPending}
            onClick={handleClose}
          >
            취소
          </Styled.FooterButton>
          <Styled.FooterButton
            type='button'
            $emphasized
            disabled={!canSubmit}
            onClick={handleConfirm}
          >
            확인
          </Styled.FooterButton>
        </Styled.Footer>
      </Styled.Dialog>
    </Modal>
  );
  return withRotationNotice(editor);
}

export default RecruitmentPeriodModal;
