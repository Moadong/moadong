/// <reference types="node" />

import {
  CLUB_TYPE_ORDER,
  CLUB_TYPE_QUESTIONS,
  CLUB_TYPE_TITLE,
  CLUB_TYPES,
  type ClubTypeId,
} from './src/pages/ClubTypePage/data/clubTypeData';
import {
  CLUB_FAQ,
  STUDENT_FAQ,
  type IntroduceFaqItem,
} from './src/pages/IntroducePage/constants/introduceFaq';

// `bot`/`crawl`로 잡히지 않는 AI 답변엔진 UA는 개별 토큰으로 추가한다.
// (GPTBot·OAI-SearchBot·ClaudeBot·PerplexityBot·bingbot·Applebot은 `bot`으로 이미 매칭)
// LINE은 인앱 브라우저(`Line/<버전>`) 오탐을 피하려 봇 전용 토큰만 넣는다.
// (채팅 링크 미리보기 봇은 UA에 `facebookexternalhit`도 함께 실어 이미 매칭된다)
// 네이버(`Yeti/1.1`)·다음(`Daum/4.1`·`Daum-Search/1.0`·`Daum-Preview/1.0`) 로봇은
// UA에 `bot`/`crawl`이 없다. 다음은 앱 인앱 브라우저(`DaumApps/<버전>`) 오탐을 피하려
// `daum`만 넣지 않고 공식 문서의 로봇 토큰만 맞춘다.
export const CRAWLER_PATTERN =
  /bot|crawl|facebookexternalhit|twitterbot|kakaotalk-scrap|line-poker|linespider|whatsapp|telegram|discord|slack|chatgpt-user|claude-user|perplexity-user|google-extended|yeti|daum\/|daum-search|daum-preview/i;

const API_BASE = process.env.VITE_API_BASE_URL;
const SITE_URL = 'https://www.moadong.com';
const DEFAULT_OG_IMAGE = `${SITE_URL}/og_image.png`;

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const DIVISION_LABELS: Record<string, string> = {
  중동: '중앙동아리',
  과동: '과동아리',
};

const RECRUITMENT_STATUS_LABELS: Record<string, string> = {
  OPEN: '모집 중',
  CLOSED: '모집 마감',
  UPCOMING: '모집 예정',
  ALWAYS: '상시 모집',
};

interface CrawlerClub {
  name?: string;
  logo?: string;
  cover?: string;
  tags?: string[];
  introduction?: string;
  division?: string;
  category?: string;
  recruitmentStatus?: string;
  recruitmentStart?: string;
  recruitmentEnd?: string;
  recruitmentTarget?: string;
  socialLinks?: Record<string, string>;
  description?: {
    introDescription?: string;
    activityDescription?: string;
    benefits?: string;
    idealCandidate?: { content?: string; tags?: string[] };
    faqs?: { question?: string; answer?: string }[];
  };
}

/** `</script>` 조기 종료를 막기 위해 `<`를 유니코드 이스케이프한다. */
function toJsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

function nonEmpty(values: (string | undefined)[]): string[] {
  return values
    .map((v) => (typeof v === 'string' ? v.trim() : ''))
    .filter(Boolean);
}

/** 답변엔진이 인용할 수 있도록 dt/dd 쌍으로 노출할 핵심 사실 */
function buildFacts(club: CrawlerClub): [string, string][] {
  const period = nonEmpty([club.recruitmentStart, club.recruitmentEnd]).join(
    ' ~ ',
  );
  const pairs: [string, string | undefined][] = [
    ['소속', '국립부경대학교'],
    [
      '분과',
      club.division && (DIVISION_LABELS[club.division] ?? club.division),
    ],
    ['카테고리', club.category],
    [
      '모집 상태',
      club.recruitmentStatus &&
        (RECRUITMENT_STATUS_LABELS[club.recruitmentStatus] ??
          club.recruitmentStatus),
    ],
    ['모집 기간', period],
    ['모집 대상', club.recruitmentTarget],
  ];
  return pairs.filter((pair): pair is [string, string] =>
    Boolean(pair[1]?.trim()),
  );
}

function buildSection(heading: string, body: string | undefined): string {
  if (!body?.trim()) return '';
  return `\n  <h2>${escapeHtml(heading)}</h2>\n  <p>${escapeHtml(body.trim())}</p>`;
}

