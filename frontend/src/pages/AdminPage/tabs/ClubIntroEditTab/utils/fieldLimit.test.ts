import { fieldLimit } from './fieldLimit';

describe('소개 본문 입력 한도', () => {
  it.each([null, undefined, '', '가'.repeat(480)])(
    '저장된 글이 없거나 짧으면 기본 상한을 유지한다 (%#)',
    (saved) => {
      expect(fieldLimit(500, saved, saved)).toEqual({
        maxLength: 500,
        showMaxChar: true,
      });
    },
  );

  it('공백·개행·이모지를 포함한 기존 글과 같은 UTF-16 길이까지 교체할 수 있다', () => {
    const saved = '가'.repeat(497) + ' \n🙂';
    expect(fieldLimit(500, saved, '나'.repeat(501))).toEqual({
      maxLength: 501,
      showMaxChar: true,
    });
  });

  it('초안을 줄여도 저장 전까지는 삭제한 분량을 다시 입력할 수 있다', () => {
    expect(fieldLimit(500, '가'.repeat(600), '나'.repeat(480)).maxLength).toBe(
      600,
    );
  });

  it('축소 저장 중 한도를 넘긴 초안은 길이를 유지하고 줄일 분량을 알린다', () => {
    expect(fieldLimit(500, '가'.repeat(550), '나'.repeat(580))).toEqual({
      maxLength: 580,
      showMaxChar: false,
      isError: true,
      helperText: '580 / 550 · 30자 줄여주세요.',
    });
  });
});
