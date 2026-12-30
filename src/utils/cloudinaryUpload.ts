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

const bypassedTransformClouds = new Set<string>();
const BYPASSED_CLOUDS_STORAGE_KEY = 'vdc_bypassed_cloudinary_transforms_v1';
export const CLOUDINARY_TRANSFORM_BYPASS_EVENT =
  'vdc:cloudinary-transform-bypass';

function hydrateBypassedCloudsFromSession(): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.sessionStorage.getItem(BYPASSED_CLOUDS_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      parsed.forEach((item) => {
        if (typeof item === 'string' && item.trim()) {
          bypassedTransformClouds.add(item.trim().toLowerCase());
        }
      });
    }
  } catch {
    // Ignore sessionStorage errors in restricted WebViews
  }
}

hydrateBypassedCloudsFromSession();

export function extractCloudinaryCloudName(mediaUrl: string): string {
  const raw = String(mediaUrl || '').trim();
  const match = raw.match(/^https:\/\/res\.cloudinary\.com\/([a-zA-Z0-9_-]+)\//i);
  return match ? match[1].toLowerCase() : '';
}

export function markCloudinaryVideoTransformFailed(mediaUrl: string): void {
  const cloud = extractCloudinaryCloudName(mediaUrl);
  if (!cloud) return;
  const isNew = !bypassedTransformClouds.has(cloud);
  bypassedTransformClouds.add(cloud);
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(
        BYPASSED_CLOUDS_STORAGE_KEY,
        JSON.stringify(Array.from(bypassedTransformClouds))
      );
    } catch {
      // Ignore sessionStorage quota/privacy errors
    }
    if (isNew && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent(CLOUDINARY_TRANSFORM_BYPASS_EVENT, {
          detail: { cloud },
        })
      );
    }
  }
}

export function isCloudinaryVideoTransformBypassed(mediaUrl: string): boolean {
  const cloud = extractCloudinaryCloudName(mediaUrl);
  return cloud ? bypassedTransformClouds.has(cloud) : false;
}

