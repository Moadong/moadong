import type { ReactNode, Ref } from 'react';
import Button from '@/components/common/Button/Button';
import * as Styled from './FixedBottomButtonArea.styles';

interface FixedBottomButtonAreaProps {
  ref?: Ref<HTMLDivElement>;
  onClick: () => void;
  disabled?: boolean;
  variant?: 'default' | 'save';
  children: ReactNode;
}

const FixedBottomButtonArea = ({
  ref,
  onClick,
  disabled,
  variant,
  children,
}: FixedBottomButtonAreaProps) => (
  <Styled.ButtonArea ref={ref} $save={variant === 'save'}>
    <Button onClick={onClick} disabled={disabled}>
      {children}
    </Button>
  </Styled.ButtonArea>
);

export default FixedBottomButtonArea;
