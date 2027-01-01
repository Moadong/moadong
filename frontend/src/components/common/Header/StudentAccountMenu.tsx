import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as Styled from './Header.styles';

export default function StudentAccountMenu({
  onLogout,
}: {
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <Styled.AccountArea ref={root}>
      <Styled.AuthButton
        type='button'
        ref={trigger}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        내 계정
      </Styled.AuthButton>
      {open && (
        <Styled.AccountActions>
          <button
            type='button'
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
          >
            로그아웃
          </button>
          <Link to='/account/delete'>회원 탈퇴</Link>
        </Styled.AccountActions>
      )}
    </Styled.AccountArea>
  );
}
