import { validateAiPhotoInput } from './aiGrounding';

export interface PreparedAiPhoto {
  base64: string;
  mimeType: 'image/jpeg';
  previewUrl: string;
  fileName: string;
  byteSize: number;
}

/**
 * Validates and downscales a user-selected garment photo in-browser (max 1024px JPEG),
 * stripping EXIF metadata before sending bytes to a Supabase Edge Function.
 */
export async function prepareAiPhotoFile(file: File, maxDimension = 1024): Promise<PreparedAiPhoto> {
  const check = validateAiPhotoInput({ type: file.type, size: file.size });
  if (!check.ok) {
    throw new Error(check.error);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read this image file. Please try another photo.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is unavailable in this browser.');
    }
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
    const byteSize = Math.floor((base64.length * 3) / 4);

    return {
      base64,
      mimeType: 'image/jpeg',
      previewUrl: dataUrl,
      fileName: file.name || 'garment.jpg',
      byteSize,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
