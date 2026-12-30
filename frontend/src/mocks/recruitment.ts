import fetchMock from 'jest-fetch-mock';

export const original = {
  id: 'club',
  version: 12,
  recruitmentStart: '2030-10-01T00:00:00.000Z',
  recruitmentEnd: '2030-10-10T09:00:00.000Z',
  recruitmentTarget: '전 학년',
  recruitmentStatus: 'OPEN',
  externalApplicationUrl: 'https://example.invalid/apply',
};
export const extended = '2030-10-13T09:00:00.000Z';
const saveUrl = 'https://test.invalid/api/club/description';
export const detailUrl = 'https://test.invalid/api/club/club';

// 상세 조회는 한국 시각의 분 단위, PATCH 응답은 UTC 시각이다.
const koreanMinute = (iso: string) =>
  new Date(Date.parse(iso) + 9 * 3600000)
    .toISOString()
    .slice(0, 16)
    .replace(/-/g, '.')
    .replace('T', ' ');

export const detail = (club: typeof original) => ({
  ...club,
  recruitmentStart: koreanMinute(club.recruitmentStart),
  recruitmentEnd: koreanMinute(club.recruitmentEnd),
  recruitmentTarget: club.recruitmentTarget ?? '',
});

export const json = (data: unknown, status = 200) => ({
  body: JSON.stringify(data),
  headers: { 'Content-Type': 'application/json' },
  status,
});

// #2700 이후 PUT은 URL 생략 시 기존 URL을 보존하지만 기간과 대상은 그대로 대입한다.
// UI와 저장 훅은 실제로 실행하고, 네트워크 경계에서만 상대방의 선저장을 재현한다.
export function server(other?: Partial<typeof original>) {
  let stored = other ? { ...original, version: 13, ...other } : original;
  const writes: { method: string; body: unknown; status: number }[] = [];
  fetchMock.mockResponse(async (request) => {
    if (request.method === 'GET' && request.url === detailUrl)
      return json({ data: { club: detail(stored) } });

    const { method } = request;
    if (request.url !== saveUrl || !['PUT', 'PATCH'].includes(method))
      return json({}, 404);

    const body = await request.json();
    if (method === 'PATCH' && body.version !== stored.version) {
      writes.push({ method, body, status: 409 });
      return json({ statuscode: '100-1' }, 409);
    }

    const changes =
      method === 'PATCH'
        ? body.changes
        : {
            ...body,
            recruitmentStart: body.recruitmentStart ?? null,
            recruitmentEnd: body.recruitmentEnd ?? null,
            recruitmentTarget: body.recruitmentTarget ?? null,
          };
    stored = { ...stored, ...changes, version: stored.version + 1 };
    writes.push({ method, body, status: 200 });
    return json({
      data: method === 'PATCH' ? { club: stored } : 'success update club',
    });
  });
  return { writes, read: () => stored };
}

export const patch = (changes: object, version = original.version) => ({
  method: 'PATCH',
  body: { version, changes },
  status: 200,
});
