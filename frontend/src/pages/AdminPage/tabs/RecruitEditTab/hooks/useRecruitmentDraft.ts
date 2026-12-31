import { useRef, useState } from 'react';
import { RECRUIT_TARGET_MAX } from '@/constants/adminFieldLimits';
import { useUpdateClubDescription } from '@/hooks/Queries/useClub';
import useClubSaveGuard from '@/hooks/useClubSaveGuard';
import { ClubDetail } from '@/types/club';
import {
  periodChanges,
  periodLabel,
  readPeriod,
  RecruitmentDetail,
  samePeriod,
  validVersion,
} from '@/utils/recruitmentEdit';

const fields = (club: RecruitmentDetail) => ({
  period: readPeriod(club),
  target: club.recruitmentTarget ?? '',
});
type Draft = ReturnType<typeof fields>;
type Field = keyof Draft;

function diff(a: Draft, b: Draft) {
  const changed: Field[] = [];
  if (!samePeriod(a.period, b.period)) changed.push('period');
  if (a.target !== b.target) changed.push('target');
  return changed;
}

function initial(club: ClubDetail) {
  const saved = fields(club);
  return {
    id: club.id,
    version: club.version,
    saved,
    draft: saved,
    conflicts: [] as Field[],
    retry: [] as Field[],
  };
}

export function useRecruitmentDraft(
  club: ClubDetail,
  notify: (message: string) => void,
) {
  const { mutate, isPending } = useUpdateClubDescription();
  const pending = useRef(false);
  const [state, setState] = useState(() => initial(club));
  const guard = useClubSaveGuard(state.id);
  const [dismissed, setDismissed] = useState(false);
  const { saved, draft, version } = state;
  const changed = diff(saved, draft);
  const conflicts = state.conflicts.filter((field) => changed.includes(field));
  const conflict = conflicts[0];
  const retry = state.retry.filter((field) => changed.includes(field));
  const selected = retry.length ? retry : changed;
  const partial = selected.length < changed.length;

  // 편집을 시작한 응답의 내용과 버전은 함께 고정한다.
  if (
    !changed.length &&
    !isPending &&
    validVersion(club.version) &&
    (!validVersion(version) || club.version > version)
  ) {
    setState(initial(club));
  }

  function edit(values: Partial<Draft>) {
    setState((prev) => {
      const next = { ...prev.draft, ...values };
      const dirty = diff(prev.saved, next);
      return {
        ...prev,
        draft: next,
        conflicts: prev.conflicts.filter((k) => dirty.includes(k)),
        retry: prev.retry.filter((k) => dirty.includes(k)),
      };
    });
  }

  function submit(onSaved: () => void) {
    if (!guard.current() || pending.current || isPending || !selected.length)
      return;
    if (conflict) {
      setDismissed(false);
      return;
    }
    if (!validVersion(version)) return notify('모집 정보를 다시 조회해주세요.');
    const period = selected.includes('period');
    const target = selected.includes('target');
    const { start, end } = draft.period;
    if (period && (!!start !== !!end || (start && end && start > end)))
      return notify(
        '모집 시작과 종료를 순서대로 입력하거나 두 날짜를 모두 지워주세요.',
      );
    if (target && draft.target.length > RECRUIT_TARGET_MAX)
      return notify(
        '모집 대상을 ' + RECRUIT_TARGET_MAX + '자 이내로 입력해주세요.',
      );
    const changes = {
      ...(period && periodChanges(draft.period)),
      ...(target && { recruitmentTarget: draft.target || null }),
    };
    const submitted = {
      period: period ? draft.period : saved.period,
      target: target ? draft.target : saved.target,
    };
    pending.current = true;
    mutate(
      { expectedClubId: state.id, version, changes },
      {
        onSuccess: ({ kind, club: latest }) => {
          pending.current = false;
          if (!guard.current()) return;
          const next = fields(latest);
          setState((prev) => {
            // 성공 시에는 제출 이후의 입력만, 충돌 시에는 최초 조회 이후의 입력을 보존한다.
            const local = diff(
              kind === 'saved' ? submitted : saved,
              prev.draft,
            );
            const merged = {
              period: local.includes('period')
                ? prev.draft.period
                : next.period,
              target: local.includes('target')
                ? prev.draft.target
                : next.target,
            };
            const remaining = diff(next, merged);
            const remote = diff(saved, next);
            return {
              id: prev.id,
              saved: next,
              draft: merged,
              version: latest.version,
              conflicts:
                kind === 'conflict'
                  ? remaining.filter((k) => remote.includes(k))
                  : [],
              retry:
                kind === 'conflict'
                  ? remaining.filter((k) => selected.includes(k))
                  : [],
            };
          });
          if (kind === 'conflict') {
            setDismissed(false);
            notify(
              '다른 관리자가 먼저 저장했어요. 최신 내용과 남은 변경사항을 확인해주세요.',
            );
          } else onSaved();
        },
        onError: (error) => {
          pending.current = false;
          // 충돌 후 재조회까지 실패해도 나중에 편집한 다른 항목을 재시도에 포함하지 않는다.
          setState((prev) => ({
            ...prev,
            retry: selected.filter((k) =>
              diff(prev.saved, prev.draft).includes(k),
            ),
          }));
          if (guard.handleError(error, notify)) return;
          notify('모집 정보 수정에 실패했어요. 다시 시도해주세요.');
        },
      },
    );
  }

  return {
    draft,
    edit,
    submit,
    isLocked: guard.isLocked,
    resume: guard.resume,
    canSave: !guard.isLocked && !!changed.length && !isPending,
    saveLabel: partial
      ? selected[0] === 'period'
        ? '모집 기간만 저장'
        : '모집 대상만 저장'
      : '저장하기',
    dialog:
      conflict && !dismissed
        ? {
            label: conflict === 'period' ? '모집 기간' : '모집 대상',
            mine:
              conflict === 'period' ? periodLabel(draft.period) : draft.target,
            latest:
              conflict === 'period' ? periodLabel(saved.period) : saved.target,
            close: () => setDismissed(true),
            choose: (choice: 'latest' | 'mine') => {
              setState((prev) => ({
                ...prev,
                draft:
                  choice === 'latest'
                    ? { ...prev.draft, [conflict]: prev.saved[conflict] }
                    : prev.draft,
                retry:
                  choice === 'latest'
                    ? prev.retry.filter((k) => k !== conflict)
                    : prev.retry,
                conflicts: prev.conflicts.filter((k) => k !== conflict),
              }));
            },
          }
        : null,
  };
}
