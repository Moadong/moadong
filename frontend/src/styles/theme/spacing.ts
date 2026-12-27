const space = {
  8: '8px',
  9: '9px',
  10: '10px',
  15: '15px',
  16: '16px',
  20: '20px',
} as const;

export const spacing = {
  field: {
    labelGap: space[8],
    contentGap: space[9],
    groupGap: space[16],
    horizontalInset: space[15],
  },
  section: {
    contentGap: space[16],
  },
  bottomAction: {
    paddingTop: space[10],
    paddingBottom: space[20],
  },
} as const;
