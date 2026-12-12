export interface NormalizedSquareImageResult {
  file: File;
  previewUrl: string;
  originalWidth: number;
  originalHeight: number;
  outputSize: number;
}

const DEFAULT_OUTPUT_SIZE = 640;

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
    img.src = url;
  });
}

/**
 * Computes the centered 1:1 square crop box for any source dimensions.
 * Exported as pure helper for deterministic unit testing.
 */
export function computeCenterSquareCrop(
  sourceWidth: number,
  sourceHeight: number
): { sx: number; sy: number; side: number } {
  const w = Math.max(1, Math.floor(sourceWidth));
  const h = Math.max(1, Math.floor(sourceHeight));
  const side = Math.min(w, h);
  const sx = Math.floor((w - side) / 2);
  const sy = Math.floor((h - side) / 2);
  return { sx, sy, side };
}

/**
 * Converts any browser-decodable image file (PNG, JPG, WebP, GIF, BMP, AVIF, SVG, ICO, etc.)
 * into a 1:1 square cropped WebP/PNG File so any user upload works cleanly at 1:1 ratio.
 */
export async function normalizeImageToSquare1x1(
  inputFile: File,
  outputSize = DEFAULT_OUTPUT_SIZE
): Promise<NormalizedSquareImageResult> {
  const objectUrl = URL.createObjectURL(inputFile);
  try {
    const img = await loadImageElement(objectUrl);
    const srcW = img.naturalWidth || img.width || outputSize;
    const srcH = img.naturalHeight || img.height || outputSize;
    const { sx, sy, side } = computeCenterSquareCrop(srcW, srcH);

    const canvas = document.createElement('canvas');
    canvas.width = outputSize;
    canvas.height = outputSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('CANVAS_UNAVAILABLE');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, outputSize, outputSize);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, outputSize, outputSize);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) {
            resolve(b);
          } else {
            canvas.toBlob(
              (pngBlob) => {
                if (pngBlob) resolve(pngBlob);
                else reject(new Error('IMAGE_ENCODE_FAILED'));
              },
              'image/png'
            );
          }
        },
        'image/webp',
        0.92
      );
    });

    const baseName = inputFile.name.replace(/\.[^.]+$/, '') || 'cover';
    const ext = blob.type === 'image/png' ? '.png' : '.webp';
    const normalizedFile = new File([blob], `${baseName}_1x1${ext}`, {
      type: blob.type || 'image/webp',
    });
    const previewUrl = URL.createObjectURL(normalizedFile);

    return {
      file: normalizedFile,
      previewUrl,
      originalWidth: srcW,
      originalHeight: srcH,
      outputSize,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
