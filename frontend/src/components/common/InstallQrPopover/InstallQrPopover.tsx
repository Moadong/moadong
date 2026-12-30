// PC에서 폰으로 찍을 앱 설치 QR 카드를 버튼에 붙여 띄운다 (토스 홈 앱 다운로드와 같은 방식)
import {
  lazy,
  ReactNode,
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import * as Styled from './InstallQrPopover.styles';

// 헤더가 모든 방문자에게 뜨므로 카드는 처음 열 때 받는다
const InstallQrCard = lazy(() => import('./InstallQrCard'));

interface TriggerProps {
  'aria-expanded': boolean;
  'aria-controls': string | undefined;
  onClick: () => void;
}

interface InstallQrPopoverProps {
  /** 여는 버튼. 넘겨받은 props를 버튼에 그대로 펼친다 */
  renderTrigger: (props: TriggerProps) => ReactNode;
  /** 닫혀 있던 카드를 열 때 호출 (트래킹용) */
  onOpen: () => void;
  /** 아래가 잘리는 자리에서는 카드를 버튼 위로 연다 */
  openUpward?: boolean;
  /** 카드를 버튼 가운데에 맞출지, 오른쪽 끝에 맞출지 */
  align?: 'center' | 'right';
}

const InstallQrPopover = ({
  renderTrigger,
  onOpen,
  openUpward = false,
  align = 'center',
}: InstallQrPopoverProps) => {
  const [open, setOpen] = useState(false);
  // 닫히는 애니메이션이 보이도록 한 번 열린 뒤에는 카드를 마운트해 둔다
  const [hasOpened, setHasOpened] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const cardId = useId();

  /** 카드 안에 포커스가 있으면 카드와 함께 사라지므로 여는 버튼으로 돌려준다 */
  const closeAndRestoreFocus = () => {
    const root = rootRef.current;
    if (root?.contains(document.activeElement)) {
      root.querySelector<HTMLElement>('[aria-expanded]')?.focus();
    }
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeAndRestoreFocus();
    };
    // 스크롤하면 흐려지는 영역(소개 첫 화면) 안에서는 카드도 같이 비쳐 보인다.
    // 쓰는 곳마다 동작이 갈리지 않게 헤더를 포함해 모두 스크롤하면 닫는다
    const closeOnScroll = () => setOpen(false);
    document.addEventListener('mousedown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('scroll', closeOnScroll, { passive: true });
    return () => {
      document.removeEventListener('mousedown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('scroll', closeOnScroll);
    };
  }, [open]);

  return (
    <Styled.Anchor ref={rootRef}>
      {renderTrigger({
        'aria-expanded': open,
        'aria-controls': open ? cardId : undefined,
        onClick: () => {
          if (!open) onOpen();
          setHasOpened(true);
          setOpen((prev) => !prev);
        },
      })}
      {hasOpened && (
        <Suspense fallback={null}>
          <InstallQrCard
            id={cardId}
            open={open}
            onClose={closeAndRestoreFocus}
            openUpward={openUpward}
            align={align}
          />
        </Suspense>
      )}
    </Styled.Anchor>
  );
};

export default InstallQrPopover;
