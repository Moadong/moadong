import type { ReactNode } from 'react';
import Button from '@/components/common/Button/Button';
import * as Styled from './FixedBottomButtonArea.styles';

interface FixedBottomButtonAreaProps {
  onClick: () => void;
  disabled?: boolean;
  variant?: 'default' | 'save';
  children: ReactNode;
}

const FixedBottomButtonArea = ({
  onClick,
  disabled,
  variant,
  children,
}: FixedBottomButtonAreaProps) => (
  <Styled.ButtonArea $save={variant === 'save'}>
    <Button onClick={onClick} disabled={disabled}>
      {children}
    </Button>
  </Styled.ButtonArea>
);

export default FixedBottomButtonArea;
