import React, { useRef, useState } from 'react';
import clearButtonIcon from '@/assets/images/icons/dark_clear_button_icon.svg';
import searchButtonIcon from '@/assets/images/icons/search_button_icon.svg';
import * as Styled from '@/components/common/SearchField/SearchField.styles';

interface SearchFieldProps {
  inputRef?: React.RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  /** 호출부에서 제어 값과 필요한 검색 상태를 초기화한다. */
  onClear?: () => void;
  iconMode?: 'submit' | 'decorative';
  appearance?: 'pill' | 'card';
  placeholder?: string;
  ariaLabel?: string;
  autoBlur?: boolean;
}

const SearchField = ({
  inputRef: externalInputRef,
  value,
  onChange,
  onSubmit,
  onClear,
  iconMode = 'submit',
  appearance = 'pill',
  placeholder = '검색어를 입력하세요',
  ariaLabel = '검색 입력창',
  autoBlur = true,
}: SearchFieldProps) => {
  const [isFocused, setIsFocused] = useState(false);
  const internalInputRef = useRef<HTMLInputElement>(null);
  const inputRef = externalInputRef ?? internalInputRef;

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSubmit?.();
    if (autoBlur) inputRef.current?.blur();
  };

  return (
    <Styled.SearchBoxContainer
      as={iconMode === 'decorative' ? 'div' : 'form'}
      $isFocused={isFocused}
      $card={appearance === 'card'}
      onSubmit={iconMode === 'submit' ? handleSubmit : undefined}
    >
      <Styled.SearchInputStyles
        ref={inputRef}
        type='text'
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        aria-label={ariaLabel}
      />
      {onClear && value.length > 0 && (
        <Styled.ClearButton
          type='button'
          aria-label='검색어 지우기'
          onClick={() => {
            onClear();
            inputRef.current?.focus({ preventScroll: true });
          }}
        >
          <img src={clearButtonIcon} alt='' />
        </Styled.ClearButton>
      )}
      {iconMode === 'decorative' ? (
        <Styled.SearchIcon aria-hidden='true' />
      ) : (
        <Styled.SearchButton
          type='submit'
          $isFocused={isFocused}
          aria-label='검색'
        >
          <img src={searchButtonIcon} alt='Search Button' />
        </Styled.SearchButton>
      )}
    </Styled.SearchBoxContainer>
  );
};

export default SearchField;
