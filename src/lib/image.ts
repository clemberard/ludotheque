/**
 * Compression des photos côté client avant l'envoi.
 * - redimensionne à `maxSize` px sur le plus grand côté ;
 * - WebP si le navigateur sait l'encoder, sinon JPEG (Safari ignore souvent
 *   'image/webp' dans toBlob et renvoie un PNG énorme : on vérifie blob.type) ;
 * - baisse la qualité tant que le fichier dépasse `targetBytes`.
 */

export interface CompressOptions {
  maxSize?: number;
  quality?: number;
  targetBytes?: number;
}

async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  try {
    // imageOrientation : applique la rotation EXIF des photos de téléphone.
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  } catch {
    // Repli : certains formats ne passent que par <img>.
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} };
    } catch {
      throw new Error('Impossible de lire cette image (format non pris en charge ?).');
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function compressImage(file: Blob, options: CompressOptions = {}): Promise<Blob> {
  const { maxSize = 1600, quality = 0.8, targetBytes = 300_000 } = options;
  const image = await decode(file);
  const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Compression impossible : canvas indisponible.');
  ctx.drawImage(image.source, 0, 0, canvas.width, canvas.height);
  image.close();

  let blob = await toBlob(canvas, 'image/webp', quality);
  const type = blob?.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
  if (type === 'image/jpeg') blob = await toBlob(canvas, type, quality);

  for (const q of [0.7, 0.6, 0.5]) {
    if (!blob || blob.size <= targetBytes) break;
    blob = await toBlob(canvas, type, q);
  }
  if (!blob) throw new Error('Compression de l’image impossible.');
  return blob;
}

export function imageExtension(blob: Blob): string {
  return blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
}
