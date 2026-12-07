import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
  UploadTaskSnapshot
} from 'firebase/storage';
import { auth, storage } from '../lib/firebase';
import { UserResume } from '../types';

export const MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_RESUME_PDF_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

const sanitizeFileName = (name: string, fallback: string): string => {
  const cleaned = (name || fallback).replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned.slice(-80) || fallback;
};

const assertAuthenticatedUid = (uid: string) => {
  const activeUid = auth.currentUser?.uid;
  if (!activeUid || activeUid !== uid) {
    throw new Error('Authentication mismatch: You can only manage files in your own profile.');
  }
};

export const validateImageFile = (file: File): string | null => {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return 'Please select a valid JPEG, PNG, or WebP image.';
  }
  if (file.size > MAX_PROFILE_IMAGE_BYTES) {
    return 'Image size must be 5 MB or less.';
  }
  return null;
};

export const validateResumePdfFile = (file: File): string | null => {
  const isPdfType = file.type === 'application/pdf';
  const hasPdfExt = file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfType && !hasPdfExt) {
    return 'Only PDF (.pdf) resume files are supported.';
  }
  if (file.size <= 0) {
    return 'The selected PDF file appears to be empty.';
  }
  if (file.size > MAX_RESUME_PDF_BYTES) {
    return 'Resume PDF size must be 5 MB or less.';
  }
  return null;
};

const uploadBlobWithProgress = (
  storagePath: string,
  fileOrBlob: Blob,
  contentType: string,
  onProgress?: (percent: number) => void
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const storageRef = ref(storage, storagePath);
    const task = uploadBytesResumable(storageRef, fileOrBlob, { contentType });

    task.on(
      'state_changed',
      (snapshot: UploadTaskSnapshot) => {
        if (snapshot.totalBytes > 0 && onProgress) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          onProgress(pct);
        }
      },
      error => {
        reject(error);
      },
      async () => {
        try {
          const url = await getDownloadURL(task.snapshot.ref);
          onProgress?.(100);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
};

export const profileMediaService = {
  validateImageFile,
  validateResumePdfFile,

  async deleteStoragePathSafe(storagePath?: string): Promise<void> {
    if (!storagePath || !storagePath.startsWith('users/')) return;
    try {
      await deleteObject(ref(storage, storagePath));
    } catch (err: any) {
      if (err?.code !== 'storage/object-not-found') {
        console.warn('[Storage Cleanup Warning]', err?.code || err?.message);
      }
    }
  },

  async uploadAvatar(
    uid: string,
    blob: Blob,
    fileName = 'avatar.jpg',
    previousPath?: string,
    onProgress?: (percent: number) => void
  ): Promise<{ url: string; storagePath: string }> {
    assertAuthenticatedUid(uid);
    if (blob.size > MAX_PROFILE_IMAGE_BYTES) {
      throw new Error('Processed profile photo exceeds 5 MB.');
    }

    const contentType = blob.type && ALLOWED_IMAGE_TYPES.has(blob.type) ? blob.type : 'image/jpeg';
    const safeName = sanitizeFileName(fileName, 'avatar.jpg');
    const storagePath = `users/${uid}/avatar/${Date.now()}_${safeName}`;

    const url = await uploadBlobWithProgress(storagePath, blob, contentType, onProgress);

    if (previousPath && previousPath !== storagePath) {
      await this.deleteStoragePathSafe(previousPath);
    }

    return { url, storagePath };
  },

  async uploadCoverPhoto(
    uid: string,
    blob: Blob,
    fileName = 'cover.jpg',
    previousPath?: string,
    onProgress?: (percent: number) => void
  ): Promise<{ url: string; storagePath: string }> {
    assertAuthenticatedUid(uid);
    if (blob.size > MAX_PROFILE_IMAGE_BYTES) {
      throw new Error('Processed cover image exceeds 5 MB.');
    }

    const contentType = blob.type && ALLOWED_IMAGE_TYPES.has(blob.type) ? blob.type : 'image/jpeg';
    const safeName = sanitizeFileName(fileName, 'cover.jpg');
    const storagePath = `users/${uid}/cover/${Date.now()}_${safeName}`;

    const url = await uploadBlobWithProgress(storagePath, blob, contentType, onProgress);

    if (previousPath && previousPath !== storagePath) {
      await this.deleteStoragePathSafe(previousPath);
    }

    return { url, storagePath };
  },

  async uploadResumePdf(
    uid: string,
    file: File,
    previousPath?: string,
    onProgress?: (percent: number) => void
  ): Promise<UserResume> {
    assertAuthenticatedUid(uid);
    const validationError = validateResumePdfFile(file);
    if (validationError) {
      throw new Error(validationError);
    }

    const safeName = sanitizeFileName(file.name, 'resume.pdf');
    const storagePath = `users/${uid}/resume/${Date.now()}_${safeName}`;

    const url = await uploadBlobWithProgress(storagePath, file, 'application/pdf', onProgress);

    if (previousPath && previousPath !== storagePath) {
      await this.deleteStoragePathSafe(previousPath);
    }

    return {
      url,
      fileName: file.name,
      fileSize: file.size,
      contentType: 'application/pdf',
      storagePath,
      uploadedAt: new Date().toISOString()
    };
  }
};
