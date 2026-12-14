import type { SampleItem } from '../types';

export type CloudinaryResourceType = 'video' | 'image';

export interface CloudinaryConfig {
  cloudName: string;
  uploadPreset: string;
}

export interface CloudinaryUploadResult {
  secureUrl: string;
  posterUrl?: string;
  duration?: number;
}

const SLUG_REGEX = /^[a-zA-Z0-9_-]+$/;

export function sanitizeCloudinaryConfig(
  cloudName?: string,
  uploadPreset?: string
): CloudinaryConfig {
  const cleanCloud = String(cloudName || '').trim();
  const cleanPreset = String(uploadPreset || '').trim();
  return {
    cloudName: SLUG_REGEX.test(cleanCloud) ? cleanCloud.slice(0, 80) : '',
    uploadPreset: SLUG_REGEX.test(cleanPreset) ? cleanPreset.slice(0, 100) : '',
  };
}

export function isCloudinaryConfigured(
  cloudName?: string,
  uploadPreset?: string
): boolean {
  const cfg = sanitizeCloudinaryConfig(cloudName, uploadPreset);
  return cfg.cloudName.length > 0 && cfg.uploadPreset.length > 0;
}

export function buildCloudinaryUploadUrl(
  cloudName: string,
  resourceType: CloudinaryResourceType
): string {
  const safeName = String(cloudName || '').trim();
  if (!SLUG_REGEX.test(safeName)) {
    throw new Error('Cloud Name Cloudinary không hợp lệ.');
  }
  return `https://api.cloudinary.com/v1_1/${encodeURIComponent(
    safeName
  )}/${resourceType}/upload`;
}

