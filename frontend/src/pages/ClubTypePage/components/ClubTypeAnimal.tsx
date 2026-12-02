import { ReactNode, useId } from 'react';
import { ANIMAL_CHALK as C } from '../clubTypeColors';
import { ClubTypeId } from '../clubTypeData';
import { ClosetItemId } from '../useClubTypeCloset';
import * as Styled from './ClubTypeAnimal.styles';
import ClubTypeItems from './ClubTypeItems';

const Eye = ({ cx, cy, r = 4 }: { cx: number; cy: number; r?: number }) => (
  <>
    <circle cx={cx} cy={cy} r={r} fill={C.ink} />
    <circle cx={cx + r * 0.35} cy={cy - r * 0.4} r={r * 0.32} fill={C.white} />
  </>
);

/** 바깥 원·금색 고리·파란 눈·검은 점 순서로 겹친 공작 꼬리깃 무늬 */
const Eyespot = ({ x, y, s }: { x: number; y: number; s: number }) => (
  <>
    <ellipse cx={x} cy={y} rx={9 * s} ry={11 * s} fill={C.green} />
    <ellipse cx={x} cy={y} rx={6 * s} ry={7.5 * s} fill={C.eyespotGold} />
    <ellipse cx={x} cy={y + 0.5} rx={3.8 * s} ry={4.8 * s} fill={C.blue} />
    <circle cx={x} cy={y + 1} r={1.6 * s} fill={C.ink} />
  </>
);

const polar = (deg: number, r: number) => {
  const rad = (deg * Math.PI) / 180;
  return { x: 80 + r * Math.cos(rad), y: 108 - r * Math.sin(rad) };
};
const OUTER_FEATHERS = [168, 148, 128, 108, 90, 72, 52, 32, 12].map((d) =>
  polar(d, 62),
);
const INNER_FEATHERS = [156, 130, 104, 76, 50, 24].map((d) => polar(d, 40));