function buildOgHtml(og: {
  club: CrawlerClub;
  title: string;
  description: string;
  image: string;
  canonical: string;
}): string {
  const { club } = og;
  const t = escapeHtml(og.title);
  const d = escapeHtml(og.description);
  const i = escapeHtml(og.image);
  const c = escapeHtml(og.canonical);

  const name = club.name?.trim() || og.title;
  const keywords = nonEmpty([
    club.category,
    club.division && (DIVISION_LABELS[club.division] ?? club.division),
    ...(club.tags ?? []),
  ]);
  const sameAs = nonEmpty(Object.values(club.socialLinks ?? {}));
  const faqs = (club.description?.faqs ?? []).filter(
    (faq) => faq.question?.trim() && faq.answer?.trim(),
  );

  const jsonLd = toJsonLdScript({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': og.canonical,
        name,
        url: og.canonical,
        description: og.description,
        ...(club.logo?.trim() ? { logo: club.logo } : {}),
        ...(og.image ? { image: og.image } : {}),
        parentOrganization: {
          '@type': 'CollegeOrUniversity',
          name: '국립부경대학교',
        },
        ...(keywords.length ? { keywords: keywords.join(', ') } : {}),
        ...(sameAs.length ? { sameAs } : {}),
      },
      ...(faqs.length
        ? [
            {
              '@type': 'FAQPage',
              '@id': `${og.canonical}#faq`,
              mainEntity: faqs.map((faq) => ({
                '@type': 'Question',
                name: faq.question,
                acceptedAnswer: { '@type': 'Answer', text: faq.answer },
              })),
            },
          ]
        : []),
    ],
  });

  const facts = buildFacts(club)
    .map(
      ([label, value]) =>
        `\n    <dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`,
    )
    .join('');

  const faqHtml = faqs.length
    ? `\n  <h2>자주 묻는 질문</h2>\n  <dl>${faqs
        .map(
          (faq) =>
            `\n    <dt>${escapeHtml(faq.question!.trim())}</dt><dd>${escapeHtml(
              faq.answer!.trim(),
            )}</dd>`,
        )
        .join('')}\n  </dl>`
    : '';

  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <title>${t}</title>
  <meta name="description" content="${d}" />
  <link rel="canonical" href="${c}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${t}" />
  <meta property="og:description" content="${d}" />
  <meta property="og:image" content="${i}" />
  <meta property="og:url" content="${c}" />
  <meta property="og:site_name" content="모아동" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${t}" />
  <meta name="twitter:description" content="${d}" />
  <meta name="twitter:image" content="${i}" />
  <script type="application/ld+json">${jsonLd}</script>
</head>
<body>
  <h1>${escapeHtml(name)}</h1>
  <p>${d}</p>
  <dl>${facts}
  </dl>${buildSection('활동 소개', club.description?.activityDescription)}${buildSection(
    '이런 분을 찾아요',
    club.description?.idealCandidate?.content,
  )}${buildSection('혜택', club.description?.benefits)}${faqHtml}
  <p><a href="${c}">모아동에서 ${escapeHtml(name)} 자세히 보기</a></p>
