import { theme } from './index';

describe('간격과 모서리 반경', () => {
  it('기존 입력란과 하단 버튼 영역의 간격을 유지한다', () => {
    expect(theme).toMatchObject({
      spacing: {
        field: { contentGap: '9px', groupGap: '16px', horizontalInset: '15px' },
        section: { contentGap: '16px' },
        bottomAction: { paddingTop: '10px', paddingBottom: '20px' },
      },
    });
  });

  it('입력란, 기본 버튼, 하단 버튼의 반경을 구분한다', () => {
    expect(theme).toMatchObject({
      radius: { field: '8px', button: '10px', bottomAction: '14px' },
    });
  });
});
