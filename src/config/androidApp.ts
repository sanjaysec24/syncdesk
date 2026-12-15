/**
 * Sync Desk Android APK Download Configuration
 *
 * Points directly to the hosted APK bundled in `public/downloads/syncdesk.apk`.
 * An optional valid `VITE_ANDROID_APK_URL` environment variable may override this
 * path, while empty or invalid env values safely fall back to `/downloads/syncdesk.apk`.
 */
export const SYNC_DESK_ANDROID_APK_URL = '/downloads/syncdesk.apk';

export const SYNC_DESK_ANDROID_APK_FILENAME = 'syncdesk.apk';

export type ApkDownloadResult =
  | { started: true; url: string }
  | { started: false; reason: 'missing_url' | 'invalid_url' };

export type ApkAvailabilityResult =
  | { available: true; url: string }
  | { available: false; reason: 'missing_url' | 'invalid_url' | 'unavailable'; message: string };

function readViteAndroidApkEnv(): string {
  const envUrl =
    typeof import.meta !== 'undefined'
      ? (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_ANDROID_APK_URL
      : undefined;

  return typeof envUrl === 'string' ? envUrl.trim() : '';
}

export function isValidApkDownloadUrl(rawUrl: string): boolean {
  const value = rawUrl.trim();
  if (!value) return false;

  // Reject bare hashes or javascript/data URLs
  if (value.startsWith('#') || /^(javascript|data|vbscript):/i.test(value)) {
    return false;
  }

  // Allow root-relative paths pointing directly to an .apk file (e.g. /downloads/syncdesk.apk)
  if (value.startsWith('/') && !value.startsWith('//')) {
    const cleanPath = value.split(/[?#]/)[0].toLowerCase();
    return cleanPath.endsWith('.apk');
  }

  try {
    const parsed = new URL(value);
    const isSecure =
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'));

    if (!isSecure) return false;

    const pathname = parsed.pathname.toLowerCase();
    const search = parsed.search.toLowerCase();

    return (
      pathname.endsWith('.apk') ||
      (pathname.includes('.apk') && (search.includes('alt=media') || search.includes('download')))
    );
  } catch {
    return false;
  }
}

export function getSyncDeskAndroidApkUrl(envOverride?: string): string {
  const envUrl = (envOverride ?? readViteAndroidApkEnv()).trim();
  if (envUrl && isValidApkDownloadUrl(envUrl)) {
    return envUrl;
  }

  return SYNC_DESK_ANDROID_APK_URL.trim();
}

export function isSameOriginApkPath(url: string): boolean {
  const trimmed = url.trim();
  return trimmed.startsWith('/') && !trimmed.startsWith('//');
}

export async function verifyApkAvailability(
  customUrl?: string,
  fetchImpl: typeof fetch = fetch
): Promise<ApkAvailabilityResult> {
  const targetUrl = (customUrl ?? getSyncDeskAndroidApkUrl()).trim();

  if (!targetUrl) {
    return {
      available: false,
      reason: 'missing_url',
      message: 'Sync Desk Android APK download link is not configured.'
    };
  }

  if (!isValidApkDownloadUrl(targetUrl)) {
    return {
      available: false,
      reason: 'invalid_url',
      message: 'Configured Android APK download link is invalid.'
    };
  }

  // Cross-origin URLs (e.g., CDN/GitHub releases) may not permit CORS HEAD requests;
  // allow the browser anchor download to proceed for validated external APK URLs.
  if (!isSameOriginApkPath(targetUrl)) {
    return { available: true, url: targetUrl };
  }

  try {
    const response = await fetchImpl(targetUrl, { method: 'HEAD', cache: 'no-store' });
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const contentLengthHeader = response.headers.get('content-length');
    const contentLength = contentLengthHeader !== null ? Number(contentLengthHeader) : null;

    const isHtmlFallback = contentType.includes('text/html');
    const isEmptyFile = contentLength !== null && Number.isFinite(contentLength) && contentLength <= 0;

    if (!response.ok || isHtmlFallback || isEmptyFile) {
      return {
        available: false,
        reason: 'unavailable',
        message: 'Unable to download Sync Desk APK. The APK file is currently unavailable.'
      };
    }

    return { available: true, url: targetUrl };
  } catch {
    return {
      available: false,
      reason: 'unavailable',
      message: 'Unable to download Sync Desk APK. Please check your connection and try again.'
    };
  }
}

export function triggerAndroidApkDownload(customUrl?: string): ApkDownloadResult {
  const targetUrl = (customUrl ?? getSyncDeskAndroidApkUrl()).trim();

  if (!targetUrl) {
    return { started: false, reason: 'missing_url' };
  }

  if (!isValidApkDownloadUrl(targetUrl)) {
    return { started: false, reason: 'invalid_url' };
  }

  if (typeof document === 'undefined' || !document.body) {
    return { started: false, reason: 'invalid_url' };
  }

  const link = document.createElement('a');
  link.href = targetUrl;
  link.download = SYNC_DESK_ANDROID_APK_FILENAME;
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return { started: true, url: targetUrl };
}
