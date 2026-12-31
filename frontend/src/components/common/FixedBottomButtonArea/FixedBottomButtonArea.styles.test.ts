import { FIXED_BOTTOM_BUTTON_AREA_HEIGHT } from './FixedBottomButtonArea.styles';

jest.mock('@/styles/theme/spacing', () => ({
  spacing: { bottomAction: { paddingTop: '12px', paddingBottom: '24px' } },
}));

it('하단 여백 토큰이 바뀌면 안전 영역을 제외한 고정 영역 높이도 바뀐다', () => {
  expect(FIXED_BOTTOM_BUTTON_AREA_HEIGHT).toBe(12 + 50 + 24);
});
