export const isImagePath = (path: string) =>
  /\.(png|jpe?g|gif|webp|avif|svg|ico)$/i.test(path);

export function playableKind(path: string): 'video' | 'audio' | undefined {
  if (/\.(mp4|m4v|webm|ogv|mov)$/i.test(path)) return 'video';
  if (/\.(mp3|m4a|ogg|oga|wav|flac|aac|opus|weba)$/i.test(path)) return 'audio';
  return undefined;
}