</body>
</html>`;
}

// index.html의 홈 메타태그와 동일하게 유지한다 (middleware는 src를 import할 수 없음)
const HOME_TITLE = '모아동 - 부경대학교 모든 동아리를 한눈에';
const HOME_DESCRIPTION =
  '부경대학교 동아리 찾기, 모집 정보 확인부터 신규 동아리 가입과 홍보까지 한 번에 할 수 있어요.';

function clubDetailUrl(name: string): string {
  return `${SITE_URL}/clubDetail/@${encodeURIComponent(name)}`;
}

/** 홈: 답변엔진에 전체 동아리 목록과 각 상세 페이지로의 크롤 경로를 제공한다. */
function buildHomeHtml(clubs: CrawlerClub[]): string {
  const named = clubs.filter((club): club is CrawlerClub & { name: string } =>
    Boolean(club.name?.trim()),
  );

  const jsonLd = toJsonLdScript({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/`,
        name: '모아동',
        url: `${SITE_URL}/`,
        description: HOME_DESCRIPTION,
        inLanguage: 'ko',
      },
      {
        '@type': 'ItemList',
        '@id': `${SITE_URL}/#clubs`,
        name: '국립부경대학교 동아리 목록',
        numberOfItems: named.length,
        itemListElement: named.map((club, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: club.name,
          url: clubDetailUrl(club.name),
        })),
      },
    ],
  });

  const items = named
    .map((club) => {
      const facts = nonEmpty([
        club.category,
        club.division && (DIVISION_LABELS[club.division] ?? club.division),
        club.recruitmentStatus &&
          (RECRUITMENT_STATUS_LABELS[club.recruitmentStatus] ??
            club.recruitmentStatus),
        club.introduction,
      ]).join(' · ');
      return `\n    <li><a href="${escapeHtml(clubDetailUrl(club.name))}">${escapeHtml(
        club.name,
      )}</a> — ${escapeHtml(facts)}</li>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(HOME_TITLE)}</title>
  <meta name="description" content="${escapeHtml(HOME_DESCRIPTION)}" />
  <link rel="canonical" href="${SITE_URL}/" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escapeHtml(HOME_TITLE)}" />
  <meta property="og:description" content="${escapeHtml(HOME_DESCRIPTION)}" />
  <meta property="og:image" content="${DEFAULT_OG_IMAGE}" />
  <meta property="og:url" content="${SITE_URL}/" />
  <meta property="og:site_name" content="모아동" />
  <script type="application/ld+json">${jsonLd}</script>
</head>
<body>
  <h1>모아동 — 국립부경대학교 동아리 모음</h1>
  <p>${escapeHtml(HOME_DESCRIPTION)}</p>
  <h2>등록된 동아리 ${named.length}개</h2>
  <ul>${items}
  </ul>
</body>
</html>`;
}

const INTRODUCE_TITLE =
  '모아동 소개 - 부경대학교 동아리 찾기부터 부원 모집까지';
const INTRODUCE_DESCRIPTION =
  '모아동은 부경대학교 동아리를 한 곳에 모아 보여주는 서비스예요. 학생은 동아리를 찾고 지원하고, 동아리 운영진은 홍보부터 지원자 관리까지 할 수 있어요.';

function buildFaqList(items: IntroduceFaqItem[]): string {
  return items
    .map(
      (faq) =>
        `\n    <dt>${escapeHtml(faq.question)}</dt><dd>${escapeHtml(faq.answer)}</dd>`,
    )
    .join('');
}

/**
 * 소개 페이지: 화면의 자주 묻는 질문과 같은 데이터(introduceFaq.ts)로 FAQPage를 내려준다.
 * 문구를 복제하지 않고 같은 파일을 읽으므로 화면과 어긋나지 않는다.
 */
function buildIntroduceHtml(): string {
  const canonical = `${SITE_URL}/introduce`;
  const jsonLd = toJsonLdScript({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': canonical,
        url: canonical,
        name: INTRODUCE_TITLE,
        description: INTRODUCE_DESCRIPTION,
        inLanguage: 'ko',
        isPartOf: { '@id': `${SITE_URL}/` },
      },
      {
        '@type': 'FAQPage',
        '@id': `${canonical}#faq`,
        mainEntity: [...STUDENT_FAQ, ...CLUB_FAQ].map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: { '@type': 'Answer', text: faq.answer },
        })),
      },
    ],
  });

  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(INTRODUCE_TITLE)}</title>
  <meta name="description" content="${escapeHtml(INTRODUCE_DESCRIPTION)}" />
  <link rel="canonical" href="${canonical}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escapeHtml(INTRODUCE_TITLE)}" />
  <meta property="og:description" content="${escapeHtml(INTRODUCE_DESCRIPTION)}" />
  <meta property="og:image" content="${DEFAULT_OG_IMAGE}" />
  <meta property="og:url" content="${canonical}" />
  <meta property="og:site_name" content="모아동" />
  <script type="application/ld+json">${jsonLd}</script>
</head>
<body>
  <h1>모아동 — 부경대학교 동아리 찾기부터 부원 모집까지</h1>
  <p>${escapeHtml(INTRODUCE_DESCRIPTION)}</p>
  <h2>학생이 자주 묻는 질문</h2>
  <dl>${buildFaqList(STUDENT_FAQ)}
  </dl>
  <h2>동아리 운영진이 자주 묻는 질문</h2>
  <dl>${buildFaqList(CLUB_FAQ)}
  </dl>
  <p><a href="${SITE_URL}/">모아동에서 부경대학교 동아리 둘러보기</a></p>
