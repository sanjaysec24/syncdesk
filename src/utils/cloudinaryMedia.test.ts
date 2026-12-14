import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CLOUDINARY_MAX_IMAGE_BYTES,
  CLOUDINARY_IMAGE_ACCEPT,
  computeChatMessageType,
  isCloudinaryMediaUrl,
  isSafeImageUrl,
  sanitizeCloudinaryFolder,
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
