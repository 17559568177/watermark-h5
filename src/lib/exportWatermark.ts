export type WatermarkExportOptions = {
  content: string;
  /** degrees, Ant Design default -22 */
  rotate?: number;
  gap?: [number, number];
  fontSize?: number;
  color?: string;
  /** image/jpeg quality 0–1 */
  quality?: number;
};

/**
 * Draw source image + tiled rotated text watermark onto canvas, return Blob.
 * Matches Ant Design Watermark look closely enough for H5 download.
 */
export async function exportWatermarkedImage(
  source: HTMLImageElement | ImageBitmap,
  options: WatermarkExportOptions,
): Promise<Blob> {
  const {
    content,
    rotate = -22,
    gap = [100, 100],
    fontSize = 16,
    color = 'rgba(0,0,0,0.15)',
    quality = 0.92,
  } = options;

  const width =
    'naturalWidth' in source ? source.naturalWidth : source.width;
  const height =
    'naturalHeight' in source ? source.naturalHeight : source.height;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.drawImage(source, 0, 0, width, height);

  // Scale watermark spacing with image size so phone photos don't look sparse.
  const scale = Math.max(width, height) / 750;
  const size = Math.max(12, fontSize * scale);
  const [gapX, gapY] = [gap[0] * scale, gap[1] * scale];
  const rad = (rotate * Math.PI) / 180;

  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `${size}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  // Tile in rotated space (same idea as Ant Design Watermark canvas tile).
  const diag = Math.sqrt(width * width + height * height);
  ctx.translate(width / 2, height / 2);
  ctx.rotate(rad);

  const textW = ctx.measureText(content).width;
  const stepX = textW + gapX;
  const stepY = size + gapY;

  for (let y = -diag; y < diag; y += stepY) {
    for (let x = -diag; x < diag; x += stepX) {
      ctx.fillText(content, x, y);
    }
  }
  ctx.restore();

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))),
      'image/jpeg',
      quality,
    );
  });
}

export type SaveResult = 'shared' | 'download' | 'manual';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Delay revoke so Safari can start the download.
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Mobile-first save: Web Share → album/files; else <a download>;
 * caller should show long-press preview when result is 'manual'.
 */
export async function saveImageOnDevice(
  blob: Blob,
  filename: string,
): Promise<SaveResult> {
  const file = new File([blob], filename, {
    type: blob.type || 'image/jpeg',
  });

  const canShareFile =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] });

  if (canShareFile) {
    try {
      await navigator.share({ files: [file], title: filename });
      return 'shared';
    } catch (err) {
      // User dismissed share sheet — not a failure.
      if (err instanceof Error && err.name === 'AbortError') throw err;
      // Fall through to download / manual.
    }
  }

  const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  triggerDownload(blob, filename);
  // iOS / in-app browsers often ignore download; UI must offer long-press.
  return isMobile ? 'manual' : 'download';
}
