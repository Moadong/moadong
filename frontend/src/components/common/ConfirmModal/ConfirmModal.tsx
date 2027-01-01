import { useEffect, useId, useRef } from 'react';
import ModalCheckIcon from '@/assets/images/icons/modal_check.svg?react';
import ModalWarningIcon from '@/assets/images/icons/modal_warning.svg?react';
import Modal from '@/components/common/Modal/Modal';
import * as Styled from './ConfirmModal.styles';

export interface ConfirmModalAction {
  label: string;
  variant: 'primary' | 'secondary' | 'danger';
  onClick: () => void;
}

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description: string;
  actions: ConfirmModalAction[];
  /** 열릴 때 해당 역할의 첫 버튼에만 초점을 둔다. 기본값은 모달 컨테이너다. */
  initialFocus?: Exclude<ConfirmModalAction['variant'], 'danger'>;
  variant?: 'warning' | 'check';
}

const ConfirmModal = ({
  isOpen,
  onClose,
  title,
  description,
  actions,
  initialFocus,
  variant = 'warning',
}: ConfirmModalProps) => {
  const id = useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;
  const initialButton = useRef<HTMLButtonElement>(null);
  const focusIndex = actions.findIndex(
    (action) => action.variant !== 'danger' && action.variant === initialFocus,
  );
  const hasDanger = actions.some((action) => action.variant === 'danger');

  // 하위 Modal이 복귀할 요소를 기록한 다음, 열릴 때만 초점을 옮긴다.
  useEffect(() => {
    if (isOpen) initialButton.current?.focus({ preventScroll: true });
  }, [isOpen]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} closeOnBackdrop={false}>
      <Styled.Dialog
        role='dialog'
        aria-modal='true'
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <Styled.Body>
          {variant === 'check' ? (
            <ModalCheckIcon width={24} height={24} aria-hidden />
          ) : (
            <ModalWarningIcon width={24} height={24} aria-hidden />
          )}
          <Styled.Title id={titleId}>{title}</Styled.Title>
          <Styled.Description id={descriptionId}>
            {description}
          </Styled.Description>
        </Styled.Body>
        <Styled.Footer $hasDanger={hasDanger}>
          {actions.map((action, index) => (
            <Styled.FooterButton
              key={action.label}
              ref={index === focusIndex ? initialButton : undefined}
              type='button'
              $variant={action.variant}
              onClick={action.onClick}
            >
              {action.label}
            </Styled.FooterButton>
          ))}
        </Styled.Footer>
      </Styled.Dialog>
    </Modal>
  );
};

export default ConfirmModal;