/** 결과 캐릭터 5종. viewBox 0 0 160 160 기준, 뒤에 있는 면부터 그린다 */
const SHAPES: Record<ClubTypeId, ReactNode> = {
  // 골든 리트리버: 늘어진 귀, 크림색 주둥이, 내민 혀
  운동: (
    <>
      <path
        d='M54 104 C 50 120, 62 138, 80 140 C 98 138, 110 120, 106 104 Z'
        fill={C.gold}
      />
      <path
        d='M68 118 L66 128 M76 122 L75 134 M86 122 L87 134 M94 118 L96 128'
        stroke={C.cream}
        strokeWidth='2'
      />
      <path
        d='M44 52 C 26 56, 18 92, 30 112 C 38 120, 50 112, 52 98 C 54 82, 54 64, 44 52 Z'
        fill={C.goldDark}
      />
      <path
        d='M116 52 C 134 56, 142 92, 130 112 C 122 120, 110 112, 108 98 C 106 82, 106 64, 116 52 Z'
        fill={C.goldDark}
      />
      <path
        d='M80 34 C 56 34, 44 50, 46 72 C 47 86, 52 96, 60 104 C 66 110, 72 116, 80 116 C 88 116, 94 110, 100 104 C 108 96, 113 86, 114 72 C 116 50, 104 34, 80 34 Z'
        fill={C.gold}
      />
      <ellipse
        cx='80'
        cy='50'
        rx='18'
        ry='10'
        fill={C.goldLight}
        opacity='0.75'
      />
      <path
        d='M50 80 L46 87 M53 89 L49 95 M110 80 L114 87 M107 89 L111 95'
        stroke={C.goldDark}
        strokeWidth='2'
      />
      <path
        d='M80 76 C 66 76, 60 88, 62 98 C 64 108, 72 114, 80 114 C 88 114, 96 108, 98 98 C 100 88, 94 76, 80 76 Z'
        fill={C.cream}
      />
      <path d='M74 104 C 74 117, 86 117, 86 104 Z' fill={C.tongue} />
      <path d='M80 106 V112' stroke={C.pink} strokeWidth='1.5' />
      <path
        d='M80 95 V101 M70 102 C 74 106, 78 104, 80 101 C 82 104, 86 106, 90 102'
        stroke={C.ink}
        strokeWidth='2.2'
      />
      <path
        d='M72 86 C 72 81, 88 81, 88 86 C 88 92, 83 95, 80 95 C 77 95, 72 92, 72 86 Z'
        fill={C.ink}
      />
      <ellipse cx='76' cy='85' rx='2.4' ry='1.2' fill={C.white} />
      <path
        d='M59 58 C 62 55, 69 55, 72 58 M88 58 C 91 55, 98 55, 101 58'
        stroke={C.goldDark}
        strokeWidth='2.4'
      />
      <Eye cx={66} cy={66} r={4.5} />
      <Eye cx={94} cy={66} r={4.5} />
    </>
  ),
  // 공작: 눈 무늬 꼬리깃을 부채처럼 펼친 정면
  공연: (
    <>
      <path
        d='M80 116 L14 104 C 16 34, 144 34, 146 104 Z'
        fill={C.green}
        opacity='0.35'
      />
      {OUTER_FEATHERS.map(({ x, y }) => (
        <path
          key={`l${x}`}
          d={`M80 108 L${x} ${y}`}
          stroke={C.teal}
          strokeWidth='1.4'
        />
      ))}
      {OUTER_FEATHERS.map(({ x, y }) => (
        <Eyespot key={`o${x}`} x={x} y={y} s={1} />
      ))}
      {INNER_FEATHERS.map(({ x, y }) => (
        <Eyespot key={`i${x}`} x={x} y={y} s={0.75} />
      ))}
      <path
        d='M76 124 L74 138 M84 124 L86 138'
        stroke={C.grayLight}
        strokeWidth='2.4'
      />
      <path d='M68 138 H80 M80 138 H92' stroke={C.grayLight} strokeWidth='2' />
      <path
        d='M80 74 C 70 74, 66 90, 68 104 C 70 116, 76 126, 80 126 C 84 126, 90 116, 92 104 C 94 90, 90 74, 80 74 Z'
        fill={C.blue}
      />
      <ellipse cx='76' cy='100' rx='5' ry='13' fill={C.teal} opacity='0.6' />
      <path
        d='M74 80 C 73 68, 74 58, 76 52 L84 52 C 86 58, 87 68, 86 80 Z'
        fill={C.blue}
      />
      <ellipse cx='80' cy='48' rx='8.5' ry='9.5' fill={C.blue} />
      <path
        d='M80 39 L74 28 M80 39 V25 M80 39 L86 28'
        stroke={C.teal}
        strokeWidth='1.4'
      />
      <circle cx='74' cy='28' r='2.4' fill={C.blue} />
      <circle cx='80' cy='25' r='2.4' fill={C.blue} />
      <circle cx='86' cy='28' r='2.4' fill={C.blue} />
      <path
        d='M75 47 C 79 44, 84 44, 88 47'
        stroke={C.white}
        strokeWidth='1.8'
      />
      <Eye cx={83} cy={48} r={1.9} />
      <path d='M88 49 L95 51 L88 53 Z' fill={C.goldLight} />
    </>
  ),
  // 다람쥐: 등 뒤로 말아 올린 꼬리, 도토리를 쥔 앞발, 동그란 안경
  학술: (
    <>
      <path
        d='M92 128 C 120 130, 142 112, 142 84 C 142 52, 120 30, 98 36 C 86 40, 84 54, 94 58 C 104 62, 112 54, 120 62 C 128 72, 124 92, 112 104 C 104 112, 96 116, 92 128 Z'
        fill={C.squirrel}
      />
      <path
        d='M100 44 C 116 42, 134 58, 134 84 C 134 104, 120 118, 104 122'
        stroke={C.squirrelLight}
        strokeWidth='2.2'
        opacity='0.8'
      />
      <path
        d='M80 64 C 60 64, 50 86, 52 106 C 54 124, 64 134, 80 134 C 96 134, 106 124, 106 106 C 108 86, 100 64, 80 64 Z'
        fill={C.squirrel}
      />
      <ellipse cx='80' cy='108' rx='16' ry='20' fill={C.cream} />
      <ellipse cx='68' cy='135' rx='9' ry='4' fill={C.squirrelLight} />
      <ellipse cx='92' cy='135' rx='9' ry='4' fill={C.squirrelLight} />
      <path d='M62 38 L57 19 L71 31 Z' fill={C.squirrel} />
      <path d='M98 38 L103 19 L89 31 Z' fill={C.squirrel} />
      <path d='M63 33 L60 24 L67 30 Z' fill={C.pink} />
      <path d='M97 33 L100 24 L93 30 Z' fill={C.pink} />
      <path
        d='M57 19 L54 13 M57 19 L59 12 M103 19 L106 13 M103 19 L101 12'
        stroke={C.squirrel}
        strokeWidth='1.8'
      />
      <path
        d='M80 30 C 64 30, 56 42, 57 54 C 58 66, 68 74, 80 74 C 92 74, 102 66, 103 54 C 104 42, 96 30, 80 30 Z'
        fill={C.squirrel}
      />
      <ellipse cx='80' cy='62' rx='12' ry='9' fill={C.cream} />
      <Eye cx={70} cy={50} r={3.6} />
      <Eye cx={90} cy={50} r={3.6} />
      <circle cx='70' cy='50' r='7' stroke={C.white} strokeWidth='1.6' />
      <circle cx='90' cy='50' r='7' stroke={C.white} strokeWidth='1.6' />
      <path
        d='M77 50 C 79 48.5, 81 48.5, 83 50'
        stroke={C.white}
        strokeWidth='1.6'
      />
      <path d='M77 57 L83 57 L80 60 Z' fill={C.ink} />
      <path
        d='M80 60 V63 M76 64 C 78 66, 80 65, 80 63 C 80 65, 82 66, 84 64'
        stroke={C.ink}
        strokeWidth='1.6'
      />
      <rect
        x='78.2'
        y='64.5'
        width='3.6'
        height='3.2'
        rx='0.6'
        fill={C.white}
      />
      <ellipse cx='80' cy='97' rx='8' ry='10' fill={C.gold} />
      <path d='M71 92 C 71 83, 89 83, 89 92 Z' fill={C.brownDark} />
      <path d='M80 83 V78' stroke={C.brownDark} strokeWidth='2' />
      <path
        d='M74 88 L86 88'
        stroke={C.brownLight}
        strokeWidth='1.2'
        opacity='0.8'
      />
      <ellipse cx='71' cy='97' rx='5' ry='4' fill={C.squirrelLight} />
      <ellipse cx='89' cy='97' rx='5' ry='4' fill={C.squirrelLight} />
    </>
  ),
  // 황제펭귄: 하얀 배, 목의 노란 무늬, 빨간 목도리
  봉사: (
    <>
      <ellipse cx='70' cy='139' rx='9' ry='3.8' fill={C.orange} />
      <ellipse cx='90' cy='139' rx='9' ry='3.8' fill={C.orange} />
      <path
        d='M48 74 C 36 88, 34 106, 40 118 C 46 110, 50 96, 52 86 Z'
        fill={C.slate}
      />
      <path
        d='M112 74 C 124 88, 126 106, 120 118 C 114 110, 110 96, 108 86 Z'
        fill={C.slate}
      />
      <path
        d='M80 24 C 56 24, 46 52, 46 84 C 46 116, 60 138, 80 138 C 100 138, 114 116, 114 84 C 114 52, 104 24, 80 24 Z'
        fill={C.slate}
      />
      <path
        d='M62 36 C 56 50, 54 70, 55 90'
        stroke={C.grayLight}
        strokeWidth='2'
        opacity='0.6'
      />
      <path
        d='M80 58 C 64 58, 58 80, 58 100 C 58 122, 68 132, 80 132 C 92 132, 102 122, 102 100 C 102 80, 96 58, 80 58 Z'
        fill={C.white}
      />
      <path
        d='M62 56 C 60 64, 66 70, 72 68 C 70 62, 68 58, 62 56 Z'
        fill={C.yellow}
      />
      <path
        d='M98 56 C 100 64, 94 70, 88 68 C 90 62, 92 58, 98 56 Z'
        fill={C.yellow}
      />
      <ellipse cx='64' cy='54' rx='5' ry='3' fill={C.pink} opacity='0.55' />
      <ellipse cx='96' cy='54' rx='5' ry='3' fill={C.pink} opacity='0.55' />
      <circle cx='70' cy='44' r='5.2' fill={C.white} opacity='0.85' />
      <circle cx='90' cy='44' r='5.2' fill={C.white} opacity='0.85' />
      <Eye cx={70} cy={44} r={3.2} />
      <Eye cx={90} cy={44} r={3.2} />
      <path d='M74 50 C 78 48, 82 48, 86 50 L80 58 Z' fill={C.orange} />
      <path
        d='M54 66 C 70 75, 90 75, 106 66 L106 75 C 90 84, 70 84, 54 75 Z'
        fill={C.red}
      />
      <path d='M90 76 L96 98 L105 94 L99 74 Z' fill={C.red} />
      <path
        d='M62 70 L64 77 M74 73 L75 80 M86 73 L85 80 M98 70 L96 77 M95 86 L102 84'
        stroke={C.white}
        strokeWidth='1.6'
        opacity='0.8'
      />
    </>
  ),
  // 해달·수달: 물에 등을 대고 떠서 조개를 쥔 모습
  취미교양: (
    <>
      <path
        d='M50 134 C 44 110, 52 86, 80 86 C 108 86, 116 110, 110 134 Z'
        fill={C.brown}
      />
      <ellipse cx='80' cy='112' rx='18' ry='16' fill={C.brownLight} />
      <path
        d='M80 34 C 58 34, 48 50, 50 66 C 52 82, 64 92, 80 92 C 96 92, 108 82, 110 66 C 112 50, 102 34, 80 34 Z'
        fill={C.brown}
      />
      <circle cx='56' cy='42' r='6' fill={C.brownDark} />
      <circle cx='104' cy='42' r='6' fill={C.brownDark} />
      <path
        d='M80 56 C 64 56, 58 68, 62 80 C 66 88, 74 90, 80 90 C 86 90, 94 88, 98 80 C 102 68, 96 56, 80 56 Z'
        fill={C.cream}
      />
      <path
        d='M62 42 L60 48 M70 38 L69 44 M90 38 L91 44 M98 42 L100 48'
        stroke={C.brownLight}
        strokeWidth='1.8'
      />
      <Eye cx={68} cy={58} r={4} />
      <Eye cx={92} cy={58} r={4} />
      <path
        d='M74 68 C 74 64, 86 64, 86 68 C 86 72, 82 74, 80 74 C 78 74, 74 72, 74 68 Z'
        fill={C.ink}
      />
      <path
        d='M80 74 V78 M74 80 C 77 83, 80 81, 80 78 C 80 81, 83 83, 86 80'
        stroke={C.ink}
        strokeWidth='2'
      />
      <path
        d='M66 74 L46 70 M66 78 L46 80 M94 74 L114 70 M94 78 L114 80'
        stroke={C.white}
        strokeWidth='1.2'
      />
      <path d='M68 112 C 68 99, 92 99, 92 112 Z' fill={C.shell} />
      <path
        d='M80 101 V112 M74 103 L76 112 M86 103 L84 112'
        stroke={C.brownLight}
        strokeWidth='1.4'
      />
      <ellipse cx='66' cy='109' rx='6.5' ry='5' fill={C.brownDark} />
      <ellipse cx='94' cy='109' rx='6.5' ry='5' fill={C.brownDark} />
      <path
        d='M6 124 C 26 116, 46 132, 80 124 C 114 116, 134 132, 154 124 L152 140 C 132 146, 112 136, 80 142 C 48 148, 28 136, 8 142 Z'
        fill={C.water}
        opacity='0.4'
      />
      <path
        d='M14 132 C 24 127, 34 137, 44 132 M116 134 C 126 129, 136 139, 146 134'
        stroke={C.white}
        strokeWidth='2'
      />
    </>
  ),
};

