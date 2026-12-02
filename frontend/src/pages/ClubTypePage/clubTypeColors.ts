/**
 * 동아리 유형 테스트 시작 화면 전용 칠판 톤. 테마에는 칠판·분필·나무 틀 색이 없다.
 * 이 페이지 밖에서는 쓰지 않는다.
 */
export const CHALKBOARD = {
  board: '#2E4A3F',
  boardDark: '#243B32',
  frame: '#9A6A45',
  frameDark: '#7A5235',
  chalk: '#F4F1E6',
  chalkYellow: '#F7D774',
  chalkPink: '#F5A8C8',
  chalkBlue: '#9ED8F0',
  /** 실제 OMR 카드: 연노랑 종이, 청록 칸선·글씨, 주황빛 빨강 번호 칸, 검은 타이밍 마크 */
  omrPaper: '#FBF7D6',
  omrLine: '#2C8C7E',
  omrLineSoft: 'rgba(44, 140, 126, 0.1)',
  omrBubble: '#E4583B',
  omrMark: '#1E1E1E',
  /** 칠판 위 분필 가루 얼룩 */
  dust: 'rgba(244, 241, 230, 0.06)',
} as const;

/** 결과 동물 그림의 색분필 팔레트. 동물 털색·부리·코처럼 실제 색에 가깝게 고른다 */
export const ANIMAL_CHALK = {
  ink: '#1C2622',
  white: '#F4F1E6',
  gold: '#E6B060',
  goldLight: '#F5D99E',
  goldDark: '#B47A3A',
  cream: '#F7EBD3',
  pink: '#F2A2B5',
  tongue: '#E57890',
  blue: '#3F7FD0',
  teal: '#3DB5A2',
  green: '#64B86E',
  eyespotGold: '#E9C65A',
  gray: '#8E8992',
  grayLight: '#C8C5CC',
  slate: '#4C5864',
  yellow: '#F6C65A',
  orange: '#F0A03A',
  red: '#E0665C',
  brown: '#A8744B',
  brownLight: '#D4A77C',
  brownDark: '#7A5034',
  squirrel: '#C9783E',
  squirrelLight: '#E9AC70',
  shell: '#F5C9B8',
  water: '#9ED8F0',
  /** 꾸미기 가방. 다섯 동물 어디에도 없는 색이라 몸 위에 얹어도 묻히지 않는다 */
  violet: '#B79BE0',
  violetDark: '#8466BD',
} as const;
