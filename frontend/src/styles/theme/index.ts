import { colors } from './colors';
import { radius } from './radius';
import { semanticColors } from './semanticColors';
import { spacing } from './spacing';
import { transitions } from './transitions';
import { typography } from './typography';

export const theme = {
  colors,
  radius,
  semanticColors,
  spacing,
  typography,
  transitions,
} as const;

export type Theme = typeof theme;