export function resetCloudinaryTransformBypassForTests(): void {
  bypassedTransformClouds.clear();
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(BYPASSED_CLOUDS_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
}

export function isDerivedCloudinaryVideoPosterUrl(mediaUrl?: string): boolean {
  const raw = String(mediaUrl || '').trim();
  return (
    /^https:\/\/res\.cloudinary\.com\//i.test(raw) &&
    raw.includes('/video/upload/') &&
    /\.(jpg|jpeg|png|webp)(\?.*)?$/i.test(raw)
  );
}

export function stripCloudinaryTransformations(mediaUrl: string): string {
  const raw = String(mediaUrl || '').trim();
  if (!/^https:\/\/res\.cloudinary\.com\//i.test(raw)) return raw;
  return raw.replace(
    /\/(video|image|raw)\/upload\/(?:[^/]+\/)*(v\d+\/)/i,
    '/$1/upload/$2'
  );
}

export function isCloudinaryUrlOnDifferentCloud(
  mediaUrl?: string,
  activeCloudName?: string
): boolean {
  const cleanActive = sanitizeCloudinaryConfig(activeCloudName, 'preset').cloudName.toLowerCase();
  if (!cleanActive) return false;
  const urlCloud = extractCloudinaryCloudName(String(mediaUrl || ''));
  return Boolean(urlCloud && urlCloud !== cleanActive);
}

export function selectSamplesOnOtherClouds(
  samples: SampleItem[],
  activeCloudName?: string
): SampleItem[] {
  const cleanActive = sanitizeCloudinaryConfig(activeCloudName, 'preset').cloudName.toLowerCase();
  if (!cleanActive) return [];
  return samples.filter((s) => {
    if (s.isDemo) return false;
    if (isCloudinaryUrlOnDifferentCloud(s.videoUrl, cleanActive)) return true;
    if (
      !isDerivedCloudinaryVideoPosterUrl(s.thumbUrl) &&
      isCloudinaryUrlOnDifferentCloud(s.thumbUrl, cleanActive)
    ) {
      return true;
    }
    if (
      Array.isArray(s.qrUrls) &&
      s.qrUrls.some((u) => isCloudinaryUrlOnDifferentCloud(u, cleanActive))
    ) {
      return true;
    }
    return false;
  });
}

export function pollHasVideosOnOtherClouds(
  poll: { leftVideoUrl?: string; rightVideoUrl?: string },
  activeCloudName?: string
): boolean {
  return (
    isCloudinaryUrlOnDifferentCloud(poll.leftVideoUrl, activeCloudName) ||
    isCloudinaryUrlOnDifferentCloud(poll.rightVideoUrl, activeCloudName)
  );
}

/**
 * Derives a single canonical mobile-friendly H.264 preview stream (360px wide, q_auto:eco)
 * from a raw Cloudinary video URL so:
 * 1) Cloudinary only transcodes ONE cached preview variant per video across mobile, desktop & modals
 *    (saving ~70% of monthly video transformation credits).
 * 2) Bandwidth per view drops by ~90% so free 25-credit accounts do not hit usage disablement.
 * Automatically falls back to raw delivery if transformations are bypassed.
 */
export function deriveCloudinaryOptimizedVideoUrl(
  videoSecureUrl: string,
  maxWidth = 360
): string {
  const raw = String(videoSecureUrl || '').trim();
  if (!raw) return '';
  if (!/^https:\/\/res\.cloudinary\.com\//i.test(raw)) return raw;
  if (isCloudinaryVideoTransformBypassed(raw)) return raw;
  const marker = '/video/upload/';
  const idx = raw.indexOf(marker);
  if (idx === -1) return raw;
  if (/\.(mp3|m4a|wav|ogg|aac)(\?.*)?$/i.test(raw)) return raw;
  const after = raw.slice(idx + marker.length);
  // Skip if already transformed (doesn't start directly with version segment v12345/)
  if (!/^v\d+\//i.test(after)) return raw;
  const clampedW = Math.max(240, Math.min(720, Math.floor(maxWidth)));
  return `${raw.slice(0, idx + marker.length)}c_limit,w_${clampedW},q_auto:eco,f_mp4/${after}`;
}

/**
 * Converts a Cloudinary `/video/upload/` music URL uploaded from a video container (`.mp4`, `.mov`, `.webm`, etc.)
 * into a pure `audio/mpeg` (`f_mp3`) stream so:
 * 1) iOS Safari `<audio>` never rejects `Content-Type: video/mp4;codecs=avc1` (`NotSupportedError`).
 * 2) Visitors stream pure audio from byte 0 without downloading video frames or seeking to a trailing MP4 `moov` atom.
 */
export function deriveCloudinaryAudioStreamUrl(mediaSecureUrl: string): string {
  const raw = String(mediaSecureUrl || '').trim();
  if (!raw) return '';
  if (!/^https:\/\/res\.cloudinary\.com\//i.test(raw)) return raw;
  if (isCloudinaryVideoTransformBypassed(raw)) return raw;
  const marker = '/video/upload/';
  const idx = raw.indexOf(marker);
  if (idx === -1) return raw;
  if (/\.(mp3|m4a|wav|ogg|aac)(\?.*)?$/i.test(raw)) return raw;
  const after = raw.slice(idx + marker.length);
  if (!/^v\d+\//i.test(after)) return raw;
  const mp3After = /\.[a-z0-9]{2,5}(\?.*)?$/i.test(after)
    ? after.replace(/\.[a-z0-9]{2,5}(\?.*)?$/i, '.mp3$1')
    : `${after}.mp3`;
  return `${raw.slice(0, idx + marker.length)}f_mp3/${mp3After}`;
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

export interface BatchVideoCandidate {
  index: number;
  fileName: string;
  duration: number;
}

export interface BatchMatchedPair {
  candidateIndex: number;
  sample: SampleItem;
  reason: 'name_and_duration' | 'name_only' | 'unique_duration';
}

export interface BatchVideoMatchSummary {
  matches: BatchMatchedPair[];
  skippedCount: number;
}

export function normalizeVideoMatchName(rawName?: string): string {
  const withoutExt = String(rawName || '')
    .trim()
    .replace(/\.[a-z0-9]{2,5}$/i, '');
  return withoutExt
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripDuplicateCopySuffix(normalizedName: string): string {
  return normalizedName.replace(/\s*\(\d+\)$/, '').trim();
}

export function isGenericCameraRollName(normalizedName: string): boolean {
  if (!normalizedName) return true;
  return /^(img_\d+|trim\.[a-z0-9_-]+|video_\d+|rpreplay_final\d+|pxl_\d+|mov_\d+|[0-9a-f]{8}-[0-9a-f0-9-]{16,})$/i.test(
    normalizedName
  );
}

export function isDefaultAlightExportTitle(normalizedTitle: string): boolean {
  return /^(phần tử( mới)?(\s+\d+)?|tên dự án(\s+\d+)?|new project(\s+\d+)?|project(\s+\d+)?)$/i.test(
    normalizedTitle
  );
}

function parseSampleCodeOrder(code?: string): number {
  const m = String(code || '').match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

/**
 * Automatically pairs a multi-selected batch of iPhone Album videos against
 * samples still on an old/disabled Cloudinary account:
 * - Pass 1: Exact Unicode-NFC filename match + closest duration within ±0.35s (or legacy 3s default).
 * - Pass 2: Exact Unicode-NFC filename match (including iOS "(1)" copy suffix fallback) for non-generic names.
 * - Pass 3: Unique exact duration fingerprint (±0.08s) for custom-renamed samples (e.g. 27.23s, 20.2s, 17.03s, 3.48s)
 *   while refusing to duration-guess short default-titled Alight Motion drafts so unrelated clips never overwrite wrong skills.
 */
export function matchBatchVideoFilesToSamples(
  candidates: BatchVideoCandidate[],
  targetSamples: SampleItem[]
): BatchVideoMatchSummary {
  const usedCandidates = new Set<number>();
  const usedSampleIds = new Set<string>();
  const matches: BatchMatchedPair[] = [];

  const sortedSamples = [...targetSamples].sort(
    (a, b) => parseSampleCodeOrder(b.code) - parseSampleCodeOrder(a.code)
  );

  // Pass 1: Exact normalized filename + close duration
  interface PotentialPair {
    cand: BatchVideoCandidate;
    sample: SampleItem;
    diff: number;
    isLegacyThreeSec: boolean;
    sampleOrder: number;
  }

  const pass1Pairs: PotentialPair[] = [];
  for (const cand of candidates) {
    const cNorm = normalizeVideoMatchName(cand.fileName);
    const cStripped = stripDuplicateCopySuffix(cNorm);
    if (!cNorm || isGenericCameraRollName(cNorm)) continue;

    for (const sample of sortedSamples) {
      const sNorm = normalizeVideoMatchName(sample.title);
      if (!sNorm) continue;
      if (cNorm !== sNorm && cStripped !== sNorm) continue;

      const sDur = Number(sample.duration) || 0;
      const cDur = Number(cand.duration) || 0;
      const isLegacyThreeSec = sDur === 3;
      const diff = cDur > 0 && sDur > 0 ? Math.abs(cDur - sDur) : 999;
      if (diff <= 0.35 || isLegacyThreeSec) {
        pass1Pairs.push({
          cand,
          sample,
          diff: cNorm === sNorm ? diff : diff + 0.05,
          isLegacyThreeSec,
          sampleOrder: parseSampleCodeOrder(sample.code),
        });
      }
    }
  }

  pass1Pairs.sort((a, b) => {
    if (a.isLegacyThreeSec !== b.isLegacyThreeSec) {
      return a.isLegacyThreeSec ? 1 : -1;
    }
    if (Math.abs(a.diff - b.diff) > 0.01) {
      return a.diff - b.diff;
    }
    return b.sampleOrder - a.sampleOrder;
  });

  for (const p of pass1Pairs) {
    if (
      usedCandidates.has(p.cand.index) ||
      usedSampleIds.has(p.sample.id)
    ) {
      continue;
    }
    usedCandidates.add(p.cand.index);
    usedSampleIds.add(p.sample.id);
    matches.push({
      candidateIndex: p.cand.index,
      sample: p.sample,
      reason: p.isLegacyThreeSec ? 'name_only' : 'name_and_duration',
    });
  }

  // Pass 2: Exact normalized filename fallback even if duration metadata differed > 0.35s
  for (const sample of sortedSamples) {
    if (usedSampleIds.has(sample.id)) continue;
    const sNorm = normalizeVideoMatchName(sample.title);
    if (!sNorm || isGenericCameraRollName(sNorm)) continue;

    let bestCand: BatchVideoCandidate | null = null;
    let bestDiff = Infinity;
    for (const cand of candidates) {
      if (usedCandidates.has(cand.index)) continue;
      const cNorm = normalizeVideoMatchName(cand.fileName);
      const cStripped = stripDuplicateCopySuffix(cNorm);
      if (cNorm === sNorm || cStripped === sNorm) {
        const diff =
          cand.duration > 0 && sample.duration > 0
            ? Math.abs(cand.duration - sample.duration)
            : 999;
        if (diff < bestDiff) {
          bestDiff = diff;
          bestCand = cand;
        }
      }
    }
    if (bestCand) {
      usedCandidates.add(bestCand.index);
      usedSampleIds.add(sample.id);
      matches.push({
        candidateIndex: bestCand.index,
        sample,
        reason: 'name_only',
      });
    }
  }

  // Pass 3: Unique exact duration fingerprint (±0.08s) for custom-titled samples
  const remainingSamples = sortedSamples.filter((s) => !usedSampleIds.has(s.id));
  const remainingCandidates = candidates.filter(
    (c) => !usedCandidates.has(c.index) && c.duration > 0
  );

  for (const sample of remainingSamples) {
    const sDur = Number(sample.duration) || 0;
    if (sDur <= 0 || sDur === 3) continue;
    const sNorm = normalizeVideoMatchName(sample.title);
    const hasCustomTitle = !isDefaultAlightExportTitle(sNorm);
    // Avoid duration-only guessing on short (< 3.2s) default-named Alight Motion clips
    if (!hasCustomTitle && sDur < 3.2) continue;

    // Ensure no other remaining sample has a colliding duration within ±0.15s
    const collidingSample = remainingSamples.some(
      (other) =>
        other.id !== sample.id &&
        !usedSampleIds.has(other.id) &&
        Math.abs((Number(other.duration) || 0) - sDur) <= 0.15
    );
    if (collidingSample) continue;

    // Find all remaining candidates within ±0.08s (and without a conflicting Alight Motion title of a different number)
    const matchingCands = remainingCandidates.filter((c) => {
      if (usedCandidates.has(c.index)) return false;
      const cNorm = normalizeVideoMatchName(c.fileName);
      // If candidate explicitly carries a default Alight Motion name like "phần tử mới 999" and sample is ALSO a different default Alight Motion name, don't cross-match
      if (
        !hasCustomTitle &&
        isDefaultAlightExportTitle(cNorm) &&
        cNorm !== sNorm
      ) {
        return false;
      }
      return Math.abs(c.duration - sDur) <= 0.08;
    });

    if (matchingCands.length === 1) {
      const chosen = matchingCands[0];
      usedCandidates.add(chosen.index);
      usedSampleIds.add(sample.id);
      matches.push({
        candidateIndex: chosen.index,
        sample,
        reason: 'unique_duration',
      });
    }
  }

  // Sort final execution order from newest (#S91) down to oldest (#S01) so homepage top cards recover first!
  matches.sort(
    (a, b) =>
      parseSampleCodeOrder(b.sample.code) - parseSampleCodeOrder(a.sample.code)
  );

  return {
    matches,
    skippedCount: Math.max(0, candidates.length - matches.length),
  };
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

/**
 * Copies an existing media URL from an old Cloudinary account (or external host)
 * into the newly configured Cloudinary account without losing quality:
 * 1. Strips any URL transformations so the original master video/image is copied.
 * 2. Attempts direct Cloudinary cloud-to-cloud remote URL ingestion first (0 MB client upload).
 * 3. Falls back to browser download -> uploadBlobToCloudinary if remote URL ingestion is restricted.
 */
export async function migrateRemoteUrlToCloudinary(
  remoteUrl: string,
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
      'Chưa cài đặt Cloud Name và Upload Preset Cloudinary mới trong tab Tuỳ Chỉnh.'
    );
  }

  const sourceUrl = stripCloudinaryTransformations(remoteUrl);
  if (!/^https?:\/\//i.test(sourceUrl)) {
    throw new Error('Đường link gốc không hợp lệ để sao chép sang Cloud mới.');
  }

  const endpoint = buildCloudinaryUploadUrl(cfg.cloudName, options.resourceType);
  const directForm = new FormData();
  directForm.append('file', sourceUrl);
  directForm.append('upload_preset', cfg.uploadPreset);
  if (options.folder) {
    directForm.append('folder', options.folder);
  }

  const directResp = await fetch(endpoint, {
    method: 'POST',
    body: directForm,
  });

  let directPayload: Record<string, unknown> = {};
  try {
    directPayload = (await directResp.json()) as Record<string, unknown>;
  } catch {
    directPayload = {};
  }

  if (directResp.ok) {
    const secureUrl =
      typeof directPayload.secure_url === 'string'
        ? directPayload.secure_url.trim()
        : '';
    if (/^https?:\/\//i.test(secureUrl)) {
      const duration =
        typeof directPayload.duration === 'number' &&
        Number.isFinite(directPayload.duration)
          ? Number(directPayload.duration.toFixed(2))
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
  } else {
    const errObj = directPayload.error as { message?: string } | undefined;
    const rawMsg =
      typeof errObj?.message === 'string'
        ? errObj.message
        : typeof directPayload.message === 'string'
        ? directPayload.message
        : '';
    const lower = rawMsg.toLowerCase();
    // Fail fast if the destination Cloud Name or Unsigned Upload Preset itself is misconfigured
    if (
      lower.includes('upload preset') ||
      lower.includes('unsigned') ||
      lower.includes('cloud_name') ||
      lower.includes('invalid cloud name')
    ) {
      throw new Error(formatCloudinaryErrorMessage(directResp.status, rawMsg));
    }
  }

  // Fallback: stream via browser Blob if the unsigned preset disallows direct remote URL fetching
  const mediaResp = await fetch(sourceUrl);
  if (!mediaResp.ok) {
    const cldErr = (mediaResp.headers.get('x-cld-error') || '').toLowerCase();
    const oldCloud = extractCloudinaryCloudName(sourceUrl);
    if (cldErr.includes('is disabled')) {
      throw new Error(
        `Tài khoản Cloudinary cũ "${oldCloud || 'cũ'}" đang bị Cloudinary khoá tạm thời ("is disabled" — thường do chưa bấm link xác minh Email từ Cloudinary trong Gmail, hoặc vượt hạn mức miễn phí tháng). Hãy kiểm tra Gmail bấm Verify Email cho tài khoản cũ để mở lại rồi bấm Sao Chép nhé!`
      );
    }
    throw new Error(
      `Cloud cũ hiện không cho tải file gốc (HTTP ${mediaResp.status} — có thể đã chạm trần băng thông tháng). Hãy chờ đầu tháng mở lại hoặc giữ nguyên link cũ.`
    );
  }
  const blob = await mediaResp.blob();
  return uploadBlobToCloudinary(blob, options);
}

