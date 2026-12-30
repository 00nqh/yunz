import { useEffect, useId, useRef, useState } from 'react';
import { Lock, Volume2, VolumeX } from 'lucide-react';
import type { SampleScene } from '../types';
import {
  CLOUDINARY_TRANSFORM_BYPASS_EVENT,
  deriveCloudinaryOptimizedVideoUrl,
  deriveCloudinaryVideoPosterUrl,
  extractCloudinaryCloudName,
  isCloudinaryVideoTransformBypassed,
  markCloudinaryVideoTransformFailed,
} from '../utils/cloudinaryUpload';
import { loadMediaBlob, safeRevokeObjectUrl } from '../utils/storage';
import {
  sharedVideoCoordinator,
  type VideoSlotScope,
} from '../utils/videoPlaybackManager';

export interface SampleViewportInput {
  id?: string;
  scene?: SampleScene;
  duration?: number;
  videoUrl?: string;
  thumbUrl?: string;
  hasIdbVideo?: boolean;
  hasIdbThumb?: boolean;
}

interface CultivationSampleViewportProps {
  sample?: SampleViewportInput;
  locked?: boolean;
  videoUrl?: string;
  idbVideoKey?: string;
  idbThumbKey?: string;
  enableAudio?: boolean;
  scope?: VideoSlotScope;
  priority?: number;
}

