import { useId, useState } from 'react';
import ClearIcon from '@/assets/images/icons/dark_clear_button_icon.svg?react';
import useAutoGrow from '@/hooks/useAutoGrow';
import type { SemanticTextAreaProps } from './CustomTextArea';
import * as Styled from './CustomTextArea.styles';

const SemanticTextArea = ({
  name,
  autoGrowMode,
  placeholder = '입력하세요',
  width = '100%',
  maxLength,
  label,
  showMaxChar = false,
  showClearButton = false,
  disabled = false,
  readOnly = false,
  value = '',
  onChange,
  onClear,
  isError,
  helperText,
}: SemanticTextAreaProps) => {
  const id = useId();
  const [focusWithin, setFocusWithin] = useState(false);
  const textAreaRef = useAutoGrow(value, autoGrowMode);
  const showCount = showMaxChar && maxLength !== undefined;

  const canClear =
    showClearButton && onClear && value && !disabled && !readOnly;
  const description = [helperText && id + '-helper', showCount && id + '-count']
    .filter(Boolean)
    .join(' ');
  return (
    <Styled.SemanticContainer $width={width}>
      {(label || showCount) && (
        <Styled.Header $hasLabel={Boolean(label)}>
          {label && (
            <Styled.SemanticLabel htmlFor={id}>{label}</Styled.SemanticLabel>
          )}
          {showCount && (
            <Styled.Count id={id + '-count'}>
              {value.length} / {maxLength}
            </Styled.Count>
          )}
        </Styled.Header>
      )}
      <Styled.Control
        onFocus={() => setFocusWithin(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setFocusWithin(false);
          }
        }}
        $disabled={disabled}
        $readOnly={readOnly}
        $error={isError}
      >
        <Styled.Multiline
          id={id}
          name={name}
          ref={textAreaRef}
          aria-invalid={isError || undefined}
          aria-describedby={description || undefined}
          value={value}
          onChange={onChange}
          maxLength={maxLength}
          disabled={disabled}
          readOnly={readOnly}
          placeholder={placeholder}
          rows={2}
        />
        {canClear && focusWithin && (
          <Styled.ClearAction
            type='button'
            aria-label={label ? label + ' 지우기' : '지우기'}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              textAreaRef.current?.focus();
              onClear();
            }}
          >
            <ClearIcon aria-hidden='true' />
          </Styled.ClearAction>
        )}
        {readOnly && !disabled && <Styled.ReadOnly>읽기 전용</Styled.ReadOnly>}
      </Styled.Control>
      {helperText && (
        <Styled.Message id={id + '-helper'} $error={isError}>
          {helperText}
        </Styled.Message>
      )}
    </Styled.SemanticContainer>
  );
};

export default SemanticTextArea;
