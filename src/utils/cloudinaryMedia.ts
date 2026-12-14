export const CLOUDINARY_MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_CLOUDINARY_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp'
] as const;

export const ALLOWED_CLOUDINARY_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;

export const CLOUDINARY_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';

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