interface ClubTypeAnimalProps {
  id: ClubTypeId;
  size: number;
  /** 입힌 꾸미기 아이템. 같은 분필 질감이 먹도록 동물과 한 svg 안에 얹는다 */
  items?: ClosetItemId[];
}

/** 꾸밈 그림. 캐릭터 이름은 늘 옆에 글로 있으므로 스크린리더에서 숨긴다 */
const ClubTypeAnimal = ({ id, size, items }: ClubTypeAnimalProps) => {
  // 칠판 위 색분필 질감 필터. 한 화면에 그림이 여럿이라 id가 겹치지 않게 그림마다 만든다
  const grainId = `chalk-grain-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <Styled.Svg viewBox='0 0 160 160' width={size} height={size} aria-hidden>
      <defs>
        <filter id={grainId} x='-5%' y='-5%' width='110%' height='110%'>
          <feTurbulence
            type='fractalNoise'
            baseFrequency='1.1'
            numOctaves='2'
            seed='7'
            result='noise'
          />
          <feColorMatrix
            in='noise'
            type='matrix'
            values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.4 1.9'
            result='grain'
          />
          <feComposite
            in='SourceGraphic'
            in2='grain'
            operator='in'
            result='dusty'
          />
          <feTurbulence
            type='fractalNoise'
            baseFrequency='0.05'
            numOctaves='2'
            seed='3'
            result='warp'
          />
          <feDisplacementMap in='dusty' in2='warp' scale='2.5' />
        </filter>
      </defs>
      <g
        filter={`url(#${grainId})`}
        strokeLinecap='round'
        strokeLinejoin='round'
        fill='none'
      >
        {SHAPES[id]}
        {items && <ClubTypeItems animal={id} items={items} />}
      </g>
    </Styled.Svg>
  );
};

export default ClubTypeAnimal;
