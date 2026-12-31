import { theme } from './index';

const TEXT_MIN_CONTRAST = 4.5;
const NON_TEXT_MIN_CONTRAST = 3;

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe('semanticColors', () => {
  const { fg, bg, stroke } = theme.semanticColors;

  it('Figma Light의 16개 역할에 대응한다', () => {
    expect(theme.semanticColors).toMatchObject({
      fg: {
        neutral: '#111111',
        neutralSecondary: '#4B4B4B',
        neutralSubtle: '#6B6B6B',
        placeholder: '#6B6B6B',
        critical: '#B42318',
        onDark: '#FFFFFF',
      },
      bg: {
        brand: '#FF7543',
        brandHover: '#FF5414',
        default: '#FFFFFF',
        neutralSubtle: '#F5F5F5',
        neutralSolid: '#3A3A3A',
      },
      stroke: {
        brand: '#F45113',
        neutralSubtle: '#DCDCDC',
        neutral: '#898989',
        focus: '#3A3A3A',
        critical: '#B42318',
      },
    });
  });

  it.each([
    ['브랜드 기본 글자', fg.neutral, bg.brand, TEXT_MIN_CONTRAST],
    ['브랜드 호버 글자', fg.neutral, bg.brandHover, TEXT_MIN_CONTRAST],
    ['버튼 경계', stroke.brand, bg.default, NON_TEXT_MIN_CONTRAST],
    [
      '카드 위 버튼 경계',
      stroke.brand,
      bg.neutralSubtle,
      NON_TEXT_MIN_CONTRAST,
    ],
    ['카드 위 포커스', stroke.focus, bg.neutralSubtle, NON_TEXT_MIN_CONTRAST],
    ['본문', fg.neutral, bg.default, TEXT_MIN_CONTRAST],
    ['보조 동작', fg.neutralSecondary, bg.default, TEXT_MIN_CONTRAST],
    ['도움말', fg.neutralSubtle, bg.default, TEXT_MIN_CONTRAST],
    ['정책 안내', fg.neutralSubtle, bg.neutralSubtle, TEXT_MIN_CONTRAST],
    ['자리표시자', fg.placeholder, bg.default, TEXT_MIN_CONTRAST],
    ['오류 설명', fg.critical, bg.default, TEXT_MIN_CONTRAST],
    ['버튼 문구', fg.onDark, bg.neutralSolid, TEXT_MIN_CONTRAST],
    ['기본 테두리', stroke.neutral, bg.default, NON_TEXT_MIN_CONTRAST],
    ['포커스 링', stroke.focus, bg.default, NON_TEXT_MIN_CONTRAST],
    ['오류 테두리', stroke.critical, bg.default, NON_TEXT_MIN_CONTRAST],
  ] as const)('%s의 명도 대비를 보장한다', (_, color, background, minimum) => {
    const a = luminance(color);
    const b = luminance(background);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    expect(ratio).toBeGreaterThanOrEqual(minimum);
  });
});
