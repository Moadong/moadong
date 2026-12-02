import styled, { keyframes } from 'styled-components';

// 아이템을 입힐 때 위에서 살짝 내려앉는다
const putOn = keyframes`
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: translateY(0); }
`;

// 위치는 안쪽 g의 transform 속성이 정한다. CSS transform이 그 속성을 덮어쓰지 않게 바깥 g에만 애니메이션을 건다
export const Item = styled.g`
  animation: ${putOn} 0.35s ease-out both;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;
