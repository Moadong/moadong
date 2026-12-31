import { useEffect, useRef } from 'react';
import { getStudentOAuthUrl } from '@/apis/studentAuth';
import { STORAGE_KEYS } from '@/constants/storageKeys';

export default function AppLoginPage() {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const query = new URLSearchParams(location.search);
    const provider = query.get('provider');
    const state = query.get('state');
    if (
      !state ||
      !/^[a-f0-9-]{36}$/.test(state) ||
      (provider !== 'google' && provider !== 'kakao' && provider !== 'apple')
    ) {
      location.replace('/');
      return;
    }
    sessionStorage.setItem(STORAGE_KEYS.STUDENT_APP_STATE, state);
    sessionStorage.setItem(STORAGE_KEYS.STUDENT_OAUTH_PROVIDER, provider);
    location.replace(getStudentOAuthUrl(provider));
  }, []);
  return <p>로그인 화면으로 이동하고 있어요.</p>;
}
