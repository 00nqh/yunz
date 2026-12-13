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

export function formatCloudinaryErrorMessage(
  status: number,
  rawMessage: string
): string {
  const lower = String(rawMessage || '').toLowerCase();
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

  const endpoint = buildCloudinaryUploadUrl(cfg.cloudName, options.resourceType);
  const formData = new FormData();
  const ext =
    options.resourceType === 'image'
      ? 'jpg'
      : String(blob.type || '').includes('audio')
      ? 'mp3'
      : 'mp4';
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
