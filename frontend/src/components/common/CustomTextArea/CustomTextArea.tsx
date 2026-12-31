import clearButton from '@/assets/images/icons/input_clear_button_icon.svg';
import useAutoGrow, { type AutoGrowMode } from '@/hooks/useAutoGrow';
import * as Styled from './CustomTextArea.styles';
import SemanticTextArea from './SemanticTextArea';

interface BaseTextAreaProps {
  name?: string;
  placeholder?: string;
  width?: string;
  maxLength?: number;
  label?: string;
  showMaxChar?: boolean;
  showClearButton?: boolean;
  readOnly?: boolean;
  disabled?: boolean;
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  onClear?: () => void;
  isError?: boolean;
  helperText?: string;
}

interface LegacyTextAreaProps extends BaseTextAreaProps {
  variant?: 'outlined' | 'filled';
  autoGrowMode?: never;
}

export interface SemanticTextAreaProps extends BaseTextAreaProps {
  variant: 'semantic';
  autoGrowMode?: AutoGrowMode;
}

export type CustomTextAreaProps = LegacyTextAreaProps | SemanticTextAreaProps;

const LegacyTextArea = ({
  name,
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
}: LegacyTextAreaProps) => {
  const textAreaRef = useAutoGrow(disabled ? '' : value);
  const showCount = showMaxChar && maxLength !== undefined;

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
          name={name}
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

const CustomTextArea = (props: CustomTextAreaProps) =>
  props.variant === 'semantic' ? (
    <SemanticTextArea {...props} />
  ) : (
    <LegacyTextArea {...props} />
  );

export default CustomTextArea;
