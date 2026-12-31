import { useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { ApiError } from '@/errors';
import { useUpdateClubDetail } from '@/hooks/Queries/useClub';
import useClubSaveGuard from '@/hooks/useClubSaveGuard';
import {
  diff,
  Field,
  Fields,
  formatConflictValue,
  labels,
  readFields,
  reconcile,
  toChanges,
} from '@/pages/AdminPage/utils/clubInfoDraft';
import type { ClubDetail } from '@/types/club';

function retryTargetName(fields: Field[]) {
  const linksOnly =
    fields.length === 2 &&
    fields.includes('instagram') &&
    fields.includes('youtube');
  return linksOnly ? '링크' : fields.map((field) => labels[field]).join('·');
}

function initialState(club: ClubDetail | null) {
  const saved = readFields(club);
  return {
    id: club?.id,
    version: club?.version,
    saved,
    draft: saved,
    overlaps: [] as Field[],
    retryFields: [] as Field[],
  };
}

export default function useClubInfoDraft() {
  const clubDetail = useOutletContext<ClubDetail | null>();
  const { mutate, isPending } = useUpdateClubDetail();
  const pending = useRef(false);
  const [state, setState] = useState(() => initialState(clubDetail));
  const guard = useClubSaveGuard(state.id);
  const [lastDetail, setLastDetail] = useState(clubDetail);
  const [subpageOpen, setSubpageOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const { draft, saved, version, overlaps } = state;
  const changesSinceRead = diff(saved, draft);
  const changedCount = Object.keys(changesSinceRead).length;
  const isDirty = changedCount > 0;
  // 단독 저장이 충돌하면 하위 화면이 닫힌 후에도 해당 요청의 범위만 재시도한다.
  const retryFields = state.retryFields.filter(
    (key) => key in changesSinceRead,
  );
  const hasOtherUnsavedChanges = changedCount > retryFields.length;
  const retryLabel =
    retryFields.length > 0 && hasOtherUnsavedChanges
      ? retryTargetName(retryFields) + '만 저장'
      : undefined;

  // 모바일 하위 화면은 자체 초안을 갖는다. 편집 중이면 조회값과 버전을 한 쌍으로 고정한다.
  if (clubDetail !== lastDetail) {
    setLastDetail(clubDetail);
    if (
      clubDetail?.id !== state.id ||
      (!subpageOpen &&
        !isDirty &&
        !isPending &&
        (clubDetail?.version ?? -1) >= (version ?? -1))
    ) {
      setState(initialState(clubDetail));
    }
  }

  const edit = (values: Partial<Fields>) =>
    setState((prev) => ({ ...prev, draft: { ...prev.draft, ...values } }));
  const field = overlaps[0];
  const conflict =
    field && !dismissed
      ? {
          label: labels[field],
          mine: formatConflictValue(draft[field]),
          latest: formatConflictValue(saved[field]),
          close: () => setDismissed(true),
          choose: (choice: 'mine' | 'latest') => {
            setState((prev) => ({
              ...prev,
              overlaps: prev.overlaps.slice(1),
              draft:
                choice === 'mine'
                  ? prev.draft
                  : { ...prev.draft, [field]: prev.saved[field] },
            }));
          },
        }
      : null;

  const submit = (
    message: string,
    partial?: Partial<Fields>,
    onSaved?: () => void,
  ) => {
    if (!guard.current() || isPending || pending.current) return;
    if (field) {
      setDismissed(false);
      return;
    }
    if (
      !state.id ||
      version == null ||
      !Number.isSafeInteger(version) ||
      version < 0
    ) {
      alert('조회 버전을 확인할 수 없습니다. 동아리 정보를 다시 조회해주세요.');
      return;
    }
    // 모바일 단독 저장은 다른 입력란이 이미 수정됐더라도 해당 항목만 전송한다.
    const retry = !partial && retryFields.length > 0;
    const submitted = partial
      ? { ...saved, ...partial }
      : retry
        ? {
            ...saved,
            ...Object.fromEntries(retryFields.map((key) => [key, draft[key]])),
          }
        : draft;
    const delta = diff(saved, submitted);
    const submittedFields =
      partial || retry ? (Object.keys(delta) as Field[]) : [];
    const changes = toChanges(delta);
    if (!Object.keys(changes).length) return;
    if (partial) edit(partial);
    pending.current = true;
    mutate(
      { expectedClubId: state.id, version, changes },
      {
        onSuccess: ({ kind, club }) => {
          pending.current = false;
          if (!guard.current()) return;
          const latest = readFields(club);
          setState((prev) =>
            prev.id !== club.id
              ? prev
              : {
                  id: prev.id,
                  version: club.version,
                  retryFields: kind === 'conflict' ? submittedFields : [],
                  ...reconcile(
                    kind === 'saved' ? submitted : saved,
                    prev.draft,
                    latest,
                    kind === 'conflict',
                  ),
                },
          );
          if (kind === 'saved') {
            if (retry && retryLabel)
              alert(
                '선택한 항목을 저장했습니다. 다른 수정 내용은 별도로 저장해주세요.',
              );
            else onSaved?.();
          } else {
            setDismissed(false);
            alert(
              '다른 관리자가 먼저 저장했습니다. 최신 정보와 내 수정 내용을 확인한 뒤 직접 저장해주세요.',
            );
          }
        },
        onError: (error) => {
          pending.current = false;
          // 재조회 실패도 원래 부분 요청의 범위와 조회 버전을 유지한 채 다시 시도한다.
          if (partial)
            setState((prev) =>
              prev.id === state.id
                ? { ...prev, retryFields: submittedFields }
                : prev,
            );
          if (guard.handleError(error, alert)) return;
          if (error instanceof ApiError && error.errorCode === '600-11') {
            alert(
              '이미 사용 중인 동아리 이름입니다. 다른 이름을 입력해주세요.',
            );
            return;
          }
          alert(message + error.message);
        },
      },
    );
  };
  return {
    clubDetail,
    saved,
    draft,
    edit,
    submit,
    isDirty,
    saveLabel: retryLabel ?? '저장하기',
    retryingAwards: retryFields.includes('awards'),
    hasConflict: !!field,
    isLocked: guard.isLocked,
    resume: guard.resume,
    isPending: isPending || guard.isLocked,
    conflict,
    setSubpageOpen,
  };
}