</body>
</html>`;
}

/** public/og의 카드 이미지. 동물 그림이나 캐릭터 이름을 바꾸면 이미지도 다시 만든다 */
const CLUB_TYPE_OG_IMAGES: Record<ClubTypeId, string> = {
  운동: 'sport',
  공연: 'performance',
  학술: 'study',
  봉사: 'volunteer',
  취미교양: 'hobby',
};

/**
 * 동아리 유형 테스트: 친구 링크(`?friend=공연`)는 그 유형의 이름과 그림을, 나머지는 테스트 소개를 내려준다.
 * 문구는 화면과 같은 clubTypeData.ts를 읽는다.
 */
function buildClubTypeHtml(friend: string | null): string {
  const id = CLUB_TYPE_ORDER.find((typeId) => typeId === friend);
  const image = `${SITE_URL}/og/club-type-${id ? CLUB_TYPE_OG_IMAGES[id] : 'start'}.jpg`;
  const start = `${SITE_URL}/club-type`;
  // og:url이 시작 주소면 스크랩 봇이 그쪽을 대표로 읽어 친구 캐릭터가 빠질 수 있다
  const canonical = id ? `${start}?friend=${encodeURIComponent(id)}` : start;
  const title = escapeHtml(
    id
      ? `친구의 동아리 캐릭터는 ${CLUB_TYPES[id].name}`
      : `${CLUB_TYPE_TITLE} - 모아동`,
  );
  const description = escapeHtml(
    id
      ? // 카카오톡 카드는 설명을 두 줄에서 자른다. 권유가 잘리지 않게 짧게 둔다
        `나는 어떤 캐릭터일까요? ${CLUB_TYPE_QUESTIONS.length}가지 질문으로 알아보세요.`
      : `${CLUB_TYPE_QUESTIONS.length}가지 질문으로 내 캐릭터를 찾고, 어울리는 부경대학교 동아리를 만나 보세요.`,
  );

  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <meta name="description" content="${description}" />
  <link rel="canonical" href="${canonical}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  <meta property="og:image" content="${image}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:url" content="${canonical}" />
  <meta property="og:site_name" content="모아동" />
</head>
<body>
  <h1>${title}</h1>
  <p>${description}</p>
  <p><a href="${start}">${CLUB_TYPE_TITLE}</a></p>
</body>
</html>`;
}

function htmlResponse(html: string): Response {
  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, s-maxage=300, stale-while-revalidate=60',
      // UA로 크롤러/일반 사용자 응답이 갈리므로 공유 캐시가 둘을 섞지 않도록 한다.
      // Vercel Edge는 미들웨어 응답을 CDN 캐시에 담지 않지만, s-maxage는 사내
      // 프록시 같은 중간 공유 캐시에도 적용된다.
      vary: 'User-Agent',
    },
  });
}

async function renderHome(): Promise<Response | undefined> {
  if (!API_BASE) return;

  const url = new URL('/api/club/search/', API_BASE);
  url.search = new URLSearchParams({
    keyword: '',
    recruitmentStatus: 'all',
    category: 'all',
    division: 'all',
  }).toString();

  try {
    // 근거: docs/claude/og.md '타임아웃 3초의 근거'
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return;

    const json = await res.json();
    const clubs = json?.data?.clubs;
    if (!Array.isArray(clubs) || clubs.length === 0) return;

    return htmlResponse(buildHomeHtml(clubs));
  } catch {
    // API 실패 시 SPA로 fallback
    return;
  }
}

export default async function middleware(request: Request) {
  const ua = request.headers.get('user-agent') ?? '';
  if (!CRAWLER_PATTERN.test(ua)) return;

  const { pathname, searchParams } = new URL(request.url);

  if (pathname === '/') return renderHome();
  if (pathname === '/introduce') return htmlResponse(buildIntroduceHtml());
  if (pathname === '/club-type')
    return htmlResponse(buildClubTypeHtml(searchParams.get('friend')));

  // /club/:clubId, /clubDetail/:clubId, /club/@:clubName, /clubDetail/@:clubName 매칭
  const match = pathname.match(/^\/club(?:Detail)?\/([a-f0-9]{24}|@[^/]+)$/i);
  if (!match) return;

  const clubId = safeDecode(match[1]);
  // /club/:id 는 레거시 경로 — canonical은 /clubDetail/:id 로 통일
  const canonicalPath = pathname.replace(/^\/club\//, '/clubDetail/');

  if (pathname.startsWith('/club/')) {
    const redirectUrl = new URL(request.url);
    redirectUrl.pathname = canonicalPath;
    return Response.redirect(redirectUrl.toString(), 301);
  }

  if (!API_BASE) return;

  try {
    const res = await fetch(`${API_BASE}/api/club/${clubId}`, {
      signal: AbortSignal.timeout(3000), // 근거: docs/claude/og.md '타임아웃 3초의 근거'
    });
    if (!res.ok) return;

    const json = await res.json();
    const club = json?.data?.club;
    if (!club) return;

    return htmlResponse(
      buildOgHtml({
        club,
        title: `${club.name} - 모아동`,
        description:
          club.introduction ||
          club.description?.introDescription ||
          '부경대학교 동아리 정보를 확인해보세요.',
        image: club.cover || club.logo || DEFAULT_OG_IMAGE,
        canonical: `${SITE_URL}${canonicalPath}`,
      }),
    );
  } catch {
    // API 실패 시 SPA로 fallback
    return;
  }
}

export const config = {
  matcher: [
    '/',
    '/introduce',
    '/club-type',
    '/club/:path*',
    '/clubDetail/:path*',
  ],
};
