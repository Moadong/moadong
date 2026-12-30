import type { ClubInfoPatch, SavedClubInfo } from '@/types/club';
import { semesterName } from './semesterName';

export function readFields(club: Omit<SavedClubInfo, 'version'> | null) {
  const description = club?.description;
  return {
    name: club?.name ?? '',
    category: club?.category ?? '',
    division: club?.division ?? '',
    introduction: club?.introduction ?? '',
    tags: club?.tags ?? [],
    instagram: club?.socialLinks?.instagram ?? '',
    youtube: club?.socialLinks?.youtube ?? '',
    introDescription: description?.introDescription ?? '',
    activityDescription: description?.activityDescription ?? '',
    benefits: description?.benefits ?? '',
    candidateContent: description?.idealCandidate?.content ?? '',
    awards: description?.awards ?? [],
    faqs:
      description?.faqs?.map(({ question, answer }) => ({
        question,
        answer,
      })) ?? [],
  };
}

export type Fields = ReturnType<typeof readFields>;
export type Field = keyof Fields;
export const labels: Record<Field, string> = {
  name: '동아리명',
  category: '분과',
  division: '분류',
  introduction: '한줄소개',
  tags: '자유태그',
  instagram: '인스타그램',
  youtube: '유튜브',
  introDescription: '동아리 소개',
  activityDescription: '활동',
  benefits: '혜택',
  candidateContent: '인재상',
  awards: '수상 내역',
  faqs: 'FAQ',
};

// 충돌창에만 쓰는 문자열이다. 선택과 저장에는 원래 필드 값을 사용한다.
export function formatConflictValue(value: Fields[Field]): string {
  if (typeof value === 'string') return value;
  return value
    .map((item) => {
      if (typeof item === 'string') return item;
      if ('question' in item)
        return '질문  ' + item.question + '\n답변  ' + item.answer;
      return semesterName(item) + '  ' + item.achievements.join(', ');
    })
    .join('\n');
}

const keys = Object.keys(labels) as Field[];
// 빈 입력 칸은 편집 중 위치를 유지하되 비교와 전송에서는 제외한다.
function fieldValue(fields: Fields, key: Field) {
  return key === 'tags' ? fields.tags.filter((tag) => tag !== '') : fields[key];
}
function sameField(left: Fields, right: Fields, key: Field) {
  return (
    left[key] === right[key] ||
    JSON.stringify(fieldValue(left, key)) ===
      JSON.stringify(fieldValue(right, key))
  );
}

// 서버가 배열을 통째로 교체하므로 태그, FAQ, 수상 내역은 각각 하나의 비교 단위다.
export function diff(base: Fields, draft: Fields): Partial<Fields> {
  const changes: Partial<Fields> = {};
  for (const key of keys) {
    if (!sameField(base, draft, key))
      Object.assign(changes, { [key]: fieldValue(draft, key) });
  }
  return changes;
}

export function toChanges({
  instagram,
  youtube,
  introDescription,
  activityDescription,
  benefits,
  candidateContent,
  awards,
  faqs,
  ...info
}: Partial<Fields>): ClubInfoPatch['changes'] {
  const changes: ClubInfoPatch['changes'] = info;
  if (instagram !== undefined || youtube !== undefined) {
    changes.socialLinks = {};
    if (instagram !== undefined)
      changes.socialLinks.instagram = instagram || null;
    if (youtube !== undefined) changes.socialLinks.youtube = youtube || null;
  }
  const description: NonNullable<ClubInfoPatch['changes']['description']> = {};
  if (introDescription !== undefined)
    description.introDescription = introDescription;
  if (activityDescription !== undefined)
    description.activityDescription = activityDescription;
  if (benefits !== undefined) description.benefits = benefits;
  if (candidateContent !== undefined)
    description.idealCandidate = { content: candidateContent };
  if (awards !== undefined) description.awards = awards;
  if (faqs !== undefined)
    description.faqs = faqs.map(({ question, answer }) => ({
      question,
      answer,
    }));
  if (Object.keys(description).length) changes.description = description;
  return changes;
}

// 충돌은 최초 조회값, 성공은 실제 보낸 값과 비교해야 저장 도중 추가 입력도 남는다.
export function reconcile(
  base: Fields,
  draft: Fields,
  latest: Fields,
  conflict: boolean,
) {
  const local = diff(base, draft);
  const overlaps = conflict
    ? keys.filter(
        (key) =>
          key in local &&
          !sameField(latest, base, key) &&
          !sameField(latest, draft, key),
      )
    : [];
  return { saved: latest, draft: { ...latest, ...local }, overlaps };
}
