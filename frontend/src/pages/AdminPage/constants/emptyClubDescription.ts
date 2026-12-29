import type { DetailedDescription } from '@/types/club';

// 서버가 description 객체를 요구하므로 기존 객체가 없는 경우에만 사용한다.
export const EMPTY_CLUB_DESCRIPTION: DetailedDescription = {
  introDescription: '',
  activityDescription: '',
  awards: [],
  idealCandidate: { tags: [], content: '' },
  benefits: '',
  faqs: [],
};
