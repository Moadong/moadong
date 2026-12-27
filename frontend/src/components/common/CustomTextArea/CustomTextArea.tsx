import { useId, useState } from 'react';
import ClearIcon from '@/assets/images/icons/dark_clear_button_icon.svg?react';
import clearButton from '@/assets/images/icons/input_clear_button_icon.svg';
import useAutoGrow from '@/hooks/useAutoGrow';
import * as Styled from './CustomTextArea.styles';

interface CustomTextAreaProps {
  placeholder?: string;
  width?: string;
  maxLength?: number;
  label?: string;
  showMaxChar?: boolean;
  showClearButton?: boolean;
  variant?: 'outlined' | 'filled' | 'semantic';
  readOnly?: boolean;
  disabled?: boolean;
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onClear?: () => void;
  isError?: boolean;
  helperText?: string;
}

const CustomTextArea = ({
  placeholder = '입력하세요',
  width = '100%',
  maxLength,
  label,
  showMaxChar = false,
  showClearButton = false,
  variant = 'outlined',
  disabled = false,
  readOnly = false,
  value = '',
  onChange,
  onClear,
  isError,
  helperText,
}: CustomTextAreaProps) => {
  const id = useId();
  const [focusWithin, setFocusWithin] = useState(false);
  const semantic = variant === 'semantic';
  const textAreaRef = useAutoGrow(disabled && !semantic ? '' : value);
  const showCount = showMaxChar && maxLength !== undefined;

  if (semantic) {
    const canClear =
      showClearButton && onClear && value && !disabled && !readOnly;
    const description = [
      helperText && id + '-helper',
      showCount && id + '-count',
    ]
      .filter(Boolean)
      .join(' ');
    return (
      <Styled.SemanticContainer $width={width}>
        {(label || showCount) && (
          <Styled.Header>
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
          {readOnly && !disabled && (
            <Styled.ReadOnly>읽기 전용</Styled.ReadOnly>
          )}
        </Styled.Control>
        {helperText && (
          <Styled.Message id={id + '-helper'} $error={isError}>
            {helperText}
          </Styled.Message>
        )}
      </Styled.SemanticContainer>
    );
  }

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const inputValue = e.target.value;
    if (maxLength !== undefined && inputValue.length > maxLength) {
      return;
    }
    onChange?.(e);
  };

  const handleClear = () => {
    if (!disabled && onClear) {
      onClear();
    }
  };

  return (
    <Styled.TextAreaContainer $width={width}>
      {label && <Styled.Label>{label}</Styled.Label>}
      <Styled.TextAreaWrapper>
        <Styled.TextArea
          ref={textAreaRef}
          onChange={handleChange}
          placeholder={placeholder}
          maxLength={maxLength}
          disabled={disabled}
          readOnly={readOnly}
          $hasError={isError}
          value={value}
          $variant={variant}
        />
        {showClearButton && !disabled && !readOnly && (
          <Styled.ClearButton type='button' onClick={handleClear}>
            <img src={clearButton} alt='삭제' />
          </Styled.ClearButton>
        )}
      </Styled.TextAreaWrapper>
      {showCount && (
        <Styled.CharCount>
          {value.length}/{maxLength}
        </Styled.CharCount>
      )}
      {isError && helperText && (
        <Styled.HelperText>{helperText}</Styled.HelperText>
      )}
    </Styled.TextAreaContainer>
  );
};

export default CustomTextArea;
