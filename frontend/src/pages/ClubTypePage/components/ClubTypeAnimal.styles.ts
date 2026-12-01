import styled, { keyframes } from 'styled-components';

// 결과를 펼쳤을 때 그림이 칠판에 떠오르는 한 번의 등장
const appear = keyframes`
  from { opacity: 0; transform: scale(0.92); }
  to { opacity: 1; transform: scale(1); }
`;

export const Svg = styled.svg`
  flex-shrink: 0;
  overflow: visible;
  animation: ${appear} 0.5s ease-out both;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;
