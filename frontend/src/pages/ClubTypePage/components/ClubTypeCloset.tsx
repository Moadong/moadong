import { useId } from 'react';
import { ANIMAL_CHALK as C } from '../clubTypeColors';
import { CLOSET_ITEM_IDS, ClosetItemId } from '../useClubTypeCloset';
import * as Styled from './ClubTypeCloset.styles';
import { ClubTypeItemIcon } from './ClubTypeItems';

const ITEMS: Record<ClosetItemId, { name: string; hint: string }> = {
  bag: { name: '가방', hint: '추천 동아리를 눌러 보면 열려요' },
  badge: { name: '부캐 배지', hint: '부캐 보기를 누르면 열려요' },
  cap: { name: '학사모', hint: '결과를 공유하면 열려요' },
};

const LockIcon = () => (
  <svg viewBox='0 0 24 24' width={20} height={20} aria-hidden>
    <path
      d='M8 11 V8 C 8 3.5, 16 3.5, 16 8 V11'
      stroke={C.grayLight}
      strokeWidth='2'
      strokeLinecap='round'
      fill='none'
    />
    <rect x='5' y='11' width='14' height='10' rx='2.5' fill={C.grayLight} />
    <circle cx='12' cy='16' r='1.6' fill={C.slate} />
  </svg>
);

interface ClubTypeClosetProps {
  unlocked: ClosetItemId[];
  equipped: ClosetItemId[];
  /** 입은 칸의 테두리 색. 주캐의 분과 색 */
  accent: string;
  onToggle: (id: ClosetItemId) => void;
}

/**
 * 결과 화면의 캐릭터 꾸미기 칸. 열린 아이템은 눌러서 입히고 벗기고,
 * 잠긴 아이템은 버튼이 아니라 여는 방법만 보여 준다.
 */
const ClubTypeCloset = ({
  unlocked,
  equipped,
  accent,
  onToggle,
}: ClubTypeClosetProps) => {
  const titleId = useId();
  return (
    <Styled.Closet aria-labelledby={titleId}>
      <Styled.Title id={titleId}>내 캐릭터 꾸미기</Styled.Title>
      <Styled.Slots>
        {CLOSET_ITEM_IDS.map((id) => {
          const { name, hint } = ITEMS[id];
          if (!unlocked.includes(id)) {
            return (
              <li key={id}>
                <Styled.LockedSlot>
                  <Styled.IconCircle $isLocked>
                    <LockIcon />
                  </Styled.IconCircle>
                  <Styled.Name>{name}</Styled.Name>
                  <Styled.Hint>{hint}</Styled.Hint>
                </Styled.LockedSlot>
              </li>
            );
          }
          const isEquipped = equipped.includes(id);
          return (
            <li key={id}>
              <Styled.Slot
                type='button'
                aria-pressed={isEquipped}
                $accent={accent}
                onClick={() => onToggle(id)}
              >
                <Styled.IconCircle>
                  <ClubTypeItemIcon id={id} size={30} />
                </Styled.IconCircle>
                <Styled.Name>{name}</Styled.Name>
                {/* 입었는지는 aria-pressed가 읽어 준다 */}
                <Styled.Hint aria-hidden>
                  {isEquipped ? '입는 중' : '눌러서 입기'}
                </Styled.Hint>
              </Styled.Slot>
            </li>
          );
        })}
      </Styled.Slots>
    </Styled.Closet>
  );
};

export default ClubTypeCloset;
