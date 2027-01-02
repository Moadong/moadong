import logoUrl from '@/assets/images/logos/moadong_name_logo.svg';
import { colors } from '@/styles/theme/colors';
import { ClubType } from '../data/clubTypeData';

const loadImage = async (src: string) => {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
};

/** 오렌지 배경에 묻히지 않게 로고를 흰색 한 가지로 바꾼다 */
const whiten = (image: HTMLImageElement, width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(image, 0, 0, width, height);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = colors.base.white;
  ctx.fillRect(0, 0, width, height);
  return canvas;
};

/** 추천 로고 등 외부 이미지와 개인 답변은 공유용 카드에 넣지 않는다. */
export const saveClubTypeImage = async (
  portraitUrl: string,
  type: ClubType,
) => {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const [portrait, logo] = await Promise.all([
    loadImage(portraitUrl),
    loadImage(logoUrl),
    // 화면에 아직 쓰이지 않은 굵기는 ready가 기다려 주지 않는다. 실패하면 기본 글꼴로 그린다
    Promise.allSettled(
      [500, 700, 900].map((weight) =>
        document.fonts.load(weight + ' 44px Pretendard'),
      ),
    ),
  ]);

  ctx.fillStyle = colors.primary[900];
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.fillStyle = colors.primary[800];
  for (let y = 18; y < 1920; y += 36) {
    for (let x = 18; x < 1080; x += 36) {
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.textAlign = 'center';
  const label = (
    text: string,
    y: number,
    size: number,
    color: string,
    weight = 700,
  ) => {
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px Pretendard, sans-serif';
    ctx.fillText(text, 540, y, 890);
  };
  const split = type.name.lastIndexOf(' ');
  const ink = colors.gray[950];
  label('나의 동아리 캐릭터는', 280, 46, ink);
  ctx.drawImage(portrait, 130, 330, 820, 820);

  // 수식어를 담는 검은 알약. 끝이 둥근 굵은 선이라 roundRect가 없는 브라우저에서도 그려진다
  const modifier = type.name.slice(0, split);
  ctx.font = '700 44px Pretendard, sans-serif';
  const half = Math.min(ctx.measureText(modifier).width, 890) / 2;
  ctx.strokeStyle = colors.base.black;
  ctx.lineCap = 'round';
  ctx.lineWidth = 88;
  ctx.beginPath();
  ctx.moveTo(540 - half, 1180);
  ctx.lineTo(540 + half, 1180);
  ctx.stroke();
  label(modifier, 1196, 44, colors.base.white);
  label(type.name.slice(split + 1), 1385, 168, colors.base.white, 900);
  type.description.forEach((line, i) =>
    label(line, 1490 + i * 64, 40, ink, 500),
  );
  ctx.drawImage(whiten(logo, 304, 62), 388, 1652);
  label('moadong.com/club-type', 1775, 38, ink);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  );
  if (!blob) throw new Error('PNG unavailable');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = '모아동-' + type.name.slice(split + 1) + '.png';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};
