import {
  ALLOWED_CLOUDINARY_IMAGE_MIME_TYPES,
  CLOUDINARY_IMAGE_ACCEPT,
  CLOUDINARY_MAX_IMAGE_BYTES,
  convertImageToWebP,
  createLocalPreviewUrl,
  isCloudinaryMediaUrl,
  isSafeImageUrl,
  optimizeCloudinaryImageUrl,
  revokeLocalPreviewUrl,
  sanitizeCloudinaryFolder,
  trackReplacedCloudinaryAsset,
  validateCloudinaryImageFile
} from '../utils/cloudinaryMedia';

export {
  ALLOWED_CLOUDINARY_IMAGE_MIME_TYPES,
  CLOUDINARY_IMAGE_ACCEPT,
  CLOUDINARY_MAX_IMAGE_BYTES,
  convertImageToWebP,
  createLocalPreviewUrl,
  isCloudinaryMediaUrl,
  isSafeImageUrl,
  optimizeCloudinaryImageUrl,
  revokeLocalPreviewUrl,
  sanitizeCloudinaryFolder,
  trackReplacedCloudinaryAsset,
  validateCloudinaryImageFile
};

export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
  width?: number;
  height?: number;
  bytes: number;
  format?: string;
  previousPublicIdRetained?: string | null;
}

export interface CloudinaryUploadOptions {
  folder?: string;
  fileName?: string;
  previousPublicId?: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export const getCloudinaryConfig = (): { cloudName: string; uploadPreset: string } => {
  const env = typeof import.meta !== 'undefined' && (import.meta as any).env ? (import.meta as any).env : {};
  const cloudName = String(env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
  const uploadPreset = String(env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();
  return { cloudName, uploadPreset };
};

const ensureFileExtension = (fileName: string, mimeType?: string): string => {
  const trimmed = (fileName || '').trim() || 'upload';
  if (/\.(jpg|jpeg|png|webp)$/i.test(trimmed)) return trimmed;
  if (mimeType === 'image/png') return `${trimmed}.png`;
  if (mimeType === 'image/webp') return `${trimmed}.webp`;
  return `${trimmed}.jpg`;
};

export const cloudinaryService = {
  isConfigured(): boolean {
    const { cloudName, uploadPreset } = getCloudinaryConfig();
    return Boolean(cloudName && uploadPreset);
  },

  validateImageFile: validateCloudinaryImageFile,
  isSafeImageUrl,
  optimizeImageUrl: optimizeCloudinaryImageUrl,
  createPreviewUrl: createLocalPreviewUrl,
  revokePreviewUrl: revokeLocalPreviewUrl,

  async uploadImage(
    fileOrBlob: File | Blob,
    options: CloudinaryUploadOptions = {}
  ): Promise<CloudinaryUploadResult> {
    const candidateName =
      fileOrBlob instanceof File
        ? fileOrBlob.name
        : ensureFileExtension(options.fileName || 'image', fileOrBlob?.type);

    const validationError = validateCloudinaryImageFile(
      fileOrBlob
        ? {
            size: fileOrBlob.size,
            type: fileOrBlob.type,
            name: candidateName
          }
        : null
    );
    if (validationError) {
      throw new Error(validationError);
    }

    const { cloudName, uploadPreset } = getCloudinaryConfig();
    if (!cloudName || !uploadPreset) {
      throw new Error(
        'Cloudinary upload is not configured. Set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET in your environment.'
      );
    }

    // Convert PNG/JPG/JPEG uploads to WebP before sending to Cloudinary
    const prepared = await convertImageToWebP(fileOrBlob, {
      fileName: candidateName
    });

    const uploadPayload =
      typeof File !== 'undefined'
        ? new File([prepared.blob], prepared.fileName, { type: 'image/webp' })
        : prepared.blob;

    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
    const formData = new FormData();
    if (uploadPayload instanceof File) {
      formData.append('file', uploadPayload);
    } else {
      formData.append('file', uploadPayload, prepared.fileName);
    }
    formData.append('upload_preset', uploadPreset);

    const sanitizedFolder = sanitizeCloudinaryFolder(options.folder);
    if (sanitizedFolder) {
      formData.append('folder', `syncdesk/${sanitizedFolder}`);
    }

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      let settled = false;

      const finishError = (msg: string) => {
        if (settled) return;
        settled = true;
        reject(new Error(msg));
      };

      const onAbort = () => {
        try {
          xhr.abort();
        } catch {
          // ignore abort errors
        }
        finishError('Image upload cancelled.');
      };

      if (options.signal) {
        if (options.signal.aborted) {
          finishError('Image upload cancelled.');
          return;
        }
        options.signal.addEventListener('abort', onAbort, { once: true });
      }

      xhr.open('POST', endpoint, true);

      xhr.upload.onprogress = evt => {
        if (evt.lengthComputable && evt.total > 0) {
          const pct = Math.min(99, Math.max(1, Math.round((evt.loaded / evt.total) * 100)));
          options.onProgress?.(pct);
        }
      };

      xhr.onerror = () => {
        options.signal?.removeEventListener('abort', onAbort);
        finishError('Network error while uploading image to Cloudinary. Please try again.');
      };

      xhr.ontimeout = () => {
        options.signal?.removeEventListener('abort', onAbort);
        finishError('Cloudinary upload timed out. Please try again.');
      };

      xhr.onload = () => {
        options.signal?.removeEventListener('abort', onAbort);
        if (settled) return;
        try {
          const payload = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300 && payload.secure_url) {
            settled = true;
            const secureUrl = String(payload.secure_url);
            const publicId = String(payload.public_id || '');
            const replaced = trackReplacedCloudinaryAsset(options.previousPublicId, publicId);
            options.onProgress?.(100);
            resolve({
              secureUrl,
              publicId,
              width: typeof payload.width === 'number' ? payload.width : undefined,
              height: typeof payload.height === 'number' ? payload.height : undefined,
              bytes: typeof payload.bytes === 'number' ? payload.bytes : fileOrBlob.size,
              format: typeof payload.format === 'string' ? payload.format : undefined,
              previousPublicIdRetained: replaced.retainedOldPublicId
            });
          } else {
            const cloudMsg =
              payload?.error?.message || `Cloudinary upload failed (HTTP ${xhr.status}).`;
            finishError(cloudMsg);
          }
        } catch {
          finishError(`Cloudinary upload failed with HTTP ${xhr.status}.`);
        }
      };

      xhr.send(formData);
    });
  }
};
