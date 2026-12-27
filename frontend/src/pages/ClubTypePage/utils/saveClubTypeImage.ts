import logoUrl from '@/assets/images/logos/moadong_name_logo.svg';
import { CHALKBOARD as chalk } from '../constants/clubTypeColors';
import { ClubType } from '../data/clubTypeData';

const loadImage = async (src: string) => {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
};

/** 추천 로고 등 외부 이미지와 개인 답변은 공유용 카드에 넣지 않는다. */
export const saveClubTypeImage = async (svg: SVGSVGElement, type: ClubType) => {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const animal = svg.cloneNode(true) as SVGSVGElement;
  animal.setAttribute('width', '800');
  animal.setAttribute('height', '800');
  const xml = new XMLSerializer().serializeToString(animal);
  const [portrait, logo] = await Promise.all([
    loadImage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml)),
    loadImage(logoUrl),
    document.fonts.ready,
  ]);

  ctx.fillStyle = chalk.boardDark;
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.fillStyle = chalk.board;
  ctx.fillRect(36, 36, 1008, 1848);
  ctx.strokeStyle = chalk.chalk;
  ctx.lineWidth = 3;
  ctx.strokeRect(58, 58, 964, 1804);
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
  label('나의 동아리 캐릭터는', 230, 46, chalk.chalkBlue);
  label(type.name.slice(0, split), 345, 60, chalk.chalk);
  label(type.name.slice(split + 1), 480, 112, chalk.chalkYellow, 900);
  ctx.drawImage(portrait, 190, 520, 700, 700);
  type.description.forEach((line, i) =>
    label(line, 1310 + i * 68, 42, chalk.chalk, 500),
  );
  label(
    type.tags.map((tag) => '#' + tag).join('   '),
    1490,
    38,
    chalk.chalkYellow,
  );
  ctx.fillStyle = chalk.chalk;
  ctx.fillRect(360, 1610, 360, 110);
  ctx.drawImage(logo, 410, 1638, 260, 53);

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
