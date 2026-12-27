import { useId, useState } from 'react';
import clearButton from '@/assets/images/icons/input_clear_button_icon.svg';
import * as Styled from './InputField.styles';

interface CustomInputProps {
  variant?: 'legacy' | 'semantic';
  placeholder?: string;
  width?: string;
  maxLength?: number;
  type?: 'text' | 'password';
  label?: string;
  /** 화면에 label을 그리지 않을 때 입력칸의 접근 가능한 이름 */
  ariaLabel?: string;
  showClearButton?: boolean;
  showMaxChar?: boolean;
  disabled?: boolean;
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onClear?: () => void;
  isError?: boolean;
  helperText?: string;
  readOnly?: boolean;
  isSuccess?: boolean;
}

const InputField = ({
  variant = 'legacy',
  placeholder = '입력하세요',
  width = '100%',
  maxLength,
  type = 'text',
  label,
  ariaLabel,
  showClearButton = true,
  showMaxChar = false,
  disabled = false,
  value = '',
  onChange,
  onClear,
  isError,
  helperText,
  readOnly = false,
  isSuccess,
}: CustomInputProps) => {
  const id = useId();
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);

  const semantic = variant === 'semantic';

  const canAct = !disabled && !(semantic && readOnly);
  const showToggle = canAct && type === 'password';
  const showClear =
    canAct &&
    type === 'text' &&
    showClearButton &&
    (!semantic || Boolean(value && onClear));
  const showHelper = Boolean(helperText && (semantic || isError || isSuccess));
  const showCount = showMaxChar && maxLength !== undefined;
  const description = [showHelper && id + '-helper', showCount && id + '-count']
    .filter(Boolean)
    .join(' ');

  if (!showToggle && isPasswordVisible) {
    setIsPasswordVisible(false);
  }

  const clearInput = () => {
    if (!disabled && onClear) {
      onClear();
    }
  };

  return (
    <Styled.Container
      $width={width}
      $semantic={semantic}
      $disabled={disabled}
      $readOnly={readOnly}
      $error={isError}
    >
      {label && <Styled.Label htmlFor={id}>{label}</Styled.Label>}
      <Styled.InputWrapper>
        <Styled.Input
          id={id}
          aria-label={ariaLabel}
          aria-invalid={isError || undefined}
          aria-describedby={description || undefined}
          type={type === 'password' && !isPasswordVisible ? 'password' : 'text'}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          maxLength={maxLength}
          disabled={disabled}
          $hasError={isError}
          $isSuccess={isSuccess}
          readOnly={readOnly}
          $variant={showToggle ? 'password' : showClear ? 'text' : 'none'}
        />
        {showClear && (
          <Styled.ClearButton type='button' onClick={clearInput}>
            <img src={clearButton} alt='삭제' />
          </Styled.ClearButton>
        )}
        {showToggle && (
          <Styled.ToggleButton
            type='button'
            onClick={() => setIsPasswordVisible((visible) => !visible)}
          >
            {isPasswordVisible ? '숨기기' : '보기'}
          </Styled.ToggleButton>
        )}
        {semantic && readOnly && !disabled && (
          <Styled.ReadOnlyText>읽기 전용</Styled.ReadOnlyText>
        )}
      </Styled.InputWrapper>
      {showHelper && (
        <Styled.HelperText id={id + '-helper'} $isError={isError}>
          {helperText}
        </Styled.HelperText>
      )}
      {showCount && (
        <Styled.CharCount id={id + '-count'}>
          {value.length}/{maxLength}
        </Styled.CharCount>
      )}
    </Styled.Container>
  );
};

export default InputField;
