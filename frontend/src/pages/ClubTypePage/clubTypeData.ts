/** 메인 카테고리 id와 같은 값이다. 종교는 성향 테스트로 권하지 않기로 해서 채점하지 않는다. */
export type ClubTypeId = '운동' | '공연' | '학술' | '봉사' | '취미교양';

/** 동점이면 이 순서가 앞선 유형을 고른다 */
export const CLUB_TYPE_ORDER: ClubTypeId[] = [
  '운동',
  '공연',
  '학술',
  '봉사',
  '취미교양',
];

export interface ClubTypeQuestion {
  text: string;
  /** 보기마다 점수 합이 2다. 한 유형에 2점이거나 두 유형에 1점씩 */
  options: { label: string; points: Partial<Record<ClubTypeId, number>> }[];
}

export const CLUB_TYPE_QUESTIONS: ClubTypeQuestion[] = [
  {
    text: 'OT 첫날, 처음 보는 동기들 사이에서 나는?',
    options: [
      { label: '"제 특기는요~" 바로 개인기', points: { 공연: 2 } },
      { label: '취미 얘기로 공통점 찾기', points: { 취미교양: 2 } },
      { label: '긴장한 옆자리부터 챙겨주기', points: { 봉사: 2 } },
      { label: '"체육대회 나갈 사람?" 먼저 묻기', points: { 운동: 2 } },
    ],
  },
  {
    text: '조별과제 단톡방이 조용해요',
    options: [
      { label: '자료조사 링크 슬쩍 10개 투척', points: { 학술: 2 } },
      { label: '일정표 만들어서 공지까지', points: { 봉사: 1, 학술: 1 } },
      { label: '"발표는 내가 할게!" 손 번쩍', points: { 공연: 2 } },
      { label: 'PPT 디자인은 내가 예쁘게 꾸밀게', points: { 취미교양: 2 } },
    ],
  },
  {
    text: '축제 날, 나는 어디에?',
    options: [
      { label: '무대 뒤 음향·조명 세팅 구경', points: { 공연: 2 } },
      { label: '부스 돌며 체험·굿즈 수집', points: { 취미교양: 2 } },
      { label: '모금·캠페인 부스는 못 지나침', points: { 봉사: 2 } },
      { label: '운동장 이벤트 게임 우승 노리기', points: { 운동: 2 } },
    ],
  },
  {
    text: '시험기간, 열람실 자리를 잡았어요',
    options: [
      { label: '스터디 짜서 서로 문제 내주기', points: { 학술: 2 } },
      { label: '1시간마다 산책·스트레칭 필수', points: { 운동: 2 } },
      { label: '공부 플리 고르다 30분 순삭', points: { 공연: 1, 취미교양: 1 } },
      { label: '동기 자리·간식까지 챙겨두기', points: { 봉사: 2 } },
    ],
  },
  {
    text: '갑자기 공강 3시간이 생겼어요',
    options: [
      { label: '헬스장이나 운동장으로 직행', points: { 운동: 2 } },
      { label: '카페에서 그림·뜨개질·독서', points: { 취미교양: 2 } },
      { label: '궁금했던 주제 영상 정주행', points: { 학술: 2 } },
      { label: '이어폰 끼고 춤 챌린지 따라 하기', points: { 공연: 2 } },
    ],
  },
  {
    text: 'MT 저녁, 레크리에이션 시간이에요',
    options: [
      { label: '사회자 마이크는 내 거', points: { 공연: 2 } },
      { label: '피구 팀 짜서 진심 모드', points: { 운동: 2 } },
      { label: '보드게임 룰 설명 담당', points: { 학술: 1, 취미교양: 1 } },
      { label: '간식 세팅하고 뒷정리까지', points: { 봉사: 2 } },
    ],
  },
  {
    text: '동기 단톡방에 내가 자주 올리는 건?',
    options: [
      { label: '"이거 왜 이래?" 신기한 기사', points: { 학술: 2 } },
      { label: '맛집·전시·팝업 정보', points: { 취미교양: 2 } },
      { label: '"오늘 저녁 러닝 할 사람?"', points: { 운동: 2 } },
      { label: '과제 마감 리마인드 알림', points: { 봉사: 1, 학술: 1 } },
    ],
  },
  {
    text: '요즘 알고리즘이 자꾸 보여 주는 영상은?',
    options: [
      { label: '커버 댄스·버스킹 영상', points: { 공연: 2 } },
      { label: '"이게 왜 되지?" 원리 설명 영상', points: { 학술: 2 } },
      { label: '요리·여행 브이로그', points: { 취미교양: 2 } },
      { label: '유기견 구조·입양 후기 영상', points: { 봉사: 2 } },
    ],
  },
  {
    text: '친구가 고민 상담을 해왔어요',
    options: [
      { label: '듣다가 내 일처럼 같이 화내주기', points: { 봉사: 2 } },
      { label: '관련 글 찾아서 요약해 보내기', points: { 학술: 2 } },
      { label: '"일단 나가서 뛰자, 땀 빼면 풀려"', points: { 운동: 2 } },
      { label: '코인노래방 가서 고음 질러 주기', points: { 공연: 2 } },
    ],
  },
  {
    text: '종강! 나에게 주는 보상은?',
    options: [
      { label: '궁금했던 책·강연 몰아 보기', points: { 학술: 2 } },
      { label: '혼자 여행 가서 사진 남기기', points: { 취미교양: 2 } },
      { label: '보호소 봉사로 뿌듯함 충전', points: { 봉사: 2 } },
      { label: '산 정상에서 인증샷 찍기', points: { 운동: 2 } },
    ],
  },
];

