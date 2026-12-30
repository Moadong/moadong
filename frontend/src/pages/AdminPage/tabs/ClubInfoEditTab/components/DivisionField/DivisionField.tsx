import { useId, useRef } from 'react';
import { ADMIN_EVENT } from '@/constants/eventName';
import useMixpanelTrack from '@/hooks/Mixpanel/useMixpanelTrack';
import EditField from '../mobile/EditField/EditField';
import * as Styled from './DivisionField.styles';

interface Props {
  value: string;
  savedDivision: string;
  isPending: boolean;
  onChange: (value: string) => void;
  mobile?: boolean;
}

// ClubDivision에서 허용하는 값만 선택하고, 기존의 다른 분류는 그대로 보존한다.
const CENTRAL = '중동';
const DIVISION_LABELS = new Map([
  [CENTRAL, '중앙동아리'],
  ['과동', '과동아리'],
]);

export default function DivisionField({
  value,
  savedDivision,
  isPending,
  onChange,
  mobile = false,
}: Props) {
  const radioRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const trackEvent = useMixpanelTrack();
  const content =
    value && value !== CENTRAL ? (
      <>
        <Styled.Current>{DIVISION_LABELS.get(value) ?? value}</Styled.Current>
        <Styled.Hint>
          기존 분류는 유지돼요. 변경하려면 운영자에게 문의해주세요.
        </Styled.Hint>
      </>
    ) : (
      <>
        <Styled.Row>
          <Styled.Option $selected={value === CENTRAL}>
            <input
              ref={radioRef}
              type='radio'
              name='division'
              value={CENTRAL}
              checked={value === CENTRAL}
              aria-describedby={value ? undefined : hintId}
              onChange={() => {
                trackEvent(ADMIN_EVENT.CLUB_TAG_SELECTED, {
                  tag_name: CENTRAL,
                  category: '분류',
                });
                onChange(CENTRAL);
              }}
            />
            {DIVISION_LABELS.get(CENTRAL)}
          </Styled.Option>
          {!savedDivision && value === CENTRAL && (
            <Styled.Cancel
              type='button'
              disabled={isPending}
              onClick={() => {
                onChange('');
                radioRef.current?.focus();
              }}
            >
              선택 취소
            </Styled.Cancel>
          )}
        </Styled.Row>
        {!value && (
          <Styled.Hint id={hintId}>최초 공개에 필요한 항목이에요.</Styled.Hint>
        )}
      </>
    );

  return (
    <div role='group' aria-label='분류'>
      {mobile ? (
        <EditField label='분류'>{content}</EditField>
      ) : (
        <Styled.Desktop>
          <Styled.Label>분류</Styled.Label>
          {content}
        </Styled.Desktop>
      )}
    </div>
  );
}
