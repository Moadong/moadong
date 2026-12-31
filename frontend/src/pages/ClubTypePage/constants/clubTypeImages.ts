import otter from '@/assets/images/clubType/otter.webp';
import peacock from '@/assets/images/clubType/peacock.webp';
import penguin from '@/assets/images/clubType/penguin.webp';
import retriever from '@/assets/images/clubType/retriever.webp';
import squirrel from '@/assets/images/clubType/squirrel.webp';
import { ClubTypeId } from '../data/clubTypeData';

/** 결과 화면과 저장 이미지가 함께 쓰는 유형별 캐릭터(720×720, 투명 배경) */
export const CLUB_TYPE_IMAGES: Record<ClubTypeId, string> = {
  운동: retriever,
  공연: peacock,
  학술: squirrel,
  봉사: penguin,
  취미교양: otter,
};
