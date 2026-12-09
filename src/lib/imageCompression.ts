export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * Compresses a camera/gallery image client-side so field uploads over mobile
 * cellular connections are fast while remaining sharp enough for verification.
 */
export async function compressFieldPhoto(
  file: File,
  maxDimension = 1280,
  quality = 0.8
): Promise<CompressedImageResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak valid.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal memproses kanvas gambar.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let targetQuality = quality;
        let dataUrl = canvas.toDataURL('image/jpeg', targetQuality);
        while (dataUrl.length > 650_000 && targetQuality > 0.35) {
          targetQuality = Number((targetQuality - 0.15).toFixed(2));
          dataUrl = canvas.toDataURL('image/jpeg', targetQuality);
        }

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Gagal mengompresi foto.'));
              return;
            }
            resolve({ blob, dataUrl, width, height });
          },
          'image/jpeg',
          targetQuality
        );
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(parts[1]);
  const len = binary.length;
  const u8 = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    u8[i] = binary.charCodeAt(i);
  }
  return new Blob([u8], { type: mime });
}