export function CultivationSampleViewport({
  sample,
  locked = false,
  videoUrl = '',
  idbVideoKey = '',
  idbThumbKey = '',
  enableAudio = false,
  scope = 'page',
  priority = 1,
}: CultivationSampleViewportProps) {
  const slotId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const triedOptimizedFallbackRef = useRef(false);

  const externalUrl = videoUrl || sample?.videoUrl || '';
  const optimizedExternalUrl = externalUrl
    ? deriveCloudinaryOptimizedVideoUrl(externalUrl, 360)
    : '';
  const fallbackPosterUrl =
    sample?.thumbUrl ||
    (externalUrl && !isCloudinaryVideoTransformBypassed(externalUrl)
      ? deriveCloudinaryVideoPosterUrl(externalUrl)
      : '');
  const resolvedIdbVideoKey =
    idbVideoKey || (sample?.hasIdbVideo && sample?.id ? `video_${sample.id}` : '');
  const resolvedIdbThumbKey =
    idbThumbKey || (sample?.hasIdbThumb && sample?.id ? `thumb_${sample.id}` : '');
  const hasRealVideo = Boolean(externalUrl || resolvedIdbVideoKey);

  const [inView, setInView] = useState(enableAudio);
  const [useRawFallback, setUseRawFallback] = useState(false);
  const [rawExternalFailed, setRawExternalFailed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(!enableAudio);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [activeBlobUrl, setActiveBlobUrl] = useState('');
  const [thumbUrl, setThumbUrl] = useState('');
  const [thumbBroken, setThumbBroken] = useState(false);

  const canStillPlayRealVideo =
    Boolean(resolvedIdbVideoKey) || (Boolean(externalUrl) && !rawExternalFailed);
  const canRequestPlayback = hasRealVideo && canStillPlayRealVideo && !locked;
  const [canPlayVideo, setCanPlayVideo] = useState(
    enableAudio && canRequestPlayback
  );

  useEffect(() => {
    setIsAudioMuted(!enableAudio);
    setAudioBlocked(false);
    setUseRawFallback(
      Boolean(externalUrl && isCloudinaryVideoTransformBypassed(externalUrl))
    );
    setRawExternalFailed(false);
    triedOptimizedFallbackRef.current = false;
  }, [enableAudio, sample?.id, externalUrl]);

  useEffect(() => {
    if (!externalUrl || typeof window === 'undefined') return;
    const cloud = extractCloudinaryCloudName(externalUrl);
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
  }, [externalUrl]);

  useEffect(() => {
    setThumbBroken(false);
  }, [thumbUrl]);

  // Observe viewport intersection for both real videos and procedural canvases
  useEffect(() => {
    if (enableAudio) {
      setInView(true);
      setCanPlayVideo(canRequestPlayback);
      return;
    }

    const el = containerRef.current;
    if (!el) return;

    if (canRequestPlayback) {
      sharedVideoCoordinator.register(
        slotId,
        (granted) => {
          setCanPlayVideo(granted);
        },
        scope,
        priority
      );
    } else {
      setCanPlayVideo(false);
    }

    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      if (canRequestPlayback) {
        sharedVideoCoordinator.setVisibility(slotId, true, 1);
      }
      return () => {
        if (canRequestPlayback) {
          sharedVideoCoordinator.unregister(slotId);
        }
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const visible = entry.isIntersecting && entry.intersectionRatio > 0.02;
        setInView(visible);
        if (canRequestPlayback) {
          sharedVideoCoordinator.setVisibility(
            slotId,
            visible,
            entry.intersectionRatio
          );
        }
      },
      { threshold: [0, 0.05, 0.25, 0.5, 0.85], rootMargin: '48px 0px' }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      if (canRequestPlayback) {
        sharedVideoCoordinator.unregister(slotId);
      }
      setCanPlayVideo(false);
    };
  }, [slotId, canRequestPlayback, enableAudio, scope, priority]);

  // Load lightweight JPEG thumbnail Blob from IndexedDB and revoke on unmount
  useEffect(() => {
    if (!resolvedIdbThumbKey) {
      setThumbUrl(fallbackPosterUrl);
      return;
    }
    let cancelled = false;
    let createdUrl = '';

    void (async () => {
      const blob = await loadMediaBlob(resolvedIdbThumbKey);
      if (cancelled) return;
      if (!blob) {
        setThumbUrl(fallbackPosterUrl);
        return;
      }
      createdUrl = URL.createObjectURL(blob);
      setThumbUrl(createdUrl);
    })();

    return () => {
      cancelled = true;
      safeRevokeObjectUrl(createdUrl);
      setThumbUrl('');
    };
  }, [resolvedIdbThumbKey, fallbackPosterUrl]);

  // Load IndexedDB video Blob ONLY while granted an active playback slot;
  // immediately revoke ObjectURL when leaving view or exceeding the concurrency cap
  useEffect(() => {
    if (
      !canPlayVideo ||
      !resolvedIdbVideoKey ||
      (externalUrl && !rawExternalFailed)
    ) {
      setActiveBlobUrl((prev) => {
        safeRevokeObjectUrl(prev);
        return '';
      });
      return;
    }

    let cancelled = false;
    let createdUrl = '';

    void (async () => {
      const blob = await loadMediaBlob(resolvedIdbVideoKey);
      if (cancelled || !blob) return;
      createdUrl = URL.createObjectURL(blob);
      setActiveBlobUrl(createdUrl);
    })();

    return () => {
      cancelled = true;
      safeRevokeObjectUrl(createdUrl);
      setActiveBlobUrl('');
    };
  }, [canPlayVideo, resolvedIdbVideoKey, externalUrl, rawExternalFailed]);

  const effectiveThumbUrl = thumbBroken ? '' : thumbUrl;
  const resolvedExternalSrc = rawExternalFailed
    ? ''
    : useRawFallback
    ? externalUrl
    : optimizedExternalUrl || externalUrl;
  const activeVideoSrc = canPlayVideo ? resolvedExternalSrc || activeBlobUrl : '';
  const showProceduralFallback =
    !hasRealVideo ||
    (rawExternalFailed && !resolvedIdbVideoKey && !effectiveThumbUrl);

  useEffect(() => {
    setVideoReady(false);
  }, [activeVideoSrc]);

  // Explicitly manage iOS Safari video element playback, interaction resume & safe decoder release
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !activeVideoSrc) return;

    let cancelled = false;
    const ensureAttributesAndPlay = () => {
      if (cancelled) return;
      v.playsInline = true;
      v.setAttribute('playsinline', '');
      v.setAttribute('webkit-playsinline', '');
      if (!enableAudio) {
        v.defaultMuted = true;
        v.muted = true;
        v.setAttribute('muted', '');
      } else {
        v.muted = isAudioMuted;
      }
      if (v.getAttribute('src') !== activeVideoSrc) {
        v.setAttribute('src', activeVideoSrc);
        v.load();
      }
      if (!v.paused) return;
      const p = v.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (cancelled) return;
          if (enableAudio) {
            v.defaultMuted = true;
            v.muted = true;
            v.setAttribute('muted', '');
            setIsAudioMuted(true);
            setAudioBlocked(true);
            const mutedPlay = v.play();
            if (mutedPlay && typeof mutedPlay.catch === 'function') {
              mutedPlay.catch(() => {});
            }
          }
        });
      }
    };

    ensureAttributesAndPlay();

    const handleUserResume = () => {
      if (!cancelled && v.isConnected && v.paused && v.readyState >= 1) {
        ensureAttributesAndPlay();
      }
    };
    const handleVisibilityResume = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        handleUserResume();
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('touchstart', handleUserResume, { passive: true });
      window.addEventListener('pointerdown', handleUserResume, { passive: true });
      window.addEventListener('scroll', handleUserResume, { passive: true });
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityResume);
    }

    return () => {
      cancelled = true;
      if (typeof window !== 'undefined') {
        window.removeEventListener('touchstart', handleUserResume);
        window.removeEventListener('pointerdown', handleUserResume);
        window.removeEventListener('scroll', handleUserResume);
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityResume);
      }
      v.pause();
      // CRITICAL: Only strip `src` when the <video> node has actually unmounted;
      // stripping `src` on a still-mounted <video> wipes out React's newly updated fallback URL!
      if (!v.isConnected) {
        v.removeAttribute('src');
        v.load();
      }
    };
  }, [activeVideoSrc, enableAudio, isAudioMuted]);

  const handleToggleAudio = () => {
    const v = videoRef.current;
    if (!v) return;
    const nextMuted = !isAudioMuted;
    v.muted = nextMuted;
    setIsAudioMuted(nextMuted);
    setAudioBlocked(false);
    const p = v.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {});
    }
  };

  // Procedural demo canvas (only runs RAF while visible in viewport and unlocked)
  useEffect(() => {
    if (!showProceduralFallback) return;
    const cvs = canvasRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;

    let raf: number | null = null;
    let localT = 0;
    let last: number | null = null;
    let lastDraw = 0;
    const dur = Math.max(0.5, Number(sample?.duration) || 3.0);
    const scene = sample?.scene || 'lanterns';
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const frameIntervalMs = isMobile ? 95 : 65;

    const drawFrame = (p: number) => {
      const w = cvs.width;
      const h = cvs.height;
      const tau = Math.PI * 2;
      const ang = p * tau;
      const beat = Math.pow(Math.max(0, Math.sin(ang)), 4);

      ctx.save();
      ctx.clearRect(0, 0, w, h);
      const zoom = 1 + beat * 0.08;
      ctx.translate(w / 2, h / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-w / 2, -h / 2);

      if (scene === 'moonlake') {
        const split = w * (0.22 + 0.56 * (0.5 + 0.5 * Math.sin(ang)));
        ctx.fillStyle = '#142229';
        ctx.fillRect(0, 0, split, h);
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#08202b');
        g.addColorStop(1, '#174d5e');
        ctx.fillStyle = g;
        ctx.fillRect(split, 0, w - split, h);

        ctx.fillStyle = 'rgba(230, 250, 255, 0.92)';
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.36, Math.max(1, Math.min(w, h) * 0.14), 0, tau);
        ctx.fill();

        ctx.strokeStyle = '#9be7f7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(split, 0);
        ctx.lineTo(split, h);
        ctx.stroke();
      } else if (scene === 'redthread') {
        ctx.fillStyle = '#160910';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#e34c62';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const y = h * 0.5 + Math.sin((x / w) * tau + ang) * (h * 0.14);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        ctx.fillStyle = '#fff3d1';
        ctx.font = 'bold 14px serif';
        ctx.textAlign = 'center';
        ctx.fillText('Lưu Quang 1~5s', w * 0.5, h * 0.34);
      } else if (scene === 'lotus') {
        ctx.fillStyle = '#0b1d26';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 4; i++) {
          const rp = ((p + i * 0.25) % 1 + 1) % 1;
          const radius = Math.max(0.5, rp * Math.min(w, h) * 0.44);
          ctx.strokeStyle = `rgba(229, 152, 155, ${0.65 * (1 - rp)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(w * 0.5, h * 0.5, radius, 0, tau);
          ctx.stroke();
        }
      } else if (scene === 'crimson') {
        ctx.fillStyle = '#12060a';
        ctx.fillRect(0, 0, w, h);
        const r = Math.max(4, Math.min(w, h) * 0.25);
        const g = ctx.createRadialGradient(
          w * 0.5,
          h * 0.5,
          2,
          w * 0.5,
          h * 0.5,
          r * 1.6
        );
        g.addColorStop(0, '#ffe0e5');
        g.addColorStop(0.5, '#c83e4d');
        g.addColorStop(1, 'rgba(200,62,77,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.5, r * 1.6, 0, tau);
        ctx.fill();
      } else {
        const bg = ctx.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#120811');
        bg.addColorStop(1, '#2c111b');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        for (let i = 0; i < 9; i++) {
          const a = ang + (i / 9) * tau;
          const rad =
            Math.min(w, h) * (0.14 + (((p + i / 9) % 1 + 1) % 1) * 0.28);
          const x = w * 0.5 + Math.cos(a) * rad;
          const y = h * 0.5 + Math.sin(a) * rad;
          ctx.fillStyle = 'rgba(255, 226, 154, 0.88)';
          ctx.beginPath();
          ctx.arc(x, y, 4.5, 0, tau);
          ctx.fill();
        }
      }

      ctx.restore();
    };

    // Always render one crisp static poster frame immediately
    drawFrame(0.18);

    // Pause animation loop completely when scrolled out of view or locked
    if (!inView || locked) {
      return;
    }

    const draw = (now: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        raf = requestAnimationFrame(draw);
        return;
      }
      if (last === null) {
        last = now;
      }
      if (lastDraw !== 0 && now - lastDraw < frameIntervalMs) {
        raf = requestAnimationFrame(draw);
        return;
      }
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      localT = (localT + dt) % dur;
      const p = Math.max(0, Math.min(1, localT / dur));
      drawFrame(p);
      lastDraw = performance.now();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      if (raf !== null) cancelAnimationFrame(raf);
    };
  }, [showProceduralFallback, inView, locked, sample?.duration, sample?.scene]);

  return (
    <div
      ref={containerRef}
      data-in-view={inView ? 'true' : 'false'}
      data-video-active={activeVideoSrc ? 'true' : 'false'}
      className="relative w-full h-full bg-black overflow-hidden flex items-center justify-center"
    >
      {!showProceduralFallback ? (
        <>
          {!videoReady &&
            (effectiveThumbUrl ? (
              <img
                src={effectiveThumbUrl}
                alt=""
                loading="lazy"
                decoding="async"
                onError={() => setThumbBroken(true)}
                className={`absolute inset-0 w-full h-full object-cover ${
                  locked ? 'opacity-25' : ''
                }`}
              />
            ) : (
              <div
                className={`absolute inset-0 w-full h-full bg-gradient-to-b from-[#1e0f1a] via-[#120811] to-[#28111d] flex flex-col items-center justify-center p-2 text-center ${
                  locked ? 'opacity-25' : ''
                }`}
              >
                <span className="w-8 h-8 rounded-full border border-[#e6be70]/50 bg-black/45 flex items-center justify-center text-xs text-[#fde68a]">
                  ▶
                </span>
              </div>
            ))}

          {activeVideoSrc && (
            <>
              <video
                key={activeVideoSrc}
                ref={(el) => {
                  videoRef.current = el;
                  if (el && (!enableAudio || isAudioMuted)) {
                    el.defaultMuted = true;
                    el.muted = true;
                  }
                }}
                src={activeVideoSrc}
                autoPlay
                loop
                muted={enableAudio ? isAudioMuted : true}
                playsInline
                preload="auto"
                onLoadedMetadata={(e) => {
                  if (!effectiveThumbUrl) {
                    setVideoReady(true);
                  }
                  const v = e.currentTarget;
                  if (v.paused) {
                    v.muted = !enableAudio ? true : isAudioMuted;
                    const p = v.play();
                    if (p && typeof p.catch === 'function') p.catch(() => {});
                  }
                }}
                onLoadedData={(e) => {
                  setVideoReady(true);
                  const v = e.currentTarget;
                  if (v.paused) {
                    v.muted = !enableAudio ? true : isAudioMuted;
                    const p = v.play();
                    if (p && typeof p.catch === 'function') p.catch(() => {});
                  }
                }}
                onCanPlay={(e) => {
                  setVideoReady(true);
                  const v = e.currentTarget;
                  if (v.paused) {
                    v.muted = !enableAudio ? true : isAudioMuted;
                    const p = v.play();
                    if (p && typeof p.catch === 'function') p.catch(() => {});
                  }
                }}
                onCanPlayThrough={(e) => {
                  setVideoReady(true);
                  const v = e.currentTarget;
                  if (v.paused) {
                    v.muted = !enableAudio ? true : isAudioMuted;
                    const p = v.play();
                    if (p && typeof p.catch === 'function') p.catch(() => {});
                  }
                }}
                onPlaying={() => setVideoReady(true)}
                onTimeUpdate={(e) => {
                  if (!videoReady && e.currentTarget.readyState >= 2) {
                    setVideoReady(true);
                  }
                }}
                onError={() => {
                  if (
                    !useRawFallback &&
                    optimizedExternalUrl &&
                    optimizedExternalUrl !== externalUrl
                  ) {
                    triedOptimizedFallbackRef.current = true;
                    markCloudinaryVideoTransformFailed(externalUrl);
                    setUseRawFallback(true);
                  } else if (externalUrl && !rawExternalFailed) {
                    setRawExternalFailed(true);
                  }
                }}
                onClick={enableAudio ? handleToggleAudio : undefined}
                className={`absolute inset-0 w-full h-full object-cover ${
                  videoReady || !effectiveThumbUrl ? 'opacity-100' : 'opacity-0'
                } ${enableAudio ? 'cursor-pointer' : ''}`}
              />
              {enableAudio && (
                <button
                  type="button"
                  aria-label={isAudioMuted ? 'Bật âm thanh video' : 'Tắt âm thanh video'}
                  onClick={handleToggleAudio}
                  className="absolute bottom-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-black/75 border border-[#e6be70]/70 text-[#fde68a] text-[10px] font-semibold cursor-pointer shadow-lg"
                >
                  {isAudioMuted ? (
                    <>
                      <VolumeX className="w-3 h-3" />
                      <span>{audioBlocked ? 'Bật tiếng' : 'Đang tắt'}</span>
                    </>
                  ) : (
                    <Volume2 className="w-3 h-3" />
                  )}
                </button>
              )}
            </>
          )}
        </>
      ) : (
        <canvas
          ref={canvasRef}
          width={135}
          height={240}
          aria-hidden="true"
          className={`w-full h-full object-cover ${locked ? 'opacity-25' : ''}`}
        />
      )}

      {locked && (
        <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-2 text-center">
          <div className="w-8 h-8 rounded-full border border-[#e6be70] bg-[#c83e4d]/30 flex items-center justify-center text-[#fde68a] mb-1">
            <Lock className="w-3.5 h-3.5" />
          </div>
          <span className="text-[9px] font-bold text-[#fde68a] leading-tight">
            Mật Các VIP
          </span>
          <span className="text-[8px] text-slate-300 mt-0.5 leading-tight">
            Chạm mở Pass
          </span>
        </div>
      )}
    </div>
  );
}
