import { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Play, Volume2, VolumeX } from 'lucide-react';
import type { AspectRatioOption } from '../types';
import {
  CLOUDINARY_TRANSFORM_BYPASS_EVENT,
  extractCloudinaryCloudName,
  isCloudinaryVideoTransformBypassed,
  markCloudinaryVideoTransformFailed,
} from '../utils/cloudinaryUpload';
import { resolveAdminPreviewMediaSources } from '../utils/adminVideoPreview';
import { loadMediaBlob, safeRevokeObjectUrl } from '../utils/storage';

interface AdminVideoPreviewProps {
  blobPreviewUrl?: string;
  externalVideoUrl?: string;
  posterThumbUrl?: string;
  idbVideoKey?: string;
  idbThumbKey?: string;
  aspect?: AspectRatioOption;
  label?: string;
  className?: string;
  showAudioToggle?: boolean;
  expanded?: boolean;
  onToggleExpand?: () => void;
}

export function AdminVideoPreview({
  blobPreviewUrl = '',
  externalVideoUrl = '',
  posterThumbUrl = '',
  idbVideoKey = '',
  idbThumbKey = '',
  aspect = '9:16',
  label = 'Video xem trước',
  className = '',
  showAudioToggle = true,
  expanded,
  onToggleExpand,
}: AdminVideoPreviewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cleanExternal = externalVideoUrl.trim();

  const [useRawFallback, setUseRawFallback] = useState(() =>
    Boolean(cleanExternal && isCloudinaryVideoTransformBypassed(cleanExternal))
  );
  const [rawExternalFailed, setRawExternalFailed] = useState(false);
  const [idbVideoBlobUrl, setIdbVideoBlobUrl] = useState('');
  const [idbThumbBlobUrl, setIdbThumbBlobUrl] = useState('');
  const [posterBroken, setPosterBroken] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);

  useEffect(() => {
    setUseRawFallback(
      Boolean(cleanExternal && isCloudinaryVideoTransformBypassed(cleanExternal))
    );
    setRawExternalFailed(false);
  }, [cleanExternal, blobPreviewUrl]);

  useEffect(() => {
    if (!cleanExternal || typeof window === 'undefined') return;
    const cloud = extractCloudinaryCloudName(cleanExternal);
    if (!cloud) return;
    const onBypass = (evt: Event) => {
      const detail = (evt as CustomEvent<{ cloud?: string }>).detail;
      if (detail?.cloud === cloud) {
        setUseRawFallback(true);
      }
    };
    window.addEventListener(CLOUDINARY_TRANSFORM_BYPASS_EVENT, onBypass);
    return () => {
      window.removeEventListener(CLOUDINARY_TRANSFORM_BYPASS_EVENT, onBypass);
    };
  }, [cleanExternal]);

  // Load optional IndexedDB thumbnail when no external/blob thumbnail is present
  useEffect(() => {
    if (!idbThumbKey || blobPreviewUrl) {
      setIdbThumbBlobUrl('');
      return;
    }
    let cancelled = false;
    let createdUrl = '';
    void (async () => {
      const blob = await loadMediaBlob(idbThumbKey);
      if (cancelled || !blob) return;
      createdUrl = URL.createObjectURL(blob);
      setIdbThumbBlobUrl(createdUrl);
    })();
    return () => {
      cancelled = true;
      safeRevokeObjectUrl(createdUrl);
      setIdbThumbBlobUrl('');
    };
  }, [idbThumbKey, blobPreviewUrl]);

  // Load optional IndexedDB video blob when editing a local-only sample or if external URL fails
  useEffect(() => {
    if (
      !idbVideoKey ||
      blobPreviewUrl ||
      (cleanExternal && !rawExternalFailed)
    ) {
      setIdbVideoBlobUrl('');
      return;
    }
    let cancelled = false;
    let createdUrl = '';
    void (async () => {
      const blob = await loadMediaBlob(idbVideoKey);
      if (cancelled || !blob) return;
      createdUrl = URL.createObjectURL(blob);
      setIdbVideoBlobUrl(createdUrl);
    })();
    return () => {
      cancelled = true;
      safeRevokeObjectUrl(createdUrl);
      setIdbVideoBlobUrl('');
    };
  }, [idbVideoKey, blobPreviewUrl, cleanExternal, rawExternalFailed]);

  const resolved = resolveAdminPreviewMediaSources({
    blobPreviewUrl,
    externalVideoUrl: cleanExternal,
    idbVideoBlobUrl,
    posterThumbUrl,
    idbThumbBlobUrl,
    useRawExternalFallback: useRawFallback,
    rawExternalFailed,
  });

  const { activeVideoSrc, canFallbackToRawExternal, posterSrc } = resolved;
  const effectivePosterSrc = posterBroken ? '' : posterSrc;

  useEffect(() => {
    setPosterBroken(false);
  }, [posterSrc]);

  useEffect(() => {
    setVideoReady(false);
    setIsPlaying(false);
  }, [activeVideoSrc]);

  const forceWebKitInlineAttributes = useCallback(
    (v: HTMLVideoElement, mutedVal: boolean) => {
      v.playsInline = true;
      v.setAttribute('playsinline', '');
      v.setAttribute('webkit-playsinline', '');
      v.defaultMuted = true;
      v.muted = mutedVal;
      if (mutedVal) {
        v.setAttribute('muted', '');
      } else {
        v.removeAttribute('muted');
      }
    },
    []
  );

  const tryStartPlayback = useCallback(
    (v: HTMLVideoElement, allowSeekFirstFrameOnBlock = true) => {
      forceWebKitInlineAttributes(v, isMuted);
      if (!v.paused) {
        setIsPlaying(true);
        return;
      }
      const p = v.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          setIsPlaying(true);
          if (v.readyState >= 2) {
            setVideoReady(true);
          }
        }).catch(() => {
          // If unmuted play was blocked, immediately fall back to muted autoplay
          if (!v.muted) {
            setIsMuted(true);
            forceWebKitInlineAttributes(v, true);
            const retry = v.play();
            if (retry && typeof retry.then === 'function') {
              retry
                .then(() => {
                  setIsPlaying(true);
                  if (v.readyState >= 2) setVideoReady(true);
                })
                .catch(() => {
                  setIsPlaying(false);
                  if (
                    allowSeekFirstFrameOnBlock &&
                    v.readyState >= 1 &&
                    v.currentTime === 0
                  ) {
                    try {
                      v.currentTime = 0.05;
                    } catch {
                      // Ignore seek errors on streaming containers
                    }
                  }
                });
            }
            return;
          }
          setIsPlaying(false);
          // Even in iOS Low Power Mode (where autoplay awaits user tap), seek 0.05s
          // so WebKit decodes & paints frame 1 instead of a solid black box
          if (
            allowSeekFirstFrameOnBlock &&
            v.readyState >= 1 &&
            v.currentTime === 0
          ) {
            try {
              v.currentTime = 0.05;
            } catch {
              // Ignore
            }
          }
        });
      }
    },
    [forceWebKitInlineAttributes, isMuted]
  );

  // Manage iOS Safari <video> attributes, automatic playback & touch/visibility resume
  // NOTE: Intentionally independent of sharedVideoCoordinator because App.tsx suspends
  // background gallery slots while showAdminModal is open, giving Admin previews exclusive decoder access.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !activeVideoSrc) return;

    let cancelled = false;
    forceWebKitInlineAttributes(v, isMuted);
    if (v.getAttribute('src') !== activeVideoSrc) {
      v.setAttribute('src', activeVideoSrc);
      v.load();
    }
    tryStartPlayback(v);

    const handleGestureResume = () => {
      if (!cancelled && v.isConnected && v.paused && v.readyState >= 1) {
        tryStartPlayback(v, false);
      }
    };
    const handleVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        handleGestureResume();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('touchstart', handleGestureResume, {
        passive: true,
      });
      window.addEventListener('pointerdown', handleGestureResume, {
        passive: true,
      });
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('touchstart', handleGestureResume);
        window.removeEventListener('pointerdown', handleGestureResume);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
      v.pause();
      if (!v.isConnected) {
        v.removeAttribute('src');
        v.load();
      }
    };
  }, [activeVideoSrc, forceWebKitInlineAttributes, isMuted, tryStartPlayback]);

  const handleVideoSurfaceClick = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      tryStartPlayback(v, false);
      return;
    }
    if (onToggleExpand) {
      onToggleExpand();
    }
  };

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const v = videoRef.current;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (v) {
      forceWebKitInlineAttributes(v, nextMuted);
      const p = v.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    }
  };

  const aspectClass =
    aspect === '16:9'
      ? 'aspect-video'
      : aspect === '4:3'
      ? 'aspect-[4/3]'
      : 'aspect-[9/16]';

  return (
    <div
      data-testid="admin-video-preview"
      data-video-ready={videoReady ? 'true' : 'false'}
      data-video-playing={isPlaying ? 'true' : 'false'}
      className={`relative overflow-hidden bg-[#120811] border border-white/15 select-none ${aspectClass} ${className}`}
    >
      {effectivePosterSrc && (
        <img
          src={effectivePosterSrc}
          alt={label}
          decoding="async"
          onError={() => setPosterBroken(true)}
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {activeVideoSrc ? (
        <video
          ref={videoRef}
          src={activeVideoSrc}
          poster={effectivePosterSrc || undefined}
          loop
          muted={isMuted}
          playsInline
          autoPlay
          preload="auto"
          aria-label={label}
          onClick={handleVideoSurfaceClick}
          onLoadedMetadata={(e) => {
            tryStartPlayback(e.currentTarget);
          }}
          onLoadedData={(e) => {
            setVideoReady(true);
            tryStartPlayback(e.currentTarget);
          }}
          onCanPlay={(e) => {
            setVideoReady(true);
            tryStartPlayback(e.currentTarget);
          }}
          onCanPlayThrough={(e) => {
            setVideoReady(true);
            tryStartPlayback(e.currentTarget);
          }}
          onSeeked={() => {
            setVideoReady(true);
          }}
          onPlay={() => setIsPlaying(true)}
          onPlaying={() => {
            setIsPlaying(true);
            setVideoReady(true);
          }}
          onPause={() => setIsPlaying(false)}
          onTimeUpdate={(e) => {
            if (!videoReady && e.currentTarget.readyState >= 2) {
              setVideoReady(true);
            }
          }}
          onError={() => {
            if (canFallbackToRawExternal && cleanExternal) {
              markCloudinaryVideoTransformFailed(cleanExternal);
              setUseRawFallback(true);
            } else if (cleanExternal && !rawExternalFailed) {
              setRawExternalFailed(true);
            }
          }}
          className={`absolute inset-0 w-full h-full object-cover cursor-pointer transition-opacity duration-150 ${
            videoReady || !effectivePosterSrc ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : (
        !effectivePosterSrc && (
          <div className="absolute inset-0 flex items-center justify-center p-2 text-center text-[10px] text-amber-200/80">
            Không tải được video xem trước
          </div>
        )
      )}

      {activeVideoSrc && !videoReady && !effectivePosterSrc && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 pointer-events-none">
          <div className="w-5 h-5 rounded-full border-2 border-[#e6be70]/35 border-t-[#fde68a] animate-spin" />
        </div>
      )}

      {activeVideoSrc && videoReady && !isPlaying && (
        <button
          type="button"
          aria-label={`Phát ${label}`}
          onClick={(e) => {
            e.stopPropagation();
            if (videoRef.current) {
              tryStartPlayback(videoRef.current, false);
            }
          }}
          className="absolute inset-0 flex items-center justify-center bg-black/35 cursor-pointer"
        >
          <span className="w-8 h-8 rounded-full bg-black/75 border border-[#e6be70]/80 text-[#fde68a] flex items-center justify-center shadow-lg">
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          </span>
        </button>
      )}

      {activeVideoSrc && showAudioToggle && (
        <button
          type="button"
          aria-label={isMuted ? `Bật tiếng ${label}` : `Tắt tiếng ${label}`}
          onClick={handleToggleMute}
          className="absolute bottom-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-black/75 border border-white/25 text-[#fde68a] flex items-center justify-center cursor-pointer hover:bg-black/90"
        >
          {isMuted ? (
            <VolumeX className="w-3 h-3" />
          ) : (
            <Volume2 className="w-3 h-3" />
          )}
        </button>
      )}

      {activeVideoSrc && onToggleExpand && (
        <button
          type="button"
          aria-label={
            expanded ? `Thu nhỏ ${label}` : `Phóng to ${label}`
          }
          onClick={(e) => {
            e.stopPropagation();
            onToggleExpand();
          }}
          className="absolute top-1.5 right-1.5 z-10 w-6 h-6 rounded-full bg-black/75 border border-white/25 text-slate-100 flex items-center justify-center cursor-pointer hover:bg-black/90"
        >
          {expanded ? (
            <Minimize2 className="w-3 h-3" />
          ) : (
            <Maximize2 className="w-3 h-3" />
          )}
        </button>
      )}
    </div>
  );
}
