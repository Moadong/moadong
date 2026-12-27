const radii = {
  8: '8px',
  10: '10px',
  14: '14px',
} as const;

export const radius = {
  field: radii[8],
  button: radii[10],
  bottomAction: radii[14],
  mobileSave: radii[10],
} as const;
