import { useState } from 'react';
import ClearButtonIcon from '@/assets/images/icons/dark_clear_button_icon.svg?react';
import useAutoGrow from '@/hooks/useAutoGrow';
import ClearButton from '@/pages/AdminPage/components/ClearButton';
import * as Styled from './ClearableTextArea.styles';

interface ClearableTextAreaProps {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  id?: string;
  describedBy?: string;
  clearLabel?: string;
  placeholder?: string;
  maxLength?: number;
  rows?: number;
  size?: 'default' | 'large';
  disabled?: boolean;
}

const ClearableTextArea = ({
  id,
  describedBy,
  clearLabel,
  value,
  onChange,
  onClear,
  placeholder,
  maxLength,
  rows = 1,
  size = 'default',
  disabled = false,
}: ClearableTextAreaProps) => {
  const [isFocused, setIsFocused] = useState(false);
  const textareaRef = useAutoGrow(value);

  const handleClear = () => {
    onChange('');
    onClear?.();
    textareaRef.current?.focus();
  };

  return (
    <Styled.Row
      onFocus={() => setIsFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setIsFocused(false);
      }}
    >
      <Styled.Textarea
        ref={textareaRef}
        id={id}
        aria-describedby={describedBy}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        rows={rows}
        $size={size}
        disabled={disabled}
      />
      {!disabled && isFocused && value.length > 0 && (
        <ClearButton
          type='button'
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleClear}
          aria-label={clearLabel ?? '지우기'}
        >
          <ClearButtonIcon />
        </ClearButton>
      )}
    </Styled.Row>
  );
};

export default ClearableTextArea;
