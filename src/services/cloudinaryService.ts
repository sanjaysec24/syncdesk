export const CLOUDINARY_MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export const ALLOWED_CLOUDINARY_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
] as const;

export interface CloudinaryUploadResult {
  secureUrl: string;
  publicId: string;
  width?: number;
  height?: number;
  bytes: number;
  format?: string;
}

export interface CloudinaryUploadOptions {
  folder?: string;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

const getCloudinaryConfig = (): { cloudName: string; uploadPreset: string } => {
  const cloudName = String(import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
  const uploadPreset = String(import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();
  return { cloudName, uploadPreset };
};

export const validateCloudinaryImageFile = (file: File | null | undefined): string | null => {
  if (!file) return 'Please choose an image file to upload.';
  const fileType = (file.type || '').toLowerCase();
  if (!ALLOWED_CLOUDINARY_IMAGE_TYPES.includes(fileType as any)) {
    return 'Unsupported image format. Please choose a JPEG, PNG, WebP, or GIF image.';
  }
  if (file.size <= 0) {
    return 'Selected image file is empty.';
  }
  if (file.size > CLOUDINARY_MAX_IMAGE_BYTES) {
    return 'Image exceeds the 5 MB limit. Please select a smaller image.';
  }
  return null;
};

export const cloudinaryService = {
  isConfigured(): boolean {
    const { cloudName, uploadPreset } = getCloudinaryConfig();
    return Boolean(cloudName && uploadPreset);
  },

  validateImageFile: validateCloudinaryImageFile,

  async uploadImage(
    file: File,
    options: CloudinaryUploadOptions = {}
  ): Promise<CloudinaryUploadResult> {
    const validationError = validateCloudinaryImageFile(file);
    if (validationError) {
      throw new Error(validationError);
    }

    const { cloudName, uploadPreset } = getCloudinaryConfig();
    if (!cloudName || !uploadPreset) {
      throw new Error(
        'Cloudinary image upload is not configured yet. Please set VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET, or paste a direct https:// image URL.'
      );
    }

    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', uploadPreset);

    if (options.folder && options.folder.trim()) {
      const sanitizedFolder = options.folder
        .trim()
        .replace(/[^a-zA-Z0-9/_-]/g, '-')
        .replace(/^\/+|\/+$/g, '');
      if (sanitizedFolder) {
        formData.append('folder', `syncdesk/${sanitizedFolder}`);
      }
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
          // ignore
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
            options.onProgress?.(100);
            resolve({
              secureUrl: String(payload.secure_url),
              publicId: String(payload.public_id || ''),
              width: typeof payload.width === 'number' ? payload.width : undefined,
              height: typeof payload.height === 'number' ? payload.height : undefined,
              bytes: typeof payload.bytes === 'number' ? payload.bytes : file.size,
              format: typeof payload.format === 'string' ? payload.format : undefined
            });
          } else {
            const cloudMsg = payload?.error?.message || `Cloudinary upload failed (HTTP ${xhr.status}).`;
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
