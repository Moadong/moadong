import { existsSync } from 'node:fs';
import middleware, { config, CRAWLER_PATTERN } from './middleware';
import { CLUB_TYPE_ORDER } from './src/pages/ClubTypePage/data/clubTypeData';

describe('CRAWLER_PATTERN', () => {
  it.each([
    [
      '네이버 Yeti',
      'Mozilla/5.0 (compatible; Yeti/1.1; +https://naver.me/spd)',
    ],
    [
      '네이버 Yeti (크롬 형)',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko; compatible; Yeti/1.1; +https://naver.me/spd) Chrome/138.0.0.0 Safari/537.36',
    ],
    [
      '다음 Daum/4.1',
      'Mozilla/5.0 (compatible; Daum/4.1; +https://cs.daum.net/faq/service/15/category/4118/detail/28966)',
    ],
    [
      '다음 Daum-Search',
      'Mozilla/5.0 (compatible; Daum-Search/1.0; +https://cs.daum.net/faq/service/15/category/4118/detail/28961)',
    ],
    [
      '다음 Daum-Preview',
      'Mozilla/5.0 (compatible; Daum-Preview/1.0; +https://cs.daum.net/faq/service/15/category/4118/detail/28961)',
    ],
    [
      'GPTBot',
      'Mozilla/5.0 (compatible; GPTBot/1.3; +https://openai.com/gptbot)',
    ],
    ['카카오톡 스크랩 봇', 'facebookexternalhit/1.1; kakaotalk-scrap/1.0'],
  ])('%s은(는) 크롤러로 판정한다', (_, ua) => {
    expect(CRAWLER_PATTERN.test(ua)).toBe(true);
  });

  // 여기서 오탐이 나면 실제 사용자가 SPA 대신 크롤러용 텍스트 HTML을 받는다.
  it.each([
    [
      '다음 앱 인앱 브라우저',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 DaumApps/9.9.0 DaumDevice/mobile',
    ],
    [
      '네이버 앱 인앱 브라우저',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 NAVER(inapp; search; 2000; 12.9.2; 15PRO)',
    ],
    [
      '네이버 웨일',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Whale/4.29.282.14 Safari/537.36',
    ],
    [
      '카카오톡 인앱 브라우저',
      'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36 KAKAOTALK 11.2.0',
    ],
    [
      '데스크톱 크롬',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    ],
    [
      '안드로이드 웹뷰',
      'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36',
    ],
  ])('%s은(는) SPA로 통과시킨다', (_, ua) => {
    expect(CRAWLER_PATTERN.test(ua)).toBe(false);
  });
});

describe('동아리 유형 테스트 공유 미리보기', () => {
  const KAKAO_BOT = 'facebookexternalhit/1.1; kakaotalk-scrap/1.0';
  const KAKAO_IN_APP =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 11.2.0';

  const visit = (path: string, ua = KAKAO_BOT) =>
    middleware(
      new Request(`https://www.moadong.com${path}`, {
        headers: { 'user-agent': ua },
      }),
    );
  const preview = async (path: string) => {
    const html = await (await visit(path))!.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return (property: string) =>
      doc
        .querySelector(`meta[property="og:${property}"]`)
        ?.getAttribute('content');
  };

  it('친구 링크는 친구의 캐릭터 이름과 테스트 권유를 보여 준다', async () => {
    const og = await preview(`/club-type?friend=${encodeURIComponent('공연')}`);

    expect(og('title')).toBe(
      '친구의 동아리 캐릭터는 조명이 켜지면 반짝이는 공작새형',
    );
    expect(og('description')).toBe(
      '나는 어떤 캐릭터일까요? 10가지 질문으로 알아보세요.',
    );
  });

  // 스크랩 봇은 og:url을 대표 주소로 보고 다시 읽을 수 있다. 시작 주소를 넣으면 친구 캐릭터가 사라진다
  it('친구 링크의 og:url은 유형이 담긴 주소를 유지한다', async () => {
    const path = `/club-type?friend=${encodeURIComponent('공연')}`;
    const og = await preview(path);

    expect(og('url')).toBe(`https://www.moadong.com${path}`);
  });

  it.each([
    ['시작 주소', '/club-type'],
    ['없는 유형', '/club-type?friend=constructor'],
    ['답이 담긴 본인 결과 주소', '/club-type?a=0000000000'],
  ])('%s: 테스트 소개를 보여 준다', async (_, path) => {
    const og = await preview(path);

    expect(og('title')).toBe('나의 동아리 캐릭터 찾기 - 모아동');
    expect(og('url')).toBe('https://www.moadong.com/club-type');
  });

  it.each([
    ...CLUB_TYPE_ORDER.map(
      (id) => `/club-type?friend=${encodeURIComponent(id)}`,
    ),
    '/club-type',
  ])('%s의 카드 이미지는 public에 있는 파일을 가리킨다', async (path) => {
    const image = new URL((await preview(path))('image')!);

    expect(image.origin).toBe('https://www.moadong.com');
    expect(image.pathname).toMatch(/^\/og\/club-type-/);
    expect(existsSync(`public${image.pathname}`)).toBe(true);
  });

  it('유형마다 다른 카드 이미지를 쓴다', async () => {
    const images = await Promise.all(
      CLUB_TYPE_ORDER.map(async (id) =>
        (await preview(`/club-type?friend=${encodeURIComponent(id)}`))('image'),
      ),
    );

    expect(new Set(images).size).toBe(CLUB_TYPE_ORDER.length);
  });

  it('카카오톡에서 링크를 연 사람은 테스트 화면으로 통과시킨다', async () => {
    expect(await visit('/club-type?friend=x', KAKAO_IN_APP)).toBeUndefined();
  });

  it('미들웨어가 /club-type 요청에서도 실행된다', () => {
    expect(config.matcher).toContain('/club-type');
  });
});
