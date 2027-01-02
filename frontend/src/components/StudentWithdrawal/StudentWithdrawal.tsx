import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  canWithdrawInApp,
  inStudentApp,
  requestAppWithdrawal,
} from '@/apis/auth/appSession';
import {
  getStudentWithdrawalUrl,
  verifyStudentWithdrawal,
  WithdrawalAccountMismatch,
  withdrawStudent,
  type OAuthProvider,
  type WithdrawalVerification,
} from '@/apis/studentAuth';
import SocialLoginButton from '@/components/SocialLoginButton/SocialLoginButton';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { HttpError } from '@/errors';
import isInAppWebView from '@/utils/isInAppWebView';
import * as Styled from './StudentWithdrawal.styles';

// StudentWithdrawalService.verifyWeb에서 발급하는 proof의 유효시간과 맞춘다.
const CONFIRM_TIMEOUT_MINUTES = 3;
const CONFIRM_TIMEOUT_MS = CONFIRM_TIMEOUT_MINUTES * 60 * 1000;

const providers = [
  ['kakao', '카카오'],
  ['google', '구글'],
  ['apple', 'Apple'],
] as const;

const expiredMessage = '인증 시간이 지났어요. 계정을 다시 확인해 주세요.';

function withdrawalError(error: unknown, deleting = false) {
  if (error instanceof WithdrawalAccountMismatch) {
    return '현재 로그인한 계정과 다른 계정이에요. 로그인한 계정으로 다시 확인해 주세요.';
  }
  if (error instanceof HttpError && error.status === 401) {
    return deleting
      ? expiredMessage
      : '가입한 계정을 찾을 수 없거나 인증이 만료됐어요. 가입할 때 사용한 계정으로 다시 확인해 주세요.';
  }
  if (error instanceof HttpError && error.status === 502) {
    return '소셜 계정 연결을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
  return deleting
    ? '탈퇴 결과를 확인하지 못했어요. 잠시 후 계정을 다시 확인해 주세요.'
    : '계정을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.';
}

async function verifyCallback() {
  const params = new URLSearchParams(window.location.search);
  const state = sessionStorage.getItem(STORAGE_KEYS.STUDENT_WITHDRAWAL_STATE);
  sessionStorage.removeItem(STORAGE_KEYS.STUDENT_WITHDRAWAL_STATE);
  window.history.replaceState(
    window.history.state,
    '',
    window.location.pathname,
  );
  const code = params.get('code');
  const provider = providers.find(([id]) =>
    state?.startsWith(`withdrawal:${id}:`),
  )?.[0];
  if (
    !provider ||
    params.has('error') ||
    !code ||
    state !== params.get('state')
  ) {
    return null;
  }
  return verifyStudentWithdrawal(provider, code);
}

type Step =
  | { phase: 'start'; error?: string }
  | { phase: 'verifying' }
  | { phase: 'confirm' | 'deleting'; account: WithdrawalVerification }
  | { phase: 'done' };

function WebWithdrawal({ callback }: { callback: boolean }) {
  const started = useRef(false);
  const [step, setStep] = useState<Step>({
    phase: callback ? 'verifying' : 'start',
  });

  useEffect(() => {
    if (!callback || started.current) return;
    started.current = true;
    verifyCallback()
      .then((account) =>
        setStep(
          account
            ? { phase: 'confirm', account }
            : {
                phase: 'start',
                error:
                  '인증을 취소했거나 요청이 만료됐어요. 다시 확인해 주세요.',
              },
        ),
      )
      .catch((reason) =>
        setStep({ phase: 'start', error: withdrawalError(reason) }),
      );
  }, [callback]);

  useEffect(() => {
    if (step.phase !== 'confirm') return;
    const timer = window.setTimeout(() => {
      setStep({ phase: 'start', error: expiredMessage });
    }, CONFIRM_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [step.phase]);

  function verify(provider: OAuthProvider) {
    try {
      window.location.assign(getStudentWithdrawalUrl(provider));
    } catch {
      setStep({
        phase: 'start',
        error: '계정 확인을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.',
      });
    }
  }

  async function confirm() {
    if (step.phase !== 'confirm') return;
    setStep({ phase: 'deleting', account: step.account });
    try {
      await withdrawStudent(step.account);
      setStep({ phase: 'done' });
    } catch (reason) {
      setStep({ phase: 'start', error: withdrawalError(reason, true) });
    }
  }

  if (step.phase === 'done') {
    return <h1 role='status'>회원 탈퇴가 완료됐어요</h1>;
  }

  const deleting = step.phase === 'deleting';
  return (
    <>
      <Guidance />
      {step.phase === 'verifying' && (
        <p role='status'>계정을 확인하고 있어요.</p>
      )}
      {(step.phase === 'confirm' || step.phase === 'deleting') && (
        <Styled.Actions>
          <h2 data-clarity-mask='true'>
            {step.account.nickname}님의 계정을 삭제할까요?
          </h2>
          <p>
            본인 계정이 맞는지 확인하고 {CONFIRM_TIMEOUT_MINUTES}분 안에 탈퇴를
            확정해 주세요.
          </p>
          <Styled.DeleteButton disabled={deleting} onClick={confirm}>
            {deleting ? '탈퇴 처리 중…' : '회원 탈퇴 확정'}
          </Styled.DeleteButton>
          <Styled.CancelButton
            disabled={deleting}
            onClick={() => setStep({ phase: 'start' })}
          >
            취소
          </Styled.CancelButton>
        </Styled.Actions>
      )}
      {step.phase === 'start' && (
        <Styled.Actions>
          {step.error && <Styled.Error role='alert'>{step.error}</Styled.Error>}
          <h2>가입할 때 사용한 계정을 확인해 주세요</h2>
          <p>
            앱 없이도 탈퇴할 수 있어요. 계정 확인 후 마지막으로 탈퇴 여부를
            물어볼게요.
          </p>
          {providers.map(([id, name]) => (
            <SocialLoginButton
              key={id}
              provider={id}
              label={`${name}로 계정 확인`}
              onClick={() => verify(id)}
            />
          ))}
        </Styled.Actions>
      )}
    </>
  );
}

function Guidance() {
  return (
    <>
      <section>
        <h1>모아동 회원 탈퇴</h1>
        <p>탈퇴하면 학생 계정이 바로 삭제돼요. 복구할 수 없어요.</p>
      </section>
      <Styled.Details>
        <h2>함께 삭제되는 정보</h2>
        <ul>
          <li>프로필과 소셜 로그인 연결 정보</li>
          <li>기기 등록 정보와 동아리 알림 구독</li>
          <li>우체통에 보낸 편지와 답장, 첨부 이미지, 공용 편지 읽음 기록</li>
        </ul>
        <p>이미지 삭제와 기기 알림 해제는 시간이 조금 걸릴 수 있어요.</p>
        <h2>탈퇴 후에도 남는 정보</h2>
        <p>
          동아리에 별도로 제출한 지원서와 동아리 관리자 계정은 삭제되지 않아요.
        </p>
      </Styled.Details>
    </>
  );
}

function AppWithdrawal() {
  const [failed, setFailed] = useState(false);
  function start() {
    try {
      requestAppWithdrawal();
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return (
    <>
      <Guidance />
      {canWithdrawInApp() ? (
        <Styled.Actions>
          <p>
            다음 단계에서 탈퇴를 확인하고 가입할 때 사용한 소셜 계정으로 본인
            인증을 진행해 주세요.
          </p>
          {failed && (
            <Styled.Error role='alert'>
              앱에서 요청을 처리하지 못했어요. 다시 시도해 주세요.
            </Styled.Error>
          )}
          <Styled.DeleteButton onClick={start}>회원 탈퇴</Styled.DeleteButton>
        </Styled.Actions>
      ) : (
        <p>
          앱을 최신 버전으로 업데이트한 뒤 다시 시도해 주세요. 모아동 웹사이트의
          ‘개인정보 처리방침’에서 ‘회원 탈퇴’를 선택해도 돼요.
        </p>
      )}
    </>
  );
}

export default function StudentWithdrawal({
  callback = false,
}: {
  callback?: boolean;
}) {
  const app = inStudentApp() || isInAppWebView() || canWithdrawInApp();
  return (
    <Styled.Page>
      <title>회원 탈퇴 | 모아동</title>
      {app ? <AppWithdrawal /> : <WebWithdrawal callback={callback} />}
      <Link to='/' replace>
        홈으로 돌아가기
      </Link>
    </Styled.Page>
  );
}
