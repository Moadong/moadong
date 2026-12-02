import { ReactNode } from 'react';
import { ANIMAL_CHALK as C } from '../clubTypeColors';
import { ClubTypeId } from '../clubTypeData';
import { CLOSET_ITEM_IDS, ClosetItemId } from '../useClubTypeCloset';
import * as Styled from './ClubTypeItems.styles';

const star = (outer: number, inner: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? outer : inner;
    const rad = ((i * 36 - 90) * Math.PI) / 180;
    return `${(r * Math.cos(rad)).toFixed(2)} ${(r * Math.sin(rad)).toFixed(2)}`;
  }).join(' L');

/** 꾸미기 아이템 그림. (0, 0)을 가운데로 두고 그려서 동물마다 자리만 옮겨 얹는다 */
const ITEM_SHAPES: Record<ClosetItemId, ReactNode> = {
  // 크로스백 몸통. 끈은 동물마다 어깨 위치가 달라 ClubTypeItems에서 따로 긋는다
  bag: (
    <>
      <rect x='-10' y='-7' width='20' height='15' rx='4' fill={C.violet} />
      <path
        d='M-10 -2 C -10 -6, -8 -7, -5 -7 H5 C 8 -7, 10 -6, 10 -2 V1 C 4 4, -4 4, -10 1 Z'
        fill={C.violetDark}
      />
      <circle cx='0' cy='2' r='1.8' fill={C.goldLight} />
    </>
  ),
  // 리본 꼬리가 달린 둥근 배지
  badge: (
    <>
      <path d='M-5 4 L-8 15 L-4.5 13 L-2 16 L0 6 Z' fill={C.red} />
      <path d='M5 4 L8 15 L4.5 13 L2 16 L0 6 Z' fill={C.blue} />
      <circle r='8' fill={C.yellow} />
      <circle r='5.6' fill={C.goldLight} />
      <path d={`M${star(4, 1.7)} Z`} fill={C.orange} />
    </>
  ),
  // 학사모: 머리에 쓰는 몸통, 납작한 판, 노란 술
  cap: (
    <>
      <path d='M-11 -2 V5 C -6 9, 6 9, 11 5 V-2 Z' fill={C.ink} />
      <path
        d='M-24 -4 L0 -13 L24 -4 L0 5 Z'
        fill={C.ink}
        stroke={C.grayLight}
        strokeWidth='1.2'
      />
      <path d='M0 -4 L17 -1 V8' stroke={C.yellow} strokeWidth='1.6' />
      <path d='M15 8 H19 L20 14 H14 Z' fill={C.yellow} />
      <circle cx='0' cy='-4' r='1.8' fill={C.yellow} />
    </>
  ),
};

interface Anchor {
  x: number;
  y: number;
  scale?: number;
  rotate?: number;
}

/**
 * 동물마다 아이템을 얹는 자리. 얼굴(눈·코·입)을 가리지 않게 고른다.
 * 학사모는 머리 위, 배지는 가슴이나 배, 가방은 몸 옆에 두고 끈을 어깨(strap)에 건다.
 */
const ANCHORS: Record<
  ClubTypeId,
  Record<'cap' | 'badge', Anchor> & { bag: Anchor & { strap: Anchor } }
> = {
  운동: {
    cap: { x: 80, y: 30, rotate: -6 },
    badge: { x: 90, y: 129, scale: 0.75 },
    bag: { x: 46, y: 130, scale: 0.9, strap: { x: 62, y: 108 } },
  },
  공연: {
    cap: { x: 80, y: 33, scale: 0.55, rotate: 8 },
    badge: { x: 85, y: 104, scale: 0.6 },
    bag: { x: 98, y: 121, scale: 0.75, strap: { x: 85, y: 80 } },
  },
  학술: {
    cap: { x: 80, y: 28, scale: 0.8 },
    badge: { x: 64, y: 118, scale: 0.7 },
    bag: { x: 50, y: 124, scale: 0.85, strap: { x: 64, y: 76 } },
  },
  봉사: {
    cap: { x: 80, y: 22, scale: 0.9 },
    badge: { x: 70, y: 108, scale: 0.75 },
    bag: { x: 113, y: 126, scale: 0.85, strap: { x: 104, y: 70 } },
  },
  취미교양: {
    cap: { x: 80, y: 32, scale: 0.9 },
    badge: { x: 104, y: 98, scale: 0.65 },
    bag: { x: 52, y: 120, scale: 0.85, strap: { x: 60, y: 90 } },
  },
};

interface ClubTypeItemsProps {
  animal: ClubTypeId;
  items: ClosetItemId[];
}

/** 동물 그림과 같은 160×160 좌표계에 얹는 아이템 층. ClubTypeAnimal의 svg 안에서 그린다 */
const ClubTypeItems = ({ animal, items }: ClubTypeItemsProps) => (
  <>
    {CLOSET_ITEM_IDS.filter((id) => items.includes(id)).map((id) => {
      const anchor = ANCHORS[animal][id];
      const { x, y, scale = 1, rotate = 0 } = anchor;
      const strap = 'strap' in anchor ? anchor.strap : undefined;
      return (
        <Styled.Item key={id}>
          {strap && (
            <path
              d={`M${x} ${y - 6 * scale} L${strap.x} ${strap.y}`}
              stroke={C.violetDark}
              strokeWidth='2'
            />
          )}
          <g
            transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}
          >
            {ITEM_SHAPES[id]}
          </g>
        </Styled.Item>
      );
    })}
  </>
);

/** 꾸미기 칸에 넣는 아이템 단독 그림. 가방은 끈 대신 손잡이를 단다 */
const ICON_VIEWBOX: Record<ClosetItemId, string> = {
  bag: '-15 -17 30 30',
  badge: '-12 -10 24 27',
  cap: '-25 -20 50 40',
};

export const ClubTypeItemIcon = ({
  id,
  size,
}: {
  id: ClosetItemId;
  size: number;
}) => (
  <svg viewBox={ICON_VIEWBOX[id]} width={size} height={size} aria-hidden>
    <g strokeLinecap='round' strokeLinejoin='round' fill='none'>
      {id === 'bag' && (
        <path
          d='M-6 -7 C -6 -14, 6 -14, 6 -7'
          stroke={C.violetDark}
          strokeWidth='2'
        />
      )}
      {ITEM_SHAPES[id]}
    </g>
  </svg>
);

export default ClubTypeItems;
