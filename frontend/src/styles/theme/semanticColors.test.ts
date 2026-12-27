import { theme } from './index';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe('Semantic Color B', () => {
  const { fg, bg, stroke } = theme.semanticColors;

  it('Figma Light의 13개 역할에 대응한다', () => {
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
        default: '#FFFFFF',
        neutralSubtle: '#F5F5F5',
        neutralSolid: '#3A3A3A',
      },
      stroke: {
        neutralSubtle: '#DCDCDC',
        neutral: '#898989',
        focus: '#3A3A3A',
        critical: '#B42318',
      },
    });
  });

  it.each([
    ['본문', fg.neutral, bg.default, 4.5],
    ['보조 동작', fg.neutralSecondary, bg.default, 4.5],
    ['도움말', fg.neutralSubtle, bg.default, 4.5],
    ['정책 안내', fg.neutralSubtle, bg.neutralSubtle, 4.5],
    ['자리표시자', fg.placeholder, bg.default, 4.5],
    ['오류 설명', fg.critical, bg.default, 4.5],
    ['버튼 문구', fg.onDark, bg.neutralSolid, 4.5],
    ['기본 테두리', stroke.neutral, bg.default, 3],
    ['포커스 링', stroke.focus, bg.default, 3],
    ['오류 테두리', stroke.critical, bg.default, 3],
  ] as const)('%s의 명도 대비를 보장한다', (_, color, background, minimum) => {
    const a = luminance(color);
    const b = luminance(background);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    expect(ratio).toBeGreaterThanOrEqual(minimum);
  });
});
