import { useEffect, useRef } from 'react';
import type { ThemeMode } from '../types';
import { getBackdropParticleCount } from '../utils/logic';

interface CelestialBackdropCanvasProps {
  mode: ThemeMode;
  dense?: boolean;
  splashLanterns?: boolean;
  paused?: boolean;
}

interface CloudConfig {
  variant: number;
  xRatio: number;
  yRatio: number;
  driftX: number;
  wFactor: number;
  minW: number;
  maxW: number;
  vx: number;
  alpha: number;
  phase: number;
  flip: number;
}

interface LanternParticle {
  layer: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  drawSize: number;
  swayAmp: number;
  tiltBase: number;
  phase: number;
  phaseSpeed: number;
  alphaBase: number;
  isButterfly: boolean;
}

export function CelestialBackdropCanvas({
  mode,
  dense = false,
  splashLanterns = false,
  paused = false,
}: CelestialBackdropCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (paused) return;
    const cvs = canvasRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    let rafId: number | null = null;
    let lastWinW = 0;
    let lastWinH = 0;

    const resize = (force = false) => {
      const nextW = window.innerWidth;
      const nextH = window.innerHeight;
      // Ignore small height-only jiggles caused by iOS Safari hiding/showing its address bar on scroll
      if (
        !force &&
        nextW < 768 &&
        Math.abs(nextW - lastWinW) < 2 &&
        Math.abs(nextH - lastWinH) < 150
      ) {
        return;
      }
      lastWinW = nextW;
      lastWinH = nextH;
      const scale = !splashLanterns && nextW < 768 ? 0.5 : 1;
      cvs.width = Math.max(1, Math.round(nextW * scale));
      cvs.height = Math.max(1, Math.round(nextH * scale));
    };
    const handleResize = () => resize(false);
    resize(true);
    window.addEventListener('resize', handleResize);

    const buildLanternSprite = (
      tier: 'spark' | 'far' | 'mid' | 'near'
    ): HTMLCanvasElement => {
      const sp = document.createElement('canvas');
      const dim =
        tier === 'near' ? 128 : tier === 'mid' ? 68 : tier === 'far' ? 32 : 14;
      sp.width = dim;
      sp.height = dim;
      const sctx = sp.getContext('2d');
      if (!sctx) return sp;
      const cx = dim / 2;
      const cy = dim / 2;

      if (tier === 'spark') {
        const g = sctx.createRadialGradient(cx, cy, 0.4, cx, cy, dim * 0.46);
        g.addColorStop(0, 'rgba(255, 250, 225, 1)');
        g.addColorStop(0.35, 'rgba(255, 188, 82, 0.85)');
        g.addColorStop(1, 'rgba(255, 130, 35, 0)');
        sctx.fillStyle = g;
        sctx.beginPath();
        sctx.arc(cx, cy, dim * 0.46, 0, Math.PI * 2);
        sctx.fill();
        return sp;
      }

      const halo = sctx.createRadialGradient(
        cx,
        cy + dim * 0.06,
        dim * 0.05,
        cx,
        cy,
        dim * 0.48
      );
      halo.addColorStop(0, 'rgba(255, 210, 115, 0.42)');
      halo.addColorStop(0.55, 'rgba(245, 138, 42, 0.16)');
      halo.addColorStop(1, 'rgba(220, 95, 25, 0)');
      sctx.fillStyle = halo;
      sctx.beginPath();
      sctx.arc(cx, cy, dim * 0.48, 0, Math.PI * 2);
      sctx.fill();

      const topY = cy - dim * 0.31;
      const shoulderY = cy - dim * 0.22;
      const botY = cy + dim * 0.24;
      const topW = dim * 0.215;
      const shoulderW = dim * 0.245;
      const botW = dim * 0.19;
      const rimRy = botW * 0.38;

      sctx.save();
      sctx.beginPath();
      sctx.moveTo(cx, topY - dim * 0.035);
      sctx.quadraticCurveTo(
        cx + topW * 0.72,
        topY - dim * 0.015,
        cx + shoulderW,
        shoulderY
      );
      sctx.quadraticCurveTo(
        cx + shoulderW * 0.96,
        (shoulderY + botY) * 0.52,
        cx + botW,
        botY
      );
      sctx.ellipse(cx, botY, botW, rimRy, 0, 0, Math.PI, false);
      sctx.quadraticCurveTo(
        cx - shoulderW * 0.96,
        (shoulderY + botY) * 0.52,
        cx - shoulderW,
        shoulderY
      );
      sctx.quadraticCurveTo(
        cx - topW * 0.72,
        topY - dim * 0.015,
        cx,
        topY - dim * 0.035
      );
      sctx.closePath();

      const bodyGrad = sctx.createLinearGradient(
        cx,
        topY - dim * 0.03,
        cx,
        botY + rimRy
      );
      bodyGrad.addColorStop(0, 'rgba(186, 86, 22, 0.92)');
      bodyGrad.addColorStop(0.28, 'rgba(232, 126, 34, 0.95)');
      bodyGrad.addColorStop(0.68, 'rgba(252, 178, 68, 0.98)');
      bodyGrad.addColorStop(1, 'rgba(255, 224, 130, 0.99)');
      sctx.fillStyle = bodyGrad;
      sctx.fill();

      const innerGlow = sctx.createRadialGradient(
        cx,
        botY - dim * 0.04,
        dim * 0.02,
        cx,
        botY - dim * 0.06,
        shoulderW * 1.15
      );
      innerGlow.addColorStop(0, 'rgba(255, 250, 210, 0.65)');
      innerGlow.addColorStop(0.55, 'rgba(255, 196, 88, 0.25)');
      innerGlow.addColorStop(1, 'rgba(200, 90, 20, 0)');
      sctx.fillStyle = innerGlow;
      sctx.fill();

      if (tier === 'near' || tier === 'mid') {
        sctx.strokeStyle = 'rgba(155, 65, 14, 0.22)';
        sctx.lineWidth = Math.max(0.8, dim * 0.009);
        [-0.52, 0.52].forEach((k) => {
          sctx.beginPath();
          sctx.moveTo(cx + topW * k * 0.55, topY);
          sctx.quadraticCurveTo(
            cx + shoulderW * k,
            (shoulderY + botY) * 0.5,
            cx + botW * k,
            botY - rimRy * 0.2
          );
          sctx.stroke();
        });
      }
      sctx.restore();

      sctx.save();
      sctx.beginPath();
      sctx.ellipse(cx, botY, botW, rimRy, 0, 0, Math.PI * 2);
      const mouthGrad = sctx.createRadialGradient(
        cx,
        botY,
        dim * 0.01,
        cx,
        botY,
        botW
      );
      mouthGrad.addColorStop(0, 'rgba(255, 252, 228, 1)');
      mouthGrad.addColorStop(0.45, 'rgba(255, 214, 112, 0.98)');
      mouthGrad.addColorStop(0.85, 'rgba(235, 142, 42, 0.96)');
      mouthGrad.addColorStop(1, 'rgba(175, 78, 18, 0.95)');
      sctx.fillStyle = mouthGrad;
      sctx.fill();

      sctx.strokeStyle = 'rgba(165, 72, 16, 0.85)';
      sctx.lineWidth = Math.max(0.8, dim * 0.012);
      sctx.stroke();

      if (tier === 'near') {
        sctx.strokeStyle = 'rgba(140, 58, 14, 0.45)';
        sctx.lineWidth = 0.9;
        sctx.beginPath();
        sctx.moveTo(cx - botW * 0.92, botY);
        sctx.lineTo(cx + botW * 0.92, botY);
        sctx.moveTo(cx, botY - rimRy * 0.88);
        sctx.lineTo(cx, botY + rimRy * 0.88);
        sctx.stroke();
      }

      const flameH = dim * (tier === 'near' ? 0.13 : 0.11);
      const flameW = dim * (tier === 'near' ? 0.042 : 0.048);
      const flameGrad = sctx.createRadialGradient(
        cx,
        botY - flameH * 0.25,
        0.5,
        cx,
        botY - flameH * 0.2,
        flameH * 0.95
      );
      flameGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      flameGrad.addColorStop(0.45, 'rgba(255, 240, 165, 0.98)');
      flameGrad.addColorStop(1, 'rgba(255, 165, 45, 0)');
      sctx.fillStyle = flameGrad;
      sctx.beginPath();
      sctx.ellipse(
        cx,
        botY - flameH * 0.22,
        flameW * 1.9,
        flameH * 0.85,
        0,
        0,
        Math.PI * 2
      );
      sctx.fill();

      sctx.fillStyle = '#ffffff';
      sctx.beginPath();
      sctx.moveTo(cx, botY - flameH * 0.92);
      sctx.quadraticCurveTo(
        cx + flameW,
        botY - flameH * 0.25,
        cx,
        botY + flameH * 0.18
      );
      sctx.quadraticCurveTo(
        cx - flameW,
        botY - flameH * 0.25,
        cx,
        botY - flameH * 0.92
      );
      sctx.fill();
      sctx.restore();

      return sp;
    };

    const buildPainterlyCloudSprite = (
      jadeTheme: boolean,
      variant = 0
    ): HTMLCanvasElement => {
      const sp = document.createElement('canvas');
      const w = 640;
      const h = 280;
      sp.width = w;
      sp.height = h;
      const c = sp.getContext('2d');
      if (!c) return sp;

      let seed = 4099 + variant * 6151;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      const pal = jadeTheme
        ? {
            shadowTop: '#3e6f8e',
            shadowBot: '#1c3d54',
            midTone: '#7fbcd8',
            softHighlight: '#c4ebfa',
            brightCrest: '#f4fcff',
            wisp: 'rgba(224, 248, 255, 0.85)',
          }
        : {
            shadowTop: '#4a6491',
            shadowBot: '#273654',
            midTone: '#7ea1cc',
            softHighlight: '#c7def7',
            brightCrest: '#f5faff',
            wisp: 'rgba(232, 244, 255, 0.85)',
          };

      const stampFluffyDome = (
        targetCtx: CanvasRenderingContext2D,
        cx: number,
        cy: number,
        r: number
      ) => {
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, r, 0, Math.PI * 2);
        targetCtx.fill();

        const subCount = 7;
        for (let i = 0; i < subCount; i++) {
          const ang =
            -Math.PI * 1.05 +
            (i / (subCount - 1)) * Math.PI * 1.1 +
            (rand() - 0.5) * 0.22;
          const dist = r * (0.58 + rand() * 0.26);
          const sr = r * (0.34 + rand() * 0.26);
          targetCtx.beginPath();
          targetCtx.arc(
            cx + Math.cos(ang) * dist,
            cy + Math.sin(ang) * dist,
            sr,
            0,
            Math.PI * 2
          );
          targetCtx.fill();
        }
      };

      let domes: [number, number, number][] = [];
      let wisps: [number, number, number, number][] = [];
      if (variant === 0) {
        domes = [
          [24, 132, 74],
          [88, 118, 64],
          [56, 162, 62],
          [148, 134, 52],
          [132, 166, 48],
          [206, 142, 42],
          [258, 136, 36],
          [306, 122, 38],
          [344, 138, 26],
          [184, 168, 40],
          [242, 166, 32],
        ];
        wisps = [
          [396, 126, 26, 4.5],
          [436, 136, 18, 3.2],
          [372, 152, 22, 3.5],
          [295, 84, 20, 3],
        ];
      } else if (variant === 1) {
        domes = [
          [606, 106, 82],
          [538, 122, 68],
          [578, 168, 70],
          [472, 142, 58],
          [508, 178, 56],
          [408, 156, 48],
          [442, 186, 46],
          [348, 168, 40],
          [294, 176, 32],
          [248, 182, 24],
        ];
        wisps = [
          [194, 182, 30, 4],
          [152, 174, 20, 3],
          [376, 112, 28, 4],
          [432, 96, 22, 3.2],
        ];
      } else {
        domes = [
          [130, 164, 38],
          [184, 154, 48],
          [248, 144, 56],
          [316, 150, 50],
          [378, 158, 42],
          [432, 166, 32],
          [282, 172, 46],
          [214, 174, 42],
        ];
        wisps = [
          [78, 168, 32, 4],
          [488, 168, 34, 4],
          [356, 118, 24, 3],
        ];
      }

      c.fillStyle = '#ffffff';
      domes.forEach(([dx, dy, dr]) => stampFluffyDome(c, dx, dy, dr));

      c.globalCompositeOperation = 'source-in';
      const baseGrad = c.createLinearGradient(0, 35, 0, 235);
      baseGrad.addColorStop(0, pal.midTone);
      baseGrad.addColorStop(0.55, pal.shadowTop);
      baseGrad.addColorStop(1, pal.shadowBot);
      c.fillStyle = baseGrad;
      c.fillRect(0, 0, w, h);

      c.globalCompositeOperation = 'source-atop';
      const lightShiftX = variant === 0 ? 7 : -8;
      c.fillStyle = pal.midTone;
      domes.forEach(([dx, dy, dr]) =>
        stampFluffyDome(c, dx + lightShiftX * 0.7, dy - dr * 0.18, dr * 0.88)
      );

      c.fillStyle = pal.softHighlight;
      domes.forEach(([dx, dy, dr]) =>
        stampFluffyDome(c, dx + lightShiftX, dy - dr * 0.3, dr * 0.74)
      );

      c.fillStyle = pal.brightCrest;
      domes.forEach(([dx, dy, dr], idx) => {
        if (idx % 3 !== 2) {
          stampFluffyDome(c, dx + lightShiftX * 1.15, dy - dr * 0.42, dr * 0.56);
        }
      });

      c.globalCompositeOperation = 'destination-out';
      const fadeBot = c.createLinearGradient(0, 158, 0, 242);
      fadeBot.addColorStop(0, 'rgba(0, 0, 0, 0)');
      fadeBot.addColorStop(0.7, 'rgba(0, 0, 0, 0.48)');
      fadeBot.addColorStop(1, 'rgba(0, 0, 0, 0.96)');
      c.fillStyle = fadeBot;
      c.fillRect(0, 158, w, 95);

      c.globalCompositeOperation = 'source-over';
      wisps.forEach(([wx, wy, wLen, wThick]) => {
        c.save();
        c.translate(wx, wy);
        c.rotate((rand() - 0.5) * 0.14);
        c.fillStyle = pal.wisp;
        c.beginPath();
        c.ellipse(0, 0, wLen, wThick, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = pal.brightCrest;
        c.beginPath();
        c.ellipse(
          -wLen * 0.18,
          -wThick * 0.22,
          wLen * 0.55,
          wThick * 0.62,
          0,
          0,
          Math.PI * 2
        );
        c.fill();
        c.restore();
      });

      return sp;
    };

    const isJade = mode === 'jade';

    if (splashLanterns) {
      const spriteSpark = buildLanternSprite('spark');
      const spriteFar = buildLanternSprite('far');
      const spriteMid = buildLanternSprite('mid');
      const spriteNear = buildLanternSprite('near');

      const cloudSprites = [
        buildPainterlyCloudSprite(isJade, 0),
        buildPainterlyCloudSprite(isJade, 1),
        buildPainterlyCloudSprite(isJade, 2),
      ];

      const clouds: CloudConfig[] = [
        {
          variant: 2,
          xRatio: 0.5,
          yRatio: 0.13,
          driftX: 0,
          wFactor: 0.95,
          minW: 360,
          maxW: 660,
          vx: 0.06,
          alpha: 0.34,
          phase: 0.5,
          flip: 1,
        },
        {
          variant: 0,
          xRatio: 0.18,
          yRatio: -0.03,
          driftX: 0,
          wFactor: 0.9,
          minW: 340,
          maxW: 600,
          vx: 0.1,
          alpha: 0.78,
          phase: 1.2,
          flip: 1,
        },
        {
          variant: 1,
          xRatio: 0.84,
          yRatio: 0.02,
          driftX: 0,
          wFactor: 0.96,
          minW: 360,
          maxW: 650,
          vx: -0.09,
          alpha: 0.8,
          phase: 2.8,
          flip: 1,
        },
      ];

      const createLanternParticle = (
        idx: number,
        total: number,
        prefill = false
      ): LanternParticle => {
        const w = cvs.width || window.innerWidth;
        const h = cvs.height || window.innerHeight;
        const depthRoll = idx / total;
        const layer =
          depthRoll < 0.56 ? 0 : depthRoll < 0.82 ? 1 : depthRoll < 0.955 ? 2 : 3;

        const spreadBonus = layer === 0 ? 0.25 : 0;
        const originX =
          w * (0.58 - spreadBonus + Math.random() * (0.52 + spreadBonus));
        const originY = h * (0.76 + Math.random() * 0.34);

        const vy =
          layer === 0
            ? 0.2 + Math.random() * 0.26
            : layer === 1
            ? 0.34 + Math.random() * 0.36
            : layer === 2
            ? 0.54 + Math.random() * 0.48
            : 0.78 + Math.random() * 0.62;
        const vx = -(vy * (0.38 + Math.random() * 0.46));

        const travelTicks = prefill ? Math.random() * ((h * 1.3) / vy) : 0;

        return {
          layer,
          x: originX + vx * travelTicks,
          y: originY - vy * travelTicks,
          vx,
          vy,
          drawSize:
            layer === 0
              ? 3.5 + Math.random() * 5.5
              : layer === 1
              ? 12 + Math.random() * 11
              : layer === 2
              ? 26 + Math.random() * 20
              : 54 + Math.random() * 38,
          swayAmp:
            layer === 0 ? 0.12 : layer === 1 ? 0.24 : layer === 2 ? 0.4 : 0.58,
          tiltBase: -0.08 + (Math.random() - 0.5) * 0.14,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: 0.016 + Math.random() * 0.022,
          alphaBase:
            layer === 0
              ? 0.55 + Math.random() * 0.45
              : layer === 1
              ? 0.76 + Math.random() * 0.24
              : 0.88 + Math.random() * 0.12,
          isButterfly: layer === 3 && idx % 19 === 0,
        };
      };

      const vw = cvs.width || window.innerWidth;
      const isMobileSplash = vw < 768;
      const totalLanterns = getBackdropParticleCount(vw, true, dense);
      const lanterns = Array.from({ length: totalLanterns }, (_, i) =>
        createLanternParticle(i, totalLanterns, true)
      );

      const drawUpperClouds = (w: number, h: number, timeSec: number) => {
        ctx.save();
        ctx.translate(w * 0.72, -20);
        ctx.rotate(-0.62);
        const rayGrad = ctx.createLinearGradient(0, 0, 0, h * 0.55);
        rayGrad.addColorStop(0, 'rgba(210, 236, 255, 0.08)');
        rayGrad.addColorStop(1, 'rgba(210, 236, 255, 0)');
        ctx.fillStyle = rayGrad;
        ctx.fillRect(-18, 0, 36, h * 0.55);
        ctx.fillRect(54, 0, 18, h * 0.48);
        ctx.restore();

        clouds.forEach((cl) => {
          const spr = cloudSprites[cl.variant];
          const drawW = Math.min(cl.maxW, Math.max(cl.minW, w * cl.wFactor));
          const drawH = drawW * (spr.height / spr.width);

          cl.driftX += cl.vx;
          const span = w + drawW;
          let cx = (cl.xRatio * w + cl.driftX + drawW * 0.5) % span;
          if (cx < 0) cx += span;
          cx -= drawW * 0.5;

          const bobY = h * cl.yRatio + Math.sin(timeSec * 0.4 + cl.phase) * 3.5;

          ctx.save();
          ctx.globalAlpha = cl.alpha;
          ctx.translate(cx, bobY + drawH * 0.5);
          ctx.scale(cl.flip, 1);
          ctx.drawImage(spr, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
          ctx.restore();
        });
      };

      const drawMountainsAndCrownPalace = (
        w: number,
        h: number,
        timeSec: number
      ) => {
        ctx.save();
        const farMtnGrad = ctx.createLinearGradient(0, h * 0.68, 0, h);
        if (isJade) {
          farMtnGrad.addColorStop(0, 'rgba(16, 52, 68, 0.72)');
          farMtnGrad.addColorStop(1, 'rgba(6, 20, 29, 0.96)');
        } else {
          farMtnGrad.addColorStop(0, 'rgba(52, 22, 36, 0.74)');
          farMtnGrad.addColorStop(1, 'rgba(16, 8, 15, 0.96)');
        }
        ctx.fillStyle = farMtnGrad;
        ctx.beginPath();
        ctx.moveTo(0, h);
        ctx.lineTo(0, h * 0.86);
        ctx.quadraticCurveTo(w * 0.16, h * 0.77, w * 0.32, h * 0.84);
        ctx.quadraticCurveTo(w * 0.48, h * 0.9, w * 0.62, h * 0.79);
        ctx.quadraticCurveTo(w * 0.78, h * 0.67, w, h * 0.75);
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();

        const palaceX = w - Math.min(w * 0.2, 135);
        const palaceY = h * 0.77;
        const pulse = 0.92 + 0.08 * Math.sin(timeSec * 2.1);

        const aura = ctx.createRadialGradient(
          palaceX,
          palaceY - 18,
          6,
          palaceX,
          palaceY - 18,
          Math.max(130, w * 0.24) * pulse
        );
        if (isJade) {
          aura.addColorStop(0, 'rgba(210, 250, 255, 0.55)');
          aura.addColorStop(0.45, 'rgba(72, 185, 215, 0.22)');
          aura.addColorStop(1, 'rgba(16, 52, 68, 0)');
        } else {
          aura.addColorStop(0, 'rgba(255, 232, 168, 0.62)');
          aura.addColorStop(0.45, 'rgba(226, 125, 58, 0.26)');
          aura.addColorStop(1, 'rgba(42, 14, 24, 0)');
        }
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(palaceX, palaceY - 18, Math.max(130, w * 0.24), 0, Math.PI * 2);
        ctx.fill();

        const scale = Math.max(0.78, Math.min(1.22, w / 430));
        ctx.save();
        ctx.translate(palaceX, palaceY);
        ctx.scale(scale, scale);

        const templeSilhouette = isJade ? '#081b26' : '#190a13';
        const roofRimColor = isJade
          ? 'rgba(155, 231, 247, 0.55)'
          : 'rgba(245, 200, 118, 0.62)';
        const windowGlow = isJade ? '#bff6ff' : '#ffd984';

        ctx.fillStyle = templeSilhouette;
        ctx.fillRect(-56, -2, 112, 14);
        ctx.fillRect(-44, -10, 88, 9);
        ctx.strokeStyle = roofRimColor;
        ctx.lineWidth = 1;
        ctx.strokeRect(-44, -10, 88, 3);

        const drawCurvedRoof = (
          yTop: number,
          halfSpan: number,
          roofH: number
        ) => {
          ctx.fillStyle = templeSilhouette;
          ctx.beginPath();
          ctx.moveTo(0, yTop - roofH);
          ctx.quadraticCurveTo(
            halfSpan * 0.55,
            yTop - roofH * 0.25,
            halfSpan,
            yTop - roofH * 0.38
          );
          ctx.quadraticCurveTo(
            halfSpan * 0.82,
            yTop + 2,
            halfSpan * 0.68,
            yTop + 2
          );
          ctx.lineTo(-halfSpan * 0.68, yTop + 2);
          ctx.quadraticCurveTo(
            -halfSpan * 0.82,
            yTop + 2,
            -halfSpan,
            yTop - roofH * 0.38
          );
          ctx.quadraticCurveTo(
            -halfSpan * 0.55,
            yTop - roofH * 0.25,
            0,
            yTop - roofH
          );
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = roofRimColor;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(-halfSpan, yTop - roofH * 0.38);
          ctx.quadraticCurveTo(-halfSpan * 0.52, yTop + 1, 0, yTop - roofH + 1.5);
          ctx.quadraticCurveTo(
            halfSpan * 0.52,
            yTop + 1,
            halfSpan,
            yTop - roofH * 0.38
          );
          ctx.stroke();
        };

        ctx.fillStyle = templeSilhouette;
        ctx.fillRect(-34, -28, 68, 18);
        ctx.fillStyle = windowGlow;
        ctx.globalAlpha = 0.88 * pulse;
        ctx.fillRect(-18, -24, 8, 12);
        ctx.fillRect(-4, -25, 8, 13);
        ctx.fillRect(10, -24, 8, 12);
        ctx.globalAlpha = 1;
        drawCurvedRoof(-28, 52, 13);

        ctx.fillStyle = templeSilhouette;
        ctx.fillRect(-23, -45, 46, 14);
        ctx.fillStyle = windowGlow;
        ctx.globalAlpha = 0.85 * pulse;
        ctx.fillRect(-10, -42, 6, 9);
        ctx.fillRect(-2, -42, 4, 9);
        ctx.fillRect(4, -42, 6, 9);
        ctx.globalAlpha = 1;
        drawCurvedRoof(-45, 38, 12);

        ctx.fillStyle = templeSilhouette;
        ctx.fillRect(-13, -58, 26, 10);
        ctx.fillStyle = windowGlow;
        ctx.fillRect(-3, -56, 6, 6);
        drawCurvedRoof(-58, 24, 10);

        ctx.strokeStyle = roofRimColor;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -68);
        ctx.lineTo(0, -76);
        ctx.stroke();
        ctx.fillStyle = windowGlow;
        ctx.beginPath();
        ctx.arc(0, -77, 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isJade ? '#8be9fd' : '#ff6b6b';
        ctx.beginPath();
        ctx.arc(-44, -27, 2.2, 0, Math.PI * 2);
        ctx.arc(44, -27, 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        const nearMtnGrad = ctx.createLinearGradient(w * 0.4, h * 0.72, w, h);
        if (isJade) {
          nearMtnGrad.addColorStop(0, '#0a2432');
          nearMtnGrad.addColorStop(1, '#040e15');
        } else {
          nearMtnGrad.addColorStop(0, '#220d18');
          nearMtnGrad.addColorStop(1, '#0c050a');
        }
        ctx.fillStyle = nearMtnGrad;
        ctx.beginPath();
        ctx.moveTo(w * 0.34, h);
        ctx.quadraticCurveTo(w * 0.52, h * 0.91, w * 0.64, h * 0.84);
        ctx.quadraticCurveTo(
          palaceX - 64 * scale,
          palaceY + 4,
          palaceX - 42 * scale,
          palaceY + 2
        );
        ctx.lineTo(palaceX + 46 * scale, palaceY + 2);
        ctx.quadraticCurveTo(w * 0.94, palaceY + 12, w * 1.03, h * 0.73);
        ctx.lineTo(w * 1.03, h);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = isJade
          ? 'rgba(130, 220, 240, 0.25)'
          : 'rgba(242, 182, 98, 0.28)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(w * 0.42, h * 0.97);
        ctx.quadraticCurveTo(
          w * 0.56,
          h * 0.89,
          palaceX - 44 * scale,
          palaceY + 2
        );
        ctx.stroke();

        ctx.fillStyle = isJade
          ? 'rgba(6, 22, 31, 0.92)'
          : 'rgba(17, 7, 14, 0.92)';
        ctx.beginPath();
        ctx.moveTo(0, h);
        ctx.lineTo(0, h * 0.89);
        ctx.quadraticCurveTo(w * 0.14, h * 0.85, w * 0.28, h * 0.94);
        ctx.lineTo(w * 0.38, h);
        ctx.closePath();
        ctx.fill();

        const mistGrad = ctx.createLinearGradient(0, h * 0.78, 0, h);
        if (isJade) {
          mistGrad.addColorStop(0, 'rgba(56, 158, 186, 0)');
          mistGrad.addColorStop(0.6, 'rgba(86, 188, 214, 0.12)');
          mistGrad.addColorStop(1, 'rgba(130, 226, 245, 0.22)');
        } else {
          mistGrad.addColorStop(0, 'rgba(186, 74, 58, 0)');
          mistGrad.addColorStop(0.6, 'rgba(218, 118, 68, 0.13)');
          mistGrad.addColorStop(1, 'rgba(245, 178, 88, 0.25)');
        }
        ctx.fillStyle = mistGrad;
        ctx.fillRect(0, h * 0.78, w, h * 0.22);

        ctx.restore();
      };

      const startTime = performance.now();
      let lastSplashDraw = 0;
      const splashIntervalMs = isMobileSplash ? 52 : 34;

      const renderSplash = (now: number) => {
        if (
          (typeof document !== 'undefined' && document.hidden) ||
          (lastSplashDraw !== 0 && now - lastSplashDraw < splashIntervalMs)
        ) {
          rafId = requestAnimationFrame(renderSplash);
          return;
        }

        const w = cvs.width;
        const h = cvs.height;
        const timeSec = Math.max(0, (now - startTime) / 1000);
        ctx.clearRect(0, 0, w, h);

        drawUpperClouds(w, h, timeSec);

        const cornerGlow = ctx.createRadialGradient(
          w * 0.88,
          h * 0.92,
          10,
          w * 0.88,
          h * 0.92,
          w * 0.65
        );
        if (isJade) {
          cornerGlow.addColorStop(0, 'rgba(130, 226, 245, 0.34)');
          cornerGlow.addColorStop(0.5, 'rgba(46, 138, 168, 0.14)');
          cornerGlow.addColorStop(1, 'rgba(12, 35, 48, 0)');
        } else {
          cornerGlow.addColorStop(0, 'rgba(248, 176, 78, 0.38)');
          cornerGlow.addColorStop(0.5, 'rgba(186, 64, 58, 0.15)');
          cornerGlow.addColorStop(1, 'rgba(24, 10, 18, 0)');
        }
        ctx.fillStyle = cornerGlow;
        ctx.fillRect(0, 0, w, h);

        const updateAndDrawLanternLayer = (targetLayers: number[]) => {
          for (let i = 0; i < lanterns.length; i++) {
            const p = lanterns[i];
            if (!targetLayers.includes(p.layer)) continue;

            p.phase += p.phaseSpeed;
            p.y -= p.vy;
            p.x += p.vx + Math.sin(p.phase) * p.swayAmp;

            const topLimit = p.layer <= 1 ? -24 : -70;
            if (p.y < topLimit || p.x < -75) {
              const respawned = createLanternParticle(i, totalLanterns, false);
              p.x = respawned.x;
              p.y = respawned.y;
              p.vx = respawned.vx;
              p.vy = respawned.vy;
            }

            const flicker = 0.88 + 0.12 * Math.sin(p.phase * 2.1);
            ctx.globalAlpha = Math.min(1, p.alphaBase * flicker);

            if (p.isButterfly) {
              ctx.save();
              ctx.translate(p.x, p.y);
              const wingScale = 0.45 + 0.55 * Math.abs(Math.sin(p.phase * 2.2));
              ctx.scale(wingScale, 1);
              ctx.fillStyle = isJade
                ? 'rgba(205, 244, 255, 0.88)'
                : 'rgba(248, 240, 255, 0.9)';
              const bSize = p.drawSize * 0.2;
              ctx.beginPath();
              ctx.arc(-bSize * 0.45, 0, bSize * 0.48, 0, Math.PI * 2);
              ctx.arc(bSize * 0.45, 0, bSize * 0.48, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            } else if (p.layer === 0) {
              const half = p.drawSize * 0.5;
              ctx.drawImage(
                spriteSpark,
                p.x - half,
                p.y - half,
                p.drawSize,
                p.drawSize
              );
            } else {
              const spr =
                p.layer === 1
                  ? spriteFar
                  : p.layer === 2
                  ? spriteMid
                  : spriteNear;
              const half = p.drawSize * 0.5;
              const tilt = p.tiltBase + Math.sin(p.phase) * 0.055;
              ctx.save();
              ctx.translate(p.x, p.y);
              ctx.rotate(tilt);
              ctx.drawImage(spr, -half, -half, p.drawSize, p.drawSize);
              ctx.restore();
            }
          }
          ctx.globalAlpha = 1;
        };

        updateAndDrawLanternLayer([0, 1, 2]);
        drawMountainsAndCrownPalace(w, h, timeSec);
        updateAndDrawLanternLayer([3]);

        lastSplashDraw = performance.now();
        rafId = requestAnimationFrame(renderSplash);
      };

      rafId = requestAnimationFrame(renderSplash);
      return () => {
        window.removeEventListener('resize', handleResize);
        if (rafId !== null) cancelAnimationFrame(rafId);
      };
    }

    const vw = window.innerWidth;
    const isMobileAmbient = vw < 768;
    const sizeScale = isMobileAmbient ? 0.5 : 1;
    const count = getBackdropParticleCount(vw, false, dense);
    const particles = Array.from({ length: count }, () => ({
      x: Math.random() * cvs.width,
      y: Math.random() * cvs.height,
      size: (dense ? 5 + Math.random() * 8 : 3 + Math.random() * 6) * sizeScale,
      vy: (0.25 + Math.random() * 0.45) * sizeScale,
      phase: Math.random() * Math.PI * 2,
      isButterfly: Math.random() > 0.62,
    }));

    // Pre-bake ambient orb glow sprite once to avoid per-particle radial gradients each frame
    const orbSprite = document.createElement('canvas');
    orbSprite.width = 48;
    orbSprite.height = 48;
    const octx = orbSprite.getContext('2d');
    if (octx) {
      const grad = octx.createRadialGradient(24, 24, 1, 24, 24, 22);
      if (isJade) {
        grad.addColorStop(0, 'rgba(235, 252, 255, 0.9)');
        grad.addColorStop(0.45, 'rgba(96, 195, 216, 0.42)');
        grad.addColorStop(1, 'rgba(96, 195, 216, 0)');
      } else {
        grad.addColorStop(0, 'rgba(255, 245, 210, 0.92)');
        grad.addColorStop(0.45, 'rgba(230, 162, 76, 0.48)');
        grad.addColorStop(1, 'rgba(200, 62, 77, 0)');
      }
      octx.fillStyle = grad;
      octx.beginPath();
      octx.arc(24, 24, 22, 0, Math.PI * 2);
      octx.fill();

      octx.fillStyle = isJade ? '#dff9ff' : '#ffe2a8';
      octx.beginPath();
      octx.ellipse(24, 24, 5, 7, 0, 0, Math.PI * 2);
      octx.fill();
    }

    let lastAmbientDraw = 0;
    const ambientIntervalMs = isMobileAmbient ? 95 : 65;

    const render = (now: number) => {
      if (
        (typeof document !== 'undefined' && document.hidden) ||
        (lastAmbientDraw !== 0 && now - lastAmbientDraw < ambientIntervalMs)
      ) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const w = cvs.width;
      const h = cvs.height;
      ctx.clearRect(0, 0, w, h);

      particles.forEach((p) => {
        p.phase += 0.03;
        p.y -= p.vy;
        p.x += Math.sin(p.phase) * 0.35;
        if (p.y < -30) {
          p.y = h + 25;
          p.x = Math.random() * w;
        }

        if (p.isButterfly) {
          ctx.save();
          ctx.translate(p.x, p.y);
          const wingScale = 0.45 + 0.55 * Math.abs(Math.sin(p.phase * 2.1));
          ctx.scale(wingScale, 1);
          ctx.fillStyle = isJade
            ? 'rgba(205, 244, 255, 0.75)'
            : 'rgba(245, 238, 255, 0.78)';
          ctx.beginPath();
          ctx.arc(-p.size * 0.45, 0, p.size * 0.48, 0, Math.PI * 2);
          ctx.arc(p.size * 0.45, 0, p.size * 0.48, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          const drawDim = p.size * 4.8;
          ctx.drawImage(
            orbSprite,
            p.x - drawDim * 0.5,
            p.y - drawDim * 0.5,
            drawDim,
            drawDim
          );
        }
      });

      lastAmbientDraw = performance.now();
      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [mode, dense, splashLanterns, paused]);

  return (
    <canvas
      ref={canvasRef}
      data-testid={splashLanterns ? 'splash-backdrop-canvas' : 'ambient-backdrop-canvas'}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-0"
    />
  );
}
