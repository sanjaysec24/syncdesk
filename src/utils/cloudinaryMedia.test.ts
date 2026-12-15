import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CLOUDINARY_MAX_IMAGE_BYTES,
  CLOUDINARY_IMAGE_ACCEPT,
  computeChatMessageType,
  convertImageToWebP,
  isCloudinaryMediaUrl,
  isSafeImageUrl,
  optimizeCloudinaryImageUrl,
  sanitizeCloudinaryFolder,
  toWebpFileName,
  trackReplacedCloudinaryAsset,
  validateCloudinaryImageFile
} from './cloudinaryMedia';

test('validateCloudinaryImageFile accepts JPEG, JPG, PNG, and WebP within 5 MB', () => {
  assert.equal(
    validateCloudinaryImageFile({ size: 200_000, type: 'image/jpeg', name: 'photo.jpg' }),
    null
  );
  assert.equal(
    validateCloudinaryImageFile({ size: 200_000, type: 'image/jpg', name: 'avatar.jpeg' }),
    null
  );
  assert.equal(
    validateCloudinaryImageFile({ size: 512_000, type: 'image/png', name: 'banner.png' }),
    null
  );
  assert.equal(
    validateCloudinaryImageFile({ size: 1_024_000, type: 'image/webp', name: 'group.webp' }),
    null
  );
  assert.equal(
    validateCloudinaryImageFile({
      size: CLOUDINARY_MAX_IMAGE_BYTES,
      type: 'image/png',
      name: 'exact-limit.png'
    }),
    null
  );
});

test('validateCloudinaryImageFile rejects GIF, SVG, PDF, empty files, and >5 MB files', () => {
  assert.match(
    validateCloudinaryImageFile({ size: 100_000, type: 'image/gif', name: 'anim.gif' }) || '',
    /JPEG, JPG, PNG, or WebP/i
  );
  assert.match(
    validateCloudinaryImageFile({ size: 100_000, type: 'image/svg+xml', name: 'icon.svg' }) || '',
    /JPEG, JPG, PNG, or WebP/i
  );
  assert.match(
    validateCloudinaryImageFile({ size: 100_000, type: 'application/pdf', name: 'doc.pdf' }) || '',
    /JPEG, JPG, PNG, or WebP/i
  );
  assert.match(
    validateCloudinaryImageFile({ size: 0, type: 'image/png', name: 'empty.png' }) || '',
    /empty/i
  );
  assert.match(
    validateCloudinaryImageFile({
      size: CLOUDINARY_MAX_IMAGE_BYTES + 1,
      type: 'image/jpeg',
      name: 'huge.jpg'
    }) || '',
    /5 MB/i
  );
  assert.equal(CLOUDINARY_IMAGE_ACCEPT.includes('gif'), false);
});

test('isSafeImageUrl and isCloudinaryMediaUrl enforce safe HTTPS or relative paths', () => {
  assert.equal(isSafeImageUrl(''), true);
  assert.equal(isSafeImageUrl('https://res.cloudinary.com/demo/image/upload/v1/sample.webp'), true);
  assert.equal(isSafeImageUrl('/idealab-logo.png'), true);
  assert.equal(isSafeImageUrl('//evil.example/img.png'), false);
  assert.equal(isSafeImageUrl('http://res.cloudinary.com/demo/image/upload/sample.png'), false);
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('data:image/png;base64,abc'), false);

  assert.equal(
    isCloudinaryMediaUrl('https://res.cloudinary.com/demo/image/upload/v1/syncdesk/avatar.jpg'),
    true
  );
  assert.equal(isCloudinaryMediaUrl('https://example.com/avatar.jpg'), false);
});

test('computeChatMessageType classifies text, image, and text_image accurately', () => {
  assert.equal(computeChatMessageType('Hello team', ''), 'text');
  assert.equal(computeChatMessageType('   ', 'https://res.cloudinary.com/demo/a.png'), 'image');
  assert.equal(
    computeChatMessageType('See prototype snapshot', 'https://res.cloudinary.com/demo/a.png'),
    'text_image'
  );
});

test('sanitizeCloudinaryFolder and trackReplacedCloudinaryAsset behave safely', () => {
  assert.equal(
    sanitizeCloudinaryFolder('/users/uid-123//avatar?bad/'),
    'users/uid-123/avatar-bad'
  );
  assert.deepEqual(trackReplacedCloudinaryAsset('', 'next-id'), {
    retainedOldPublicId: null,
    requiresBackendCleanup: false
  });
  assert.deepEqual(trackReplacedCloudinaryAsset('old-id', 'new-id'), {
    retainedOldPublicId: 'old-id',
    requiresBackendCleanup: true
  });
});

test('Architecture invariants: no Firebase Storage image uploads and Firestore rules support new Cloudinary metadata', () => {
  const root = process.cwd();
  const deskServiceSrc = fs.readFileSync(path.join(root, 'src/services/deskService.ts'), 'utf8');
  const profileMediaSrc = fs.readFileSync(
    path.join(root, 'src/services/profileMediaService.ts'),
    'utf8'
  );
  const rulesSrc = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');

  assert.equal(deskServiceSrc.includes('firebase/storage'), false);
  assert.equal(profileMediaSrc.includes('uploadAvatar'), true);
  assert.equal(profileMediaSrc.includes('cloudinaryService.uploadImage'), true);

  for (const requiredToken of [
    'avatarPublicId',
    'coverPhotoPublicId',
    'coverImage',
    'coverImagePublicId',
    'messageType'
  ]) {
    assert.equal(
      rulesSrc.includes(requiredToken),
      true,
      `Expected firestore.rules to validate ${requiredToken}`
    );
  }
});

