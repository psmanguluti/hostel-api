/** Key of the preview image for an original, e.g. room/2026/12/abc.jpg -> room/2026/12/abc.thumb.webp */
export function thumbKeyFor(storageKey: string): string {
  return storageKey.replace(/\.[a-z0-9]+$/i, '') + '.thumb.webp';
}
