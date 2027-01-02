import { useLocalPretendard } from './local-pretendard.mjs';

const base = (process.env.STORYBOOK_URL ?? 'http://localhost:6006').replace(
  /\/$/,
  '',
);

export async function loadStory(page, id, ready) {
  page.setDefaultTimeout(10000);
  const checkFonts = await useLocalPretendard(page);
  await page.goto(`${base}/iframe.html?id=${id}&viewMode=story`, {
    waitUntil: 'domcontentloaded',
  });
  await ready.waitFor({ state: 'visible' });
  await checkFonts();
}
