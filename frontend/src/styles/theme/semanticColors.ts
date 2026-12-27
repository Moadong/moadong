import { colors } from './colors';

// Figma Semantic / Light. Figma의 Gray/850은 웹 팔레트의 gray[900]에 해당한다.
export const semanticColors = {
  fg: {
    neutral: colors.base.black,
    neutralSecondary: colors.gray[800],
    neutralSubtle: colors.gray[750],
    placeholder: colors.gray[750],
    critical: colors.red[700],
    onDark: colors.base.white,
  },
  bg: {
    brand: colors.primary[800],
    brandHover: colors.primary[900],
    default: colors.base.white,
    neutralSubtle: colors.gray[100],
    neutralSolid: colors.gray[900],
  },
  stroke: {
    brand: colors.primary[950],
    neutralSubtle: colors.gray[400],
    neutral: colors.gray[650],
    focus: colors.gray[900],
    critical: colors.red[700],
  },
} as const;
