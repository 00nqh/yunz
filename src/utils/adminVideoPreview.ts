import {
  deriveCloudinaryOptimizedVideoUrl,
  deriveCloudinaryVideoPosterUrl,
  isCloudinaryVideoTransformBypassed,
} from './cloudinaryUpload';

export interface AdminPreviewMediaInput {
  blobPreviewUrl?: string;
  externalVideoUrl?: string;
  idbVideoBlobUrl?: string;
  posterThumbUrl?: string;
  idbThumbBlobUrl?: string;
  useRawExternalFallback?: boolean;
  rawExternalFailed?: boolean;
}

export interface ResolvedAdminPreviewMedia {
  activeVideoSrc: string;
  optimizedExternalUrl: string;
  cleanExternalUrl: string;
  canFallbackToRawExternal: boolean;
  posterSrc: string;
  hasAnySource: boolean;
}

export function resolveAdminPreviewMediaSources({
  blobPreviewUrl,
  externalVideoUrl,
  idbVideoBlobUrl,
  posterThumbUrl,
  idbThumbBlobUrl,
  useRawExternalFallback = false,
  rawExternalFailed = false,
}: AdminPreviewMediaInput): ResolvedAdminPreviewMedia {
  const cleanBlob = String(blobPreviewUrl || '').trim();
  const cleanExternalUrl = String(externalVideoUrl || '').trim();
  const cleanIdbVideo = String(idbVideoBlobUrl || '').trim();
  const cleanPosterThumb = String(posterThumbUrl || '').trim();
  const cleanIdbThumb = String(idbThumbBlobUrl || '').trim();

  // Newly picked local file from device Album takes top priority
  if (cleanBlob) {
    return {
      activeVideoSrc: cleanBlob,
      optimizedExternalUrl: '',
      cleanExternalUrl,
      canFallbackToRawExternal: false,
      posterSrc: '',
      hasAnySource: true,
    };
  }

  const bypassed = cleanExternalUrl
    ? isCloudinaryVideoTransformBypassed(cleanExternalUrl)
    : false;
  const optimizedExternalUrl = cleanExternalUrl
    ? deriveCloudinaryOptimizedVideoUrl(cleanExternalUrl, 360)
    : '';
  const effectiveUseRaw = Boolean(useRawExternalFallback || bypassed);
  const resolvedExternal = rawExternalFailed
    ? ''
    : effectiveUseRaw
    ? cleanExternalUrl
    : optimizedExternalUrl || cleanExternalUrl;

  const canFallbackToRawExternal = Boolean(
    !rawExternalFailed &&
      !effectiveUseRaw &&
      cleanExternalUrl &&
      optimizedExternalUrl &&
      optimizedExternalUrl !== cleanExternalUrl
  );

  const activeVideoSrc = resolvedExternal || cleanIdbVideo;
  const derivedPoster =
    cleanExternalUrl && !bypassed
      ? deriveCloudinaryVideoPosterUrl(cleanExternalUrl)
      : '';
  const posterSrc = cleanPosterThumb || cleanIdbThumb || derivedPoster;

  return {
    activeVideoSrc,
    optimizedExternalUrl,
    cleanExternalUrl,
    canFallbackToRawExternal,
    posterSrc,
    hasAnySource: Boolean(activeVideoSrc || posterSrc),
  };
}
