import { CHALKBOARD } from '../constants/clubTypeColors';
import { DOODLES } from './ChalkDoodles';
import * as Styled from './ClubTypeIntro.styles';

interface ClubTypeIntroProps {
  total: number;
  onStart: () => void;
}

const ClubTypeIntro = ({ total, onStart }: ClubTypeIntroProps) => (
  <Styled.Page>
    <Styled.Board>
      {/* 분필 선의 거친 질감. 낙서 SVG들이 filter로 참조한다 */}
      <Styled.FilterDefs aria-hidden>
        <filter id='chalk-texture'>
          <feTurbulence
            type='fractalNoise'
            baseFrequency='0.9'
            numOctaves='2'
            result='noise'
          />
          <feDisplacementMap in='SourceGraphic' in2='noise' scale='2.2' />
        </filter>
      </Styled.FilterDefs>

      <Styled.Note>새내기 필독!</Styled.Note>

      {DOODLES.map((d, i) => (
        <Styled.Doodle
          key={d.id}
          viewBox='0 0 48 48'
          aria-hidden
          $top={d.top}
          $left={d.left}
          $size={d.size}
          $rotate={d.rotate}
          $color={d.color}
          $delay={150 + i * 90}
        >
          {d.shapes}
        </Styled.Doodle>
      ))}

      <Styled.Headline>
        <Styled.HeadlineLine>나의 동아리</Styled.HeadlineLine>
        <Styled.HeadlineLine $tilt>캐릭터 찾기</Styled.HeadlineLine>
        <Styled.Scribble viewBox='0 0 220 16' aria-hidden>
          <path d='M4 10 C 50 2, 100 14, 150 6 S 210 8, 216 5' />
        </Styled.Scribble>
      </Styled.Headline>
      <Styled.Lede>
        OT부터 종강까지,
        <br />
        나와 어울리는 우리 학교 동아리를 찾아봐요
      </Styled.Lede>

      <Styled.Ledge>
        <Styled.ChalkPiece $color={CHALKBOARD.chalkYellow} $right={56} />
        <Styled.ChalkPiece $color={CHALKBOARD.chalkPink} $right={30} />
      </Styled.Ledge>
    </Styled.Board>

    <Styled.StartButton type='button' onClick={onStart}>
      시작하기
    </Styled.StartButton>
    <Styled.Hint>{total}문항, 1분이면 끝나요</Styled.Hint>
  </Styled.Page>
);

export default ClubTypeIntro;
