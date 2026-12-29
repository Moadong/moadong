import { useId, useLayoutEffect, useRef, useState } from 'react';
import selectIcon from '@/assets/images/icons/selectArrow.svg';
import {
  DropDownWrapper,
  OptionItem,
  OptionList,
} from '@/components/common/CustomDropDown/CustomDropDown.styles';
import { DropdownTrigger } from './AwardEditor.styles';

interface KeyboardSelectProps<T extends string> {
  label: string;
  width: number;
  options: readonly { value: T; label: string }[];
  value: T;
  onSelect: (value: T) => void;
}

export default function KeyboardSelect<T extends string>({
  label,
  width,
  options,
  value,
  onSelect,
}: KeyboardSelectProps<T>) {
  const id = useId();
  const [active, setActive] = useState<number | null>(null);
  const activeOption = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    activeOption.current?.scrollIntoView?.({
      block: 'nearest',
      inline: 'nearest',
    });
  }, [active]);

  const selected = options.findIndex((o) => o.value === value);
  const choose = (index: number) => {
    onSelect(options[index].value);
    setActive(null);
  };

  return (
    <DropDownWrapper style={{ width }}>
      <DropdownTrigger
        role='combobox'
        tabIndex={0}
        aria-label={label}
        aria-expanded={active !== null}
        aria-controls={active !== null ? id : undefined}
        aria-activedescendant={active !== null ? id + '-' + active : undefined}
        onClick={(e) => {
          e.currentTarget.focus();
          setActive(active === null ? selected : null);
        }}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          switch (e.key) {
            case 'Enter':
            case ' ':
              if (active === null) setActive(selected);
              else choose(active);
              break;
            case 'ArrowDown':
              setActive(Math.min((active ?? selected) + 1, options.length - 1));
              break;
            case 'ArrowUp':
              setActive(Math.max((active ?? selected) - 1, 0));
              break;
            case 'Home':
              setActive(0);
              break;
            case 'End':
              setActive(options.length - 1);
              break;
            case 'Escape':
              setActive(null);
              break;
            default:
              return;
          }
          e.preventDefault();
        }}
      >
        <span>{options[selected].label}</span>
        <img src={selectIcon} alt='' />
      </DropdownTrigger>
      {active !== null && (
        <OptionList
          id={id}
          role='listbox'
          aria-label={label}
          onMouseDown={(e) => e.preventDefault()}
        >
          {options.map((option, index) => (
            <OptionItem
              key={option.value}
              ref={active === index ? activeOption : undefined}
              role='option'
              id={id + '-' + index}
              aria-selected={active === index}
              $isSelected={active === index}
              onClick={() => choose(index)}
            >
              {option.label}
            </OptionItem>
          ))}
        </OptionList>
      )}
    </DropDownWrapper>
  );
}
