import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import {
  getSyncDeskAndroidApkUrl,
  isValidApkDownloadUrl,
  SYNC_DESK_ANDROID_APK_FILENAME,
  SYNC_DESK_ANDROID_APK_URL,
  triggerAndroidApkDownload,
  verifyApkAvailability
} from './androidApp';

test('non-empty public/downloads/syncdesk.apk binary asset exists', () => {
  const apkPath = path.resolve(process.cwd(), 'public/downloads/syncdesk.apk');
  assert.strictEqual(fs.existsSync(apkPath), true, 'Expected public/downloads/syncdesk.apk to exist');

  const stat = fs.statSync(apkPath);
  assert.ok(stat.size > 1024 * 1024, `Expected real APK binary (>1MB), got ${stat.size} bytes`);

  const header = Buffer.alloc(4);
  const fd = fs.openSync(apkPath, 'r');
  try {
    fs.readSync(fd, header, 0, 4, 0);
  } finally {
    fs.closeSync(fd);
  }
  // APK files are ZIP archives starting with PK\x03\x04
  assert.deepStrictEqual(header, Buffer.from([0x50, 0x4b, 0x03, 0x04]));
});

test('getSyncDeskAndroidApkUrl defaults to /downloads/syncdesk.apk and ignores empty or invalid env overrides', () => {
  assert.strictEqual(SYNC_DESK_ANDROID_APK_URL, '/downloads/syncdesk.apk');
  assert.strictEqual(getSyncDeskAndroidApkUrl(''), '/downloads/syncdesk.apk');
  assert.strictEqual(getSyncDeskAndroidApkUrl('   '), '/downloads/syncdesk.apk');
  assert.strictEqual(getSyncDeskAndroidApkUrl('https://syncdesk.example.com/'), '/downloads/syncdesk.apk');
  assert.strictEqual(getSyncDeskAndroidApkUrl('javascript:alert(1)'), '/downloads/syncdesk.apk');

  const customValid = 'https://github.com/org/sync-desk/releases/latest/download/syncdesk.apk';
  assert.strictEqual(getSyncDeskAndroidApkUrl(customValid), customValid);
});

test('isValidApkDownloadUrl rejects empty, hash, script, and plain website URLs', () => {
  assert.strictEqual(isValidApkDownloadUrl(''), false);
  assert.strictEqual(isValidApkDownloadUrl('   '), false);
  assert.strictEqual(isValidApkDownloadUrl('#'), false);
  assert.strictEqual(isValidApkDownloadUrl('javascript:alert(1)'), false);
  assert.strictEqual(isValidApkDownloadUrl('https://syncdesk.example.com/'), false);
  assert.strictEqual(isValidApkDownloadUrl('http://insecure.example.com/syncdesk.apk'), false);
});

test('isValidApkDownloadUrl accepts /downloads/syncdesk.apk and valid HTTPS APK URLs', () => {
  assert.strictEqual(isValidApkDownloadUrl('/downloads/syncdesk.apk'), true);
  assert.strictEqual(
    isValidApkDownloadUrl('https://github.com/org/sync-desk/releases/latest/download/syncdesk.apk'),
    true
  );
  assert.strictEqual(
    isValidApkDownloadUrl('https://firebasestorage.googleapis.com/v0/b/sec-idealab.appspot.com/o/syncdesk.apk?alt=media'),
    true
  );
});

test('verifyApkAvailability passes for valid binary APK response and fails on 404 or SPA HTML fallback', async () => {
  const okRes = await verifyApkAvailability('/downloads/syncdesk.apk', async () =>
    new Response(null, {
      status: 200,
      headers: {
        'content-type': 'application/vnd.android.package-archive',
        'content-length': '12582912'
      }
    })
  );
  assert.deepStrictEqual(okRes, { available: true, url: '/downloads/syncdesk.apk' });

  const notFoundRes = await verifyApkAvailability('/downloads/syncdesk.apk', async () =>
    new Response(null, { status: 404 })
  );
  assert.strictEqual(notFoundRes.available, false);

  const htmlFallbackRes = await verifyApkAvailability('/downloads/syncdesk.apk', async () =>
    new Response(null, {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8', 'content-length': '2048' }
    })
  );
  assert.strictEqual(htmlFallbackRes.available, false);
});

test('triggerAndroidApkDownload invokes anchor download without navigating when given /downloads/syncdesk.apk', () => {
  const appended: Array<Record<string, unknown>> = [];
  const removed: Array<Record<string, unknown>> = [];
  let clicked = false;

  const prevDocument = (globalThis as { document?: unknown }).document;
  (globalThis as { document: unknown }).document = {
    createElement: (tag: string) => {
      assert.strictEqual(tag, 'a');
      return {
        href: '',
        download: '',
        rel: '',
        style: { display: '' },
        click: () => {
          clicked = true;
        }
      };
    },
    body: {
      appendChild: (node: Record<string, unknown>) => {
        appended.push(node);
      },
      removeChild: (node: Record<string, unknown>) => {
        removed.push(node);
      }
    }
  };

  try {
    const result = triggerAndroidApkDownload('/downloads/syncdesk.apk');
    assert.deepStrictEqual(result, { started: true, url: '/downloads/syncdesk.apk' });
    assert.strictEqual(clicked, true);
    assert.strictEqual(appended.length, 1);
    assert.strictEqual(removed.length, 1);
    assert.strictEqual(appended[0].href, '/downloads/syncdesk.apk');
    assert.strictEqual(appended[0].download, SYNC_DESK_ANDROID_APK_FILENAME);
    assert.strictEqual(appended[0].rel, 'noopener noreferrer');
  } finally {
    (globalThis as { document?: unknown }).document = prevDocument;
  }
});
