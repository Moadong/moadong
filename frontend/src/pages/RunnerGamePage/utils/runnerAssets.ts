const assetGlob = import.meta.glob<string>(
  '../../../assets/images/runner/*.webp',
  { eager: true, query: '?url', import: 'default' },
);

export function loadAsset(filename: string): HTMLImageElement | null {
  const url = assetGlob[`../../../assets/images/runner/${filename}`];
  if (!url) return null;
  const img = new Image();
  img.src = url;
  return img;
}
