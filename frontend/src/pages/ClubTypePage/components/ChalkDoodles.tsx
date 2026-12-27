import { ReactNode } from 'react';
import { CHALKBOARD } from '../constants/clubTypeColors';

/**
 * 칠판에 분필로 끄적인 동아리 낙서. 모든 선에 pathLength=1을 줘서
 * 스타일 쪽에서 stroke-dashoffset 한 번으로 "그려지는" 등장을 만든다.
 */
export interface Doodle {
  id: string;
  /** 칠판 기준 위치(%)와 크기(px), 회전(deg) */
  top: number;
  left: number;
  size: number;
  rotate: number;
  color: string;
  shapes: ReactNode;
}

const L = { pathLength: 1 } as const;

export const DOODLES: Doodle[] = [
  {
    id: 'ball',
    top: 5,
    left: 6,
    size: 52,
    rotate: -8,
    color: CHALKBOARD.chalk,
    shapes: (
      <>
        <circle cx='24' cy='24' r='19' {...L} />
        <path d='M24 16 L31 21 L28 30 L20 30 L17 21 Z' {...L} />
        <path
          d='M24 16 V6 M31 21 L41 18 M28 30 L33 39 M20 30 L15 39 M17 21 L7 18'
          {...L}
        />
      </>
    ),
  },
  {
    id: 'notes',
    top: 4,
    left: 40,
    size: 44,
    rotate: 6,
    color: CHALKBOARD.chalkPink,
    shapes: (
      <>
        <path d='M17 34 V11 L37 7 V30' {...L} />
        <path d='M17 16 L37 12' {...L} />
        <ellipse cx='13' cy='35' rx='5' ry='4' {...L} />
        <ellipse cx='33' cy='31' rx='5' ry='4' {...L} />
      </>
    ),
  },
  {
    id: 'trophy',
    top: 5,
    left: 74,
    size: 50,
    rotate: 10,
    color: CHALKBOARD.chalkYellow,
    shapes: (
      <>
        <path
          d='M15 7 H33 V17 C 33 24, 29 28, 24 28 C 19 28, 15 24, 15 17 Z'
          {...L}
        />
        <path
          d='M15 10 H9 C 9 17, 12 20, 16 21 M33 10 H39 C 39 17, 36 20, 32 21'
          {...L}
        />
        <path d='M24 28 V35 M16 41 H32 M18 35 H30 V41' {...L} />
      </>
    ),
  },
  {
    id: 'bulb',
    top: 20,
    left: 64,
    size: 42,
    rotate: -10,
    color: CHALKBOARD.chalkYellow,
    shapes: (
      <>
        <path
          d='M19 32 C 19 27, 12 24, 12 17 C 12 10, 18 6, 24 6 C 30 6, 36 10, 36 17 C 36 24, 29 27, 29 32 Z'
          {...L}
        />
        <path d='M19 36 H29 M20 40 H28' {...L} />
        <path d='M7 5 L10 8 M41 5 L38 8 M24 0 V3' {...L} />
      </>
    ),
  },
  {
    id: 'books',
    top: 33,
    left: 80,
    size: 48,
    rotate: 6,
    color: CHALKBOARD.chalkBlue,
    shapes: (
      <>
        <rect x='8' y='32' width='32' height='8' rx='1' {...L} />
        <rect x='11' y='23' width='28' height='9' rx='1' {...L} />
        <rect x='6' y='14' width='30' height='9' rx='1' {...L} />
        <path d='M12 14 V23 M33 23 V32' {...L} />
      </>
    ),
  },
  {
    id: 'heart',
    top: 52,
    left: 82,
    size: 40,
    rotate: -8,
    color: CHALKBOARD.chalkPink,
    shapes: (
      <path
        d='M24 40 C 10 30, 5 22, 8 15 C 11 8, 20 8, 24 15 C 28 8, 37 8, 40 15 C 43 22, 38 30, 24 40 Z'
        {...L}
      />
    ),
  },
  {
    id: 'camera',
    top: 67,
    left: 78,
    size: 48,
    rotate: 10,
    color: CHALKBOARD.chalk,
    shapes: (
      <>
        <rect x='6' y='15' width='36' height='24' rx='4' {...L} />
        <path d='M16 15 L19 10 H29 L32 15' {...L} />
        <circle cx='24' cy='27' r='7' {...L} />
        <circle cx='36' cy='20' r='1' {...L} />
      </>
    ),
  },
  {
    id: 'sparkle',
    top: 63,
    left: 8,
    size: 28,
    rotate: 0,
    color: CHALKBOARD.chalkBlue,
    shapes: (
      <path
        d='M24 6 C 25 18, 30 23, 42 24 C 30 25, 25 30, 24 42 C 23 30, 18 25, 6 24 C 18 23, 23 18, 24 6 Z'
        {...L}
      />
    ),
  },
];
