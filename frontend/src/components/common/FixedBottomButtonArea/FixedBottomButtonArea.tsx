import type { ReactNode, Ref } from 'react';
import Button from '@/components/common/Button/Button';
import * as Styled from './FixedBottomButtonArea.styles';

interface FixedBottomButtonAreaProps {
  ref?: Ref<HTMLDivElement>;
  onClick: () => void;
  disabled?: boolean;
  variant?: Styled.ButtonAreaVariant;
  children: ReactNode;
}

const FixedBottomButtonArea = ({
  ref,
  onClick,
  disabled,
  variant,
  children,
}: FixedBottomButtonAreaProps) => (
  <Styled.ButtonArea ref={ref} $variant={variant}>
    <Button onClick={onClick} disabled={disabled}>
      {children}
    </Button>
  </Styled.ButtonArea>
);

export default FixedBottomButtonArea;
