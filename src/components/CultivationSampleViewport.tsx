import { useEffect, useRef } from 'react';
import { Lock } from 'lucide-react';
import type { SampleScene } from '../types';

export interface SampleViewportInput {
  scene?: SampleScene;
  duration?: number;
  videoUrl?: string;
}

interface CultivationSampleViewportProps {
  sample?: SampleViewportInput;
  locked?: boolean;
  videoUrl?: string;
}

export function CultivationSampleViewport({
  sample,
  locked = false,
  videoUrl = '',
}: CultivationSampleViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (videoUrl || sample?.videoUrl) return;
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
    const frameIntervalMs = 65;

    const draw = (now: number) => {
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

      const w = cvs.width;
      const h = cvs.height;
      const p = Math.max(0, Math.min(1, localT / dur));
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
          const rad = Math.min(w, h) * (0.14 + (((p + i / 9) % 1 + 1) % 1) * 0.28);
          const x = w * 0.5 + Math.cos(a) * rad;
          const y = h * 0.5 + Math.sin(a) * rad;
          ctx.fillStyle = 'rgba(255, 226, 154, 0.88)';
          ctx.beginPath();
          ctx.arc(x, y, 4.5, 0, tau);
          ctx.fill();
        }
      }

      ctx.restore();
      lastDraw = performance.now();
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      if (raf !== null) cancelAnimationFrame(raf);
    };
  }, [sample?.duration, sample?.scene, sample?.videoUrl, videoUrl]);

  const resolvedSrc = videoUrl || sample?.videoUrl || '';

  return (
    <div className="relative w-full h-full bg-black overflow-hidden flex items-center justify-center">
      {resolvedSrc ? (
        <video
          src={resolvedSrc}
          autoPlay
          loop
          muted
          playsInline
          className={`w-full h-full object-cover ${
            locked ? 'blur-xl scale-110 opacity-35' : ''
          }`}
        />
      ) : (
        <canvas
          ref={canvasRef}
          width={135}
          height={240}
          aria-hidden="true"
          className={`w-full h-full object-cover ${
            locked ? 'blur-xl scale-110 opacity-35' : ''
          }`}
        />
      )}

      {locked && (
        <div className="absolute inset-0 bg-black/65 backdrop-blur-md flex flex-col items-center justify-center p-2 text-center">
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