test('optimizeCloudinaryImageUrl applies f_auto,q_auto safely and leaves non-Cloudinary URLs unchanged', () => {
  assert.equal(optimizeCloudinaryImageUrl(''), '');
  assert.equal(optimizeCloudinaryImageUrl('/sd.webp'), '/sd.webp');
  assert.equal(optimizeCloudinaryImageUrl('blob:https://example.com/123'), 'blob:https://example.com/123');
  assert.equal(
    optimizeCloudinaryImageUrl('https://example.com/photo.jpg'),
    'https://example.com/photo.jpg'
  );

  assert.equal(
    optimizeCloudinaryImageUrl('https://res.cloudinary.com/demo/image/upload/v171000000/syncdesk/avatar.jpg'),
    'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v171000000/syncdesk/avatar.jpg'
  );
  assert.equal(
    optimizeCloudinaryImageUrl('https://res.cloudinary.com/demo/image/upload/sample.png'),
    'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/sample.png'
  );
  assert.equal(
    optimizeCloudinaryImageUrl('https://res.cloudinary.com/demo/image/upload/c_fill,w_400/v1/sample.jpg'),
    'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/c_fill,w_400/v1/sample.jpg'
  );
  assert.equal(
    optimizeCloudinaryImageUrl('https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v1/sample.jpg'),
    'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/v1/sample.jpg'
  );
});

test('toWebpFileName converts raster extensions to .webp cleanly', () => {
  assert.equal(toWebpFileName('photo.jpg'), 'photo.webp');
  assert.equal(toWebpFileName('banner.JPEG'), 'banner.webp');
  assert.equal(toWebpFileName('logo.png'), 'logo.webp');
  assert.equal(toWebpFileName('already.webp'), 'already.webp');
  assert.equal(toWebpFileName('avatar'), 'avatar.webp');
});

test('convertImageToWebP skips re-encoding existing WebP and converts PNG/JPG via canvas with failure guard', async () => {
  const existingWebp = new Blob([new Uint8Array([0x52, 0x49, 0x46, 0x46])], { type: 'image/webp' });
  const skipResult = await convertImageToWebP(existingWebp, { fileName: 'group.webp' });
  assert.equal(skipResult.converted, false);
  assert.equal(skipResult.fileName, 'group.webp');
  assert.equal(skipResult.blob, existingWebp);

  const prevDoc = (globalThis as { document?: unknown }).document;
  const prevBitmap = (globalThis as { createImageBitmap?: unknown }).createImageBitmap;

  let clearedAlpha = false;
  let requestedMime = '';
  let requestedQuality = 0;

  (globalThis as { createImageBitmap?: unknown }).createImageBitmap = async () => ({
    width: 320,
    height: 180,
    close: () => {}
  });
  (globalThis as { document?: unknown }).document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        clearRect: () => {
          clearedAlpha = true;
        },
        drawImage: () => {},
        imageSmoothingEnabled: false,
        imageSmoothingQuality: 'low'
      }),
      toBlob: (cb: (b: Blob | null) => void, mime: string, quality: number) => {
        requestedMime = mime;
        requestedQuality = quality;
        cb(new Blob([new Uint8Array([0x52, 0x49, 0x46, 0x46])], { type: 'image/webp' }));
      }
    })
  };

  try {
    const pngBlob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/png' });
    const converted = await convertImageToWebP(pngBlob, { fileName: 'transparent-logo.png' });
    assert.equal(converted.converted, true);
    assert.equal(converted.fileName, 'transparent-logo.webp');
    assert.equal(converted.blob.type, 'image/webp');
    assert.equal(converted.width, 320);
    assert.equal(converted.height, 180);
    assert.equal(clearedAlpha, true);
    assert.equal(requestedMime, 'image/webp');
    assert.ok(requestedQuality >= 0.8 && requestedQuality <= 0.9);

    // If canvas produces non-WebP (browser fallback or corruption), must throw rather than upload
    (globalThis as { document?: unknown }).document = {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({
          clearRect: () => {},
          drawImage: () => {}
        }),
        toBlob: (cb: (b: Blob | null) => void) => {
          cb(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }));
        }
      })
    };

    await assert.rejects(
      () => convertImageToWebP(pngBlob, { fileName: 'broken.png' }),
      /Unable to convert image to WebP/i
    );
  } finally {
    (globalThis as { document?: unknown }).document = prevDoc;
    (globalThis as { createImageBitmap?: unknown }).createImageBitmap = prevBitmap;
  }
});

test('WebP migration invariants: public WebP files exist with valid RIFF/WEBP headers and uploaders enforce WebP', () => {
  const root = process.cwd();
  for (const rel of ['public/sd.webp', 'public/sec.webp', 'public/il.webp']) {
    const buf = fs.readFileSync(path.join(root, rel));
    assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', `${rel} should start with RIFF`);
    assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', `${rel} should have WEBP header`);
  }

  const cloudinarySvcSrc = fs.readFileSync(
    path.join(root, 'src/services/cloudinaryService.ts'),
    'utf8'
  );
  const cropModalSrc = fs.readFileSync(
    path.join(root, 'src/components/profile/ImageCropModal.tsx'),
    'utf8'
  );

  assert.equal(cloudinarySvcSrc.includes('convertImageToWebP'), true);
  assert.equal(cropModalSrc.includes("'image/webp'"), true);
});

