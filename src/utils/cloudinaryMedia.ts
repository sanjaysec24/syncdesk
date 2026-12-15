export const CLOUDINARY_MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_CLOUDINARY_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp'
] as const;

export const ALLOWED_CLOUDINARY_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;

export const CLOUDINARY_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';

export const DEFAULT_WEBP_QUALITY = 0.86;

export type ChatMessageType = 'text' | 'image' | 'text_image';

const ALLOWED_MIME_SET = new Set<string>(ALLOWED_CLOUDINARY_IMAGE_MIME_TYPES);

const hasAllowedExtension = (name?: string | null): boolean => {
  if (!name) return false;
  const lower = name.trim().toLowerCase();
  return ALLOWED_CLOUDINARY_IMAGE_EXTENSIONS.some(ext => lower.endsWith(ext));
};

export interface ImageValidationCandidate {
  size: number;
  type?: string | null;
  name?: string | null;
}

export const validateCloudinaryImageFile = (
  file: ImageValidationCandidate | null | undefined,
  maxBytes: number = CLOUDINARY_MAX_IMAGE_BYTES
): string | null => {
  if (!file) {
    return 'Please choose an image file to upload.';
  }

  const mimeType = (file.type || '').trim().toLowerCase();
  const hasName = Boolean(file.name && file.name.trim());

  const mimeValid = mimeType ? ALLOWED_MIME_SET.has(mimeType) : false;
  const extValid = hasName ? hasAllowedExtension(file.name) : false;

  if (!mimeValid && !(mimeType === '' && extValid)) {
    return 'Unsupported image format. Please choose a JPEG, JPG, PNG, or WebP image.';
  }

  if (hasName && mimeType && !extValid && !ALLOWED_MIME_SET.has(mimeType)) {
    return 'Unsupported image format. Please choose a JPEG, JPG, PNG, or WebP image.';
  }

  if (typeof file.size !== 'number' || Number.isNaN(file.size) || file.size <= 0) {
    return 'Selected image file is empty.';
  }

  if (file.size > maxBytes) {
    return 'Image exceeds the 5 MB limit. Please select a smaller image.';
  }

  return null;
};

export const isSafeImageUrl = (value?: string | null): boolean => {
  if (!value || !value.trim()) return true;
  const trimmed = value.trim();
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export const isCloudinaryMediaUrl = (value?: string | null): boolean => {
  if (!value || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' && parsed.hostname === 'res.cloudinary.com';
  } catch {
    return false;
  }
};

/**
 * Applies Cloudinary automatic format (`f_auto`) and quality (`q_auto`) delivery
 * transformations to existing `res.cloudinary.com/.../image/upload/...` URLs without
 * modifying non-Cloudinary URLs or duplicating existing optimization flags.
 */
export const optimizeCloudinaryImageUrl = (value?: string | null): string => {
  if (!value || !value.trim()) return '';
  const trimmed = value.trim();
  if (!isCloudinaryMediaUrl(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed);
    const marker = '/image/upload/';
    const markerIndex = parsed.pathname.indexOf(marker);
    if (markerIndex === -1) return trimmed;

    const prefix = parsed.pathname.slice(0, markerIndex + marker.length);
    const rest = parsed.pathname.slice(markerIndex + marker.length);
    if (!rest) return trimmed;

    const segments = rest.split('/').filter(Boolean);
    if (segments.length === 0) return trimmed;

    // Inspect transformation segments prior to version (`v123...`) or asset path
    const versionIdx = segments.findIndex(seg => /^v\d+$/.test(seg));
    const transformSlice =
      versionIdx > 0
        ? segments.slice(0, versionIdx)
        : segments.length > 1 && /^[a-z]{1,3}_/.test(segments[0])
        ? [segments[0]]
        : [];

    const transformJoined = transformSlice.join(',');
    const hasFormatAuto = /(^|,)f_auto(,|$)/.test(transformJoined);
    const hasQualityAuto = /(^|,)q_auto(:[a-z]+)?(,|$)/.test(transformJoined);

    if (hasFormatAuto && hasQualityAuto) {
      return trimmed;
    }

    const partsToAdd: string[] = [];
    if (!hasFormatAuto && !/(^|,)f_[a-z0-9]+(,|$)/.test(transformJoined)) {
      partsToAdd.push('f_auto');
    }
    if (!hasQualityAuto && !/(^|,)q_[a-z0-9:]+(,|$)/.test(transformJoined)) {
      partsToAdd.push('q_auto');
    }

    if (partsToAdd.length === 0) {
      return trimmed;
    }

    parsed.pathname = `${prefix}${partsToAdd.join(',')}/${segments.join('/')}`;
    return parsed.toString();
  } catch {
    return trimmed;
  }
};

export const toWebpFileName = (fileName?: string | null, fallbackBase = 'image'): string => {
  const raw = (fileName || '').trim();
  const base = raw.replace(/\.(png|jpe?g|webp)$/i, '') || fallbackBase;
  return `${base}.webp`;
};

export interface WebpConversionResult {
  blob: Blob;
  fileName: string;
  converted: boolean;
  width?: number;
  height?: number;
}

const decodeImageDimensionsAndDraw = async (
  source: Blob,
  canvasFactory: () => HTMLCanvasElement
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> => {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(source);
    try {
      const width = bitmap.width;
      const height = bitmap.height;
      if (!width || !height) {
        throw new Error('Image has invalid dimensions.');
      }
      const canvas = canvasFactory();
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Unable to initialize canvas context for WebP conversion.');
      }
      ctx.clearRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, width, height);
      return { canvas, width, height };
    } finally {
      bitmap.close?.();
    }
  }

  if (typeof Image === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    throw new Error('Browser image decoding APIs are unavailable.');
  }

  const objectUrl = URL.createObjectURL(source);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode selected image.'));
      el.src = objectUrl;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      throw new Error('Image has invalid dimensions.');
    }

    const canvas = canvasFactory();
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Unable to initialize canvas context for WebP conversion.');
    }
    ctx.clearRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);
    return { canvas, width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};

