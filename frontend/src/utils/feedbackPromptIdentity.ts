import { STORAGE_KEYS } from '@/constants/storageKeys';
import { createUuid } from './createUuid';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** localStorage를 쓸 수 없으면 익명 설문을 열지 않는다. */
export const getFeedbackAnonymousClientId = (): string | null => {
  try {
    const saved = localStorage.getItem(
      STORAGE_KEYS.FEEDBACK_PROMPT_ANONYMOUS_ID,
    );
    if (saved && UUID_PATTERN.test(saved)) return saved;
    const id = createUuid();
    localStorage.setItem(STORAGE_KEYS.FEEDBACK_PROMPT_ANONYMOUS_ID, id);
    return localStorage.getItem(STORAGE_KEYS.FEEDBACK_PROMPT_ANONYMOUS_ID) ===
      id
      ? id
      : null;
  } catch {
    return null;
  }
};