export function deriveCloudinaryVideoPosterUrl(videoSecureUrl: string): string {
  const raw = String(videoSecureUrl || '').trim();
  if (!/^https:\/\/res\.cloudinary\.com\//i.test(raw)) return '';
  if (!raw.includes('/video/upload/')) return '';
  const withTransform = raw.replace(
    '/video/upload/',
    '/video/upload/so_0,f_jpg,q_auto,w_480/'
  );
  return withTransform.replace(/\.(mp4|mov|webm|m4v)(\?.*)?$/i, '.jpg');
}

/**
 * Derives a mobile-friendly H.264 preview stream (max 480px wide, auto quality)
 * from a raw Cloudinary video URL so iOS Safari never blows its GPU decoder RAM
 * trying to decode full 1080p/4K 60fps clips inside small showcase cards.
 */
export function deriveCloudinaryOptimizedVideoUrl(
  videoSecureUrl: string,
  maxWidth = 480
): string {
  const raw = String(videoSecureUrl || '').trim();
  if (!raw) return '';
  if (!/^https:\/\/res\.cloudinary\.com\//i.test(raw)) return raw;
  const marker = '/video/upload/';
  const idx = raw.indexOf(marker);
  if (idx === -1) return raw;
  if (/\.(mp3|m4a|wav|ogg|aac)(\?.*)?$/i.test(raw)) return raw;
  const after = raw.slice(idx + marker.length);
  // Skip if already transformed (doesn't start directly with version segment v12345/)
  if (!/^v\d+\//i.test(after)) return raw;
  const clampedW = Math.max(240, Math.min(720, Math.floor(maxWidth)));
  return `${raw.slice(0, idx + marker.length)}c_limit,w_${clampedW},q_auto:good,f_mp4/${after}`;
}

export function selectLocalSamplesNeedingCloudSync(
  samples: SampleItem[]
): SampleItem[] {
  return samples.filter((s) => {
    if (s.isDemo) return false;
    const hasLocalVideoWithoutUrl = Boolean(s.hasIdbVideo && !s.videoUrl);
    const hasLocalQrWithoutUrls = Boolean(
      (s.codeType === 'skill_qr' || s.codeType === 'idea_qr') &&
        Array.isArray(s.qrKeys) &&
        s.qrKeys.length > 0 &&
        (!Array.isArray(s.qrUrls) || s.qrUrls.length === 0)
    );
    const notSyncedYet = !s.isCloudSynced;
    return notSyncedYet || hasLocalVideoWithoutUrl || hasLocalQrWithoutUrls;
  });
}

export const MAX_CLOUDINARY_FREE_BYTES = 100 * 1024 * 1024;

const ALLOWED_MEDIA_EXTENSIONS = new Set([
  'mp4',
  'mov',
  'm4v',
  'webm',
  'mp3',
  'm4a',
  'wav',
  'ogg',
  'aac',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
]);

export function inferUploadFileExtension(
  blob: Blob,
  resourceType: CloudinaryResourceType,
  fallbackFileName?: string
): string {
  const nameMatch = String(fallbackFileName || '')
    .trim()
    .toLowerCase()
    .match(/\.([a-z0-9]{2,5})$/);
  if (nameMatch && ALLOWED_MEDIA_EXTENSIONS.has(nameMatch[1])) {
    return nameMatch[1];
  }
  const mime = String(blob?.type || '').toLowerCase();
  if (resourceType === 'image') {
    if (mime.includes('png')) return 'png';
    if (mime.includes('webp')) return 'webp';
    return 'jpg';
  }
  if (mime.includes('mpeg') || mime.includes('mp3')) return 'mp3';
  if (mime.includes('mp4') && mime.includes('audio')) return 'm4a';
  if (mime.includes('wav')) return 'wav';
  if (mime.includes('ogg')) return 'ogg';
  if (mime.includes('aac')) return 'aac';
  if (mime.includes('quicktime')) return 'mov';
  if (mime.includes('webm')) return 'webm';
  return 'mp4';
}

export function formatCloudinaryErrorMessage(
  status: number,
  rawMessage: string
): string {
  const lower = String(rawMessage || '').toLowerCase();
  if (lower.includes('empty file')) {
    return 'Tệp tải lên bị rỗng (0 KB) hoặc iPhone chưa tải xong tệp từ iCloud/Tệp về máy. Hãy kiểm tra mở thử tệp trên máy rồi chọn lại nhé!';
  }
  if (lower.includes('upload preset must be whitelisted') || lower.includes('unsigned')) {
    return 'Upload Preset trên Cloudinary chưa chọn chế độ "Unsigned". Hãy vào Cloudinary → Settings → Upload → sửa Signing Mode thành Unsigned.';
  }
  if (lower.includes('upload preset not found') || lower.includes('preset')) {
    return 'Không tìm thấy Upload Preset trên Cloudinary. Hãy kiểm tra lại đúng tên Preset bạn đã tạo.';
  }
  if (status === 401 || status === 404 || lower.includes('cloud_name') || lower.includes('invalid cloud name')) {
    return 'Cloud Name không đúng. Hãy kiểm tra lại Cloud Name trên trang chủ Cloudinary.';
  }
  if (lower.includes('file size too large') || status === 413) {
    return 'File quá lớn vượt giới hạn tải lên miễn phí của Cloudinary (tối đa 100MB/video).';
  }
  if (lower.includes('invalid video file') || lower.includes('unsupported video format')) {
    return 'Định dạng video/nhạc này không hợp lệ hoặc bị lỗi. Hãy thử đổi sang tệp .mp3 / .m4a / .mp4 khác nhé!';
  }
  return rawMessage
    ? `Lỗi tải lên Cloudinary: ${rawMessage}`
    : `Không thể tải lên Cloudinary (mã lỗi ${status}).`;
}

export async function uploadBlobToCloudinary(
  blob: Blob,
  options: {
    cloudName: string;
    uploadPreset: string;
    resourceType: CloudinaryResourceType;
    fileName?: string;
    folder?: string;
  }
): Promise<CloudinaryUploadResult> {
  const cfg = sanitizeCloudinaryConfig(options.cloudName, options.uploadPreset);
  if (!cfg.cloudName || !cfg.uploadPreset) {
    throw new Error(
      'Chưa cài đặt Cloud Name và Upload Preset Cloudinary trong tab Tuỳ Chỉnh.'
    );
  }

  if (!blob || blob.size <= 0) {
    throw new Error(
      'Tệp tải lên bị rỗng (0 KB). Có thể tệp tải về bị lỗi hoặc chưa tải xong — hãy kiểm tra mở thử tệp trên máy rồi chọn lại nhé!'
    );
  }

  if (blob.size > MAX_CLOUDINARY_FREE_BYTES) {
    throw new Error(
      'File quá lớn vượt giới hạn tải lên miễn phí của Cloudinary (tối đa 100MB).'
    );
  }

  // Verify the browser can actually read bytes from the File/Blob (catches iOS iCloud placeholder handles)
  try {
    const probe = await blob.slice(0, Math.min(16, blob.size)).arrayBuffer();
    if (probe.byteLength === 0) {
      throw new Error('EMPTY_READ');
    }
  } catch {
    throw new Error(
      'Không đọc được dữ liệu từ tệp này (có thể tệp đang nằm trên iCloud hoặc bị lỗi 0 KB). Hãy tải tệp về bộ nhớ máy rồi chọn lại nhé!'
    );
  }

  const endpoint = buildCloudinaryUploadUrl(cfg.cloudName, options.resourceType);
  const formData = new FormData();
  const ext = inferUploadFileExtension(blob, options.resourceType, options.fileName);
  const safeFileName = options.fileName || `vdc_${Date.now()}.${ext}`;
  formData.append('file', blob, safeFileName);
  formData.append('upload_preset', cfg.uploadPreset);
  if (options.folder) {
    formData.append('folder', options.folder);
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    body: formData,
  });

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (!response.ok) {
    const errObj = payload.error as { message?: string } | undefined;
    const rawMsg =
      typeof errObj?.message === 'string'
        ? errObj.message
        : typeof payload.message === 'string'
        ? payload.message
        : '';
    throw new Error(formatCloudinaryErrorMessage(response.status, rawMsg));
  }

  const secureUrl =
    typeof payload.secure_url === 'string' ? payload.secure_url.trim() : '';
  if (!/^https?:\/\//i.test(secureUrl)) {
    throw new Error('Cloudinary không trả về đường link hợp lệ.');
  }

  const duration =
    typeof payload.duration === 'number' && Number.isFinite(payload.duration)
      ? Number(payload.duration.toFixed(2))
      : undefined;

  return {
    secureUrl,
    posterUrl:
      options.resourceType === 'video'
        ? deriveCloudinaryVideoPosterUrl(secureUrl)
        : undefined,
    duration,
  };
}
