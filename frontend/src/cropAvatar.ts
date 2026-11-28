export type Size = { width: number; height: number };
export type Offset = { x: number; y: number };
export type CropRect = { sx: number; sy: number; side: number };

/** Display scale at which the image just covers a square frame, multiplied by the user's zoom (>= 1). */
export function coverScale(image: Size, frame: number, zoom: number) {
  return (frame / Math.min(image.width, image.height)) * Math.max(1, zoom);
}

/** Keeps the square frame fully inside the image. Offset = image centre relative to frame centre, in frame px. */
export function clampOffset(image: Size, frame: number, zoom: number, offset: Offset): Offset {
  const scale = coverScale(image, frame, zoom);
  const limitX = Math.max(0, (image.width * scale - frame) / 2);
  const limitY = Math.max(0, (image.height * scale - frame) / 2);
  return {
    x: Math.min(limitX, Math.max(-limitX, offset.x)),
    y: Math.min(limitY, Math.max(-limitY, offset.y)),
  };
}

/** The source-pixel square that sits under the frame. */
export function cropRect(image: Size, frame: number, zoom: number, offset: Offset): CropRect {
  const scale = coverScale(image, frame, zoom);
  const { x, y } = clampOffset(image, frame, zoom, offset);
  const side = frame / scale;
  const sx = image.width / 2 - x / scale - side / 2;
  const sy = image.height / 2 - y / scale - side / 2;
  return {
    sx: Math.min(Math.max(0, sx), image.width - side),
    sy: Math.min(Math.max(0, sy), image.height - side),
    side,
  };
}

/** Output edge length: never upscales, capped so the JPEG stays well under the 2 MB upload limit. */
export function outputSize(rect: CropRect, max = 768) {
  return Math.max(1, Math.min(max, Math.floor(rect.side)));
}

export function cropToBlob(source: CanvasImageSource, rect: CropRect, max = 768, quality = 0.92) {
  const size = outputSize(rect, max);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return Promise.reject(new Error('برش تصویر در این مرورگر پشتیبانی نمی‌شود.'));
  context.drawImage(source, rect.sx, rect.sy, rect.side, rect.side, 0, 0, size, size);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(
    blob => blob ? resolve(blob) : reject(new Error('برش تصویر ناموفق بود.')), 'image/jpeg', quality));
}
