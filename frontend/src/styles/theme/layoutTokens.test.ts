import { theme } from './index';

describe('간격과 모서리 반경', () => {
  it('라벨 간격과 하단 안내 간격을 독립적으로 관리한다', () => {
    expect(theme).toMatchObject({
      spacing: {
        field: {
          labelGap: '8px',
          contentGap: '9px',
          groupGap: '16px',
          horizontalInset: '15px',
        },
        section: { contentGap: '16px' },
        bottomAction: { paddingTop: '10px', paddingBottom: '20px' },
      },
    });
  });

  it('입력란, 기본 버튼, 하단 버튼의 반경을 구분한다', () => {
    expect(theme).toMatchObject({
      radius: {
        field: '8px',
        button: '10px',
        bottomAction: '14px',
        mobileSave: '10px',
      },
    });
  });
});