export interface ClubType {
  id: ClubTypeId;
  name: string;
  description: string[];
  tags: string[];
  shinesIn: string;
  /** "부캐는 ○○"에 들어갈 말 */
  subPhrase: string;
}

export const CLUB_TYPES: Record<ClubTypeId, ClubType> = {
  운동: {
    id: '운동',
    name: '운동장 첫 바퀴는 내가 도는 리트리버형',
    description: [
      '몸이 먼저 움직이고 마음은 따라오는 편이에요.',
      '같이 땀 흘린 사람과는 금방 친구가 돼요.',
    ],
    tags: ['에너지_만렙', '팀플레이', '일단_해보자'],
    shinesIn: '축구·농구·러닝·클라이밍처럼 같이 뛰는 동아리',
    subPhrase: '주말 운동장 에이스',
  },
  공연: {
    id: '공연',
    name: '조명이 켜지면 반짝이는 공작새형',
    description: [
      '박수 소리를 들으면 힘이 나는 타입이에요.',
      '연습실에서 쌓은 시간이 무대에서 터질 때 가장 행복해요.',
    ],
    tags: ['무대_체질', '분위기_메이커', '연습은_배신_안해'],
    shinesIn: '밴드·댄스·연극·합창처럼 함께 무대를 만드는 동아리',
    subPhrase: '노래방 메인보컬',
  },
  학술: {
    id: '학술',
    name: '알게 된 건 다 모아 두는 다람쥐형',
    description: [
      '"왜?"가 떠오르면 답을 찾을 때까지 못 참아요.',
      '도토리 모으듯 차곡차곡 쌓아 두었다가 나눌 때 뿌듯해요.',
    ],
    tags: ['궁금증_해결사', '정리왕', '차곡차곡'],
    shinesIn: '스터디·코딩·토론·창업처럼 같이 파고드는 동아리',
    subPhrase: '숨은 탐구 덕후',
  },
  봉사: {
    id: '봉사',
    name: '옆자리부터 챙기는 다정한 펭귄형',
    description: [
      '누가 혼자 있으면 먼저 눈에 들어오는 사람이에요.',
      '작은 도움이 누군가의 하루를 바꾸는 걸 좋아해요.',
    ],
    tags: ['다정함_기본값', '든든한_뒷받침', '같이_가요'],
    shinesIn: '교육 봉사·나눔·환경 활동처럼 함께 손을 보태는 동아리',
    subPhrase: '알고 보면 다정 담당',
  },
  취미교양: {
    id: '취미교양',
    name: '좋아하는 게 매주 늘어나는 수달형',
    description: [
      '새로운 걸 보면 일단 한 번 해보고 싶어져요.',
      '좋아하는 걸 같이 즐길 사람이 생기면 더 신나요.',
    ],
    tags: ['취향_수집가', '소소한_행복', '새로운_거_환영'],
    shinesIn: '사진·요리·보드게임·독서처럼 취향을 나누는 동아리',
    subPhrase: '취향 부자',
  },
};
