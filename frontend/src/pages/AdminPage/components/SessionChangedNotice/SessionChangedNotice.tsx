export default function SessionChangedNotice() {
  return (
    <div role='alert'>
      계정이 변경됐어요. 다시 로그인해 주세요.{' '}
      <a href='/admin/login'>계정 다시 확인하기</a>
    </div>
  );
}