/**
 * Converts supported raster uploads (PNG/JPG/JPEG) to WebP in-browser before
 * uploading to Cloudinary, preserving original dimensions and alpha transparency.
 */
export const convertImageToWebP = async (
  fileOrBlob: File | Blob,
  options?: { fileName?: string; quality?: number }
): Promise<WebpConversionResult> => {
  const originalName =
    fileOrBlob instanceof File ? fileOrBlob.name : (options?.fileName || 'image').trim();

  const validationError = validateCloudinaryImageFile(
    fileOrBlob
      ? {
          size: fileOrBlob.size,
          type: fileOrBlob.type,
          name: originalName
        }
      : null
  );
  if (validationError) {
    throw new Error(validationError);
  }

  const mimeType = (fileOrBlob.type || '').trim().toLowerCase();
  const webpFileName = toWebpFileName(originalName);

  // Skip redundant re-encoding when the input is already valid WebP
  if (
    mimeType === 'image/webp' ||
    (mimeType === '' && originalName.toLowerCase().endsWith('.webp'))
  ) {
    return {
      blob: fileOrBlob,
      fileName: webpFileName,
      converted: false
    };
  }

  if (typeof document === 'undefined') {
    throw new Error('WebP conversion requires a browser DOM environment.');
  }

  const quality = Math.min(0.95, Math.max(0.75, options?.quality ?? DEFAULT_WEBP_QUALITY));

  const { canvas, width, height } = await decodeImageDimensionsAndDraw(fileOrBlob, () =>
    document.createElement('canvas')
  );

  const webpBlob = await new Promise<Blob | null>(resolve =>
    canvas.toBlob(resolve, 'image/webp', quality)
  );

  if (!webpBlob || webpBlob.size <= 0 || webpBlob.type !== 'image/webp') {
    throw new Error(
      'Unable to convert image to WebP format before upload. Please try a WebP image or a different browser.'
    );
  }

  if (webpBlob.size > CLOUDINARY_MAX_IMAGE_BYTES) {
    throw new Error('Converted WebP image exceeds the 5 MB limit. Please select a smaller image.');
  }

  return {
    blob: webpBlob,
    fileName: webpFileName,
    converted: true,
    width,
    height
  };
};

export const computeChatMessageType = (
  content?: string | null,
  imageUrl?: string | null
): ChatMessageType => {
  const hasText = Boolean(content && content.trim().length > 0);
  const hasImage = Boolean(imageUrl && imageUrl.trim().length > 0);
  if (hasText && hasImage) return 'text_image';
  if (hasImage) return 'image';
  return 'text';
};

export const sanitizeCloudinaryFolder = (folder?: string, fallback = ''): string => {
  if (!folder || !folder.trim()) return fallback;
  const cleaned = folder
    .trim()
    .replace(/[^a-zA-Z0-9/_-]/g, '-')
    .replace(/\/+/g, '/')
    .replace(/^\/+|\/+$/g, '');
  return cleaned || fallback;
};

export interface ReplacedCloudinaryAssetOutcome {
  retainedOldPublicId: string | null;
  requiresBackendCleanup: boolean;
}

export const trackReplacedCloudinaryAsset = (
  previousPublicId?: string | null,
  nextPublicId?: string | null
): ReplacedCloudinaryAssetOutcome => {
  const prev = (previousPublicId || '').trim();
  const next = (nextPublicId || '').trim();
  if (!prev || prev === next) {
    return { retainedOldPublicId: null, requiresBackendCleanup: false };
  }
  return {
    retainedOldPublicId: prev,
    requiresBackendCleanup: true
  };
};

export const createLocalPreviewUrl = (blobOrFile: Blob): string => {
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    return URL.createObjectURL(blobOrFile);
  }
  return '';
};

export const revokeLocalPreviewUrl = (url?: string | null): void => {
  if (!url || !url.startsWith('blob:')) return;
  if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore cleanup errors
    }
  }
};
