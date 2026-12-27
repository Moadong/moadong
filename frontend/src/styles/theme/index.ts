import { colors } from './colors';
import { semanticColors } from './semanticColors';
import { transitions } from './transitions';
import { typography } from './typography';

export const theme = {
  colors,
  semanticColors,
  typography,
  transitions,
} as const;

export type Theme = typeof theme;
