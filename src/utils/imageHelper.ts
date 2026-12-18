const ACCEPTED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
  'image/gif',
]);

const MAX_FILE_BYTES = 3 * 1024 * 1024; // 3 MB

export interface LogoValidationResult {
  valid: boolean;
  error?: string;
}

export function validateLogoFile(file: File): LogoValidationResult {
  if (!file) {
    return { valid: false, error: 'Berkas gambar tidak ditemukan.' };
  }
  const hasValidMime = ACCEPTED_MIME_TYPES.has(file.type.toLowerCase());
  const hasValidExt = /\.(png|jpe?g|webp|svg|gif)$/i.test(file.name);
  if (!hasValidMime && !hasValidExt) {
    return {
      valid: false,
      error: 'Format logo harus berupa gambar PNG, JPG, WEBP, atau SVG.',
    };
  }
  if (file.size > MAX_FILE_BYTES) {
    return {
      valid: false,
      error: 'Ukuran berkas terlalu besar (maksimal 3 MB).',
    };
  }
  return { valid: true };
}

/**
 * Reads an uploaded logo file, scales it proportionally to fit within maxDimension x maxDimension,
 * and exports a crisp PNG Data URL (preserving transparent backgrounds) suitable for offline
 * IndexedDB storage and jsPDF embedding.
 */
export async function readAndResizeLogoFile(
  file: File,
  maxDimension = 300
): Promise<string> {
  const validation = validateLogoFile(file);
  if (!validation.valid) {
    throw new Error(validation.error || 'Berkas logo tidak valid.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca berkas gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.readAsDataURL(file);
  });

  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const naturalW = img.naturalWidth || img.width || maxDimension;
        const naturalH = img.naturalHeight || img.height || maxDimension;
        const scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
        const targetW = Math.max(1, Math.round(naturalW * scale));
        const targetH = Math.max(1, Math.round(naturalH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => reject(new Error('Berkas gambar rusak atau tidak dapat diproses.'));
    img.src = rawDataUrl;
  });
}
