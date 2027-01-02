import crewImage from '@/assets/images/clubType/crew.webp';
import * as Styled from './ClubTypeIntro.styles';

interface ClubTypeIntroProps {
  total: number;
  onStart: () => void;
}

const ClubTypeIntro = ({ total, onStart }: ClubTypeIntroProps) => (
  <Styled.Page>
    <Styled.Content>
      <Styled.Note>새내기 필독!</Styled.Note>
      <Styled.Headline>
        나의 동아리 <Styled.Highlight>캐릭터 찾기</Styled.Highlight>
      </Styled.Headline>
      <Styled.Crew src={crewImage} alt='' width={1036} height={936} />
      <Styled.Lede>
        OT부터 종강까지,
        <br />
        나와 어울리는 우리 학교 동아리를 찾아봐요
      </Styled.Lede>
      <Styled.StartButton type='button' onClick={onStart}>
        시작하기
      </Styled.StartButton>
      <Styled.Hint>{total}문항, 1분이면 끝나요</Styled.Hint>
    </Styled.Content>
  </Styled.Page>
);

export default ClubTypeIntro;
