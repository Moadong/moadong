import { useId, useState } from 'react';
import clearButton from '@/assets/images/icons/input_clear_button_icon.svg';
import { getInputFieldHelperId } from './getInputFieldHelperId';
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
  const helperId = getInputFieldHelperId(id);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);

  const isSemantic = variant === 'semantic';

  // 기존 화면에서는 읽기 전용이어도 보조 버튼을 쓸 수 있어 새 스타일에서만 숨긴다.
  const canUseActionButton = !disabled && !(isSemantic && readOnly);
  const showToggle = canUseActionButton && type === 'password';
  const showClear =
    canUseActionButton &&
    type === 'text' &&
    showClearButton &&
    (!isSemantic || Boolean(value && onClear));
  const getButtonVariant = () => {
    if (showToggle) return 'password';
    if (showClear) return 'text';
    return 'none';
  };
  const fieldName = ariaLabel || label;
  const toggleText = isPasswordVisible ? '숨기기' : '보기';
  const showHelper = Boolean(
    helperText && (isSemantic || isError || isSuccess),
  );
  const showCount = showMaxChar && maxLength !== undefined;
  const description = [showHelper && helperId, showCount && id + '-count']
    .filter(Boolean)
    .join(' ');

  // 저장 실패로 입력이 다시 활성화돼도 비밀번호가 노출되지 않도록 표시 상태를 초기화한다.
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
      $semantic={isSemantic}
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
          $variant={getButtonVariant()}
        />
        {showClear && (
          <Styled.ClearButton type='button' onClick={clearInput}>
            <img src={clearButton} alt='삭제' />
          </Styled.ClearButton>
        )}
        {showToggle && (
          <Styled.ToggleButton
            aria-label={fieldName ? fieldName + ' ' + toggleText : undefined}
            type='button'
            onClick={() => setIsPasswordVisible((visible) => !visible)}
          >
            {toggleText}
          </Styled.ToggleButton>
        )}
        {isSemantic && readOnly && !disabled && (
          <Styled.ReadOnlyText>읽기 전용</Styled.ReadOnlyText>
        )}
      </Styled.InputWrapper>
      {showHelper && (
        <Styled.HelperText id={helperId} $isError={isError}>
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
