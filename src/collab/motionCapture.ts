import type { StudioConfig } from '../studioMeta';
import type { StudioCore } from '../wasm/studioCore';

export interface MotionCaptureBundle {
  filmstripBlob: Blob;
  videoBlob: Blob | null;
  durationMs: number;
  frameCount: number;
  configSummary: string;
}

export type FrameRenderer = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  config: StudioConfig,
  progress: number,
  elapsedMs: number,
) => void;

/**
 * Default pluggable frame renderer for the starter specimen.
 * Swap this out to match your custom UI element when cloning `studio-kit`.
 */
export const renderDefaultSpecimenFrame: FrameRenderer = (ctx, w, h, config, p, _elapsedMs) => {
  ctx.clearRect(0, 0, w, h);

  const bg = ctx.createRadialGradient(w * 0.5, h * 0.35, 20, w * 0.5, h * 0.5, w * 0.65);
  bg.addColorStop(0, '#fcfbf8');
  bg.addColorStop(1, '#f4f2ec');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cw = 240;
  const ch = 152;
  const cx = (w - cw) * 0.5;
  const cy = (h - ch) * 0.5;

  let scale = 1;
  let offsetY = 0;
  let opacity = 1;
  let blurPx = 0;

  if (config.reducedMotion) {
    opacity = Math.max(0, Math.min(1, p));
  } else if (config.antiPattern) {
    const c = Math.pow(Math.max(0, Math.min(1, p)), 3);
    scale = Math.max(0.01, c);
    offsetY = (1 - c) * 16;
    opacity = c;
  } else {
    const base = Math.max(0.5, Math.min(0.99, config.startScale));
    scale = base + (1 - base) * p;
    offsetY = -(1 - p) * 16;
    opacity = Math.max(0, Math.min(1, p * 1.25));
    blurPx = config.materialBlurPx * Math.max(0, 1 - p);
  }

  ctx.save();
  ctx.globalAlpha = opacity;
  if (blurPx > 0.25) ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  ctx.translate(cx + cw * 0.5, cy + ch * 0.5 + offsetY);
  ctx.scale(scale, scale);
  ctx.translate(-(cx + cw * 0.5), -(cy + ch * 0.5));

  ctx.shadowColor = 'rgba(28, 25, 23, 0.14)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 12;
  ctx.fillStyle = config.reducedTransparency ? '#ffffff' : 'rgba(255, 255, 255, 0.86)';
  ctx.beginPath();
  ctx.roundRect(cx, cy, cw, ch, 16);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.strokeStyle = 'rgba(28, 25, 23, 0.1)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#1c1917';
  ctx.font = '600 15px -apple-system, BlinkMacSystemFont, Inter, system-ui, sans-serif';
  ctx.fillText('Specimen Surface', cx + 22, cy + 44);
  ctx.fillStyle = '#78716c';
  ctx.font = '400 12.5px -apple-system, BlinkMacSystemFont, Inter, system-ui, sans-serif';
  ctx.fillText('Driven by Blood WebAssembly', cx + 22, cy + 68);

  ctx.fillStyle = '#1c1917';
  ctx.beginPath();
  ctx.roundRect(cx + 22, cy + 94, 112, 34, 10);
  ctx.fill();
  ctx.fillStyle = '#faf9f5';
  ctx.font = '600 12.5px -apple-system, BlinkMacSystemFont, Inter, system-ui, sans-serif';
  ctx.fillText('Primary Action', cx + 36, cy + 115);

  ctx.restore();
};

/**
 * Zero-permission motion recorder driven by Blood WASM:
 * produces BOTH a 5-frame PNG Motion Filmstrip AND a 60fps WebM video clip.
 */
export async function recordMotionCapture(
  core: StudioCore,
  config: StudioConfig,
  renderFrame: FrameRenderer = renderDefaultSpecimenFrame,
): Promise<MotionCaptureBundle> {
  const frameW = 360;
  const frameH = 320;
  const bouncePct = Math.max(0, Math.min(85, Math.round(((1 - config.dampingRatio) / 0.8) * 100)));
  const summary = `Bounce ${bouncePct}% · ${Math.round(config.response * 1000)}ms · Start ${Math.round(config.startScale * 100)}% · Blur ${config.materialBlurPx}px`;

  // 1. 5-frame PNG Motion Filmstrip
  const sampleMs = [20, 65, 130, 220, 360];
  const stripCanvas = document.createElement('canvas');
  const tileW = 240;
  const tileH = 220;
  const headerH = 28;
  stripCanvas.width = tileW * sampleMs.length;
  stripCanvas.height = tileH + headerH;
  const sCtx = stripCanvas.getContext('2d');

  if (sCtx) {
    sCtx.fillStyle = '#faf9f5';
    sCtx.fillRect(0, 0, stripCanvas.width, stripCanvas.height);

    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = frameW;
    tileCanvas.height = frameH;
    const tCtx = tileCanvas.getContext('2d');

    if (tCtx) {
      let simMs = 0;
      let pos = 0;
      let vel = 0;
      const stepMs = 5;

      sampleMs.forEach((targetMs, i) => {
        while (simMs < targetMs) {
          const next = core.stepSpring(pos, vel, 1.0, config.dampingRatio, config.response, stepMs / 1000);
          pos = next.pos;
          vel = next.vel;
          simMs += stepMs;
        }
        renderFrame(tCtx, frameW, frameH, config, pos, targetMs);
        const ox = i * tileW;
        sCtx.drawImage(tileCanvas, 0, 0, frameW, frameH, ox, headerH, tileW, tileH);

        sCtx.fillStyle = '#18181b';
        sCtx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        sCtx.fillText(`${targetMs}ms · pos ${pos.toFixed(2)}`, ox + 10, 18);

        if (i > 0) {
          sCtx.fillStyle = 'rgba(24, 24, 27, 0.1)';
          sCtx.fillRect(ox, 0, 1, stripCanvas.height);
        }
      });
    }
  }

  const filmstripBlob = await new Promise<Blob>((resolve, reject) => {
    stripCanvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode filmstrip PNG'));
    }, 'image/png');
  });

  // 2. 60fps WebM motion clip (open -> settle -> close, ~960ms)
  let videoBlob: Blob | null = null;
  if (typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function') {
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        ? 'video/webm;codecs=vp8'
        : MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : '';

    if (mimeType) {
      const recCanvas = document.createElement('canvas');
      recCanvas.width = frameW;
      recCanvas.height = frameH;
      const rCtx = recCanvas.getContext('2d');
      if (rCtx) {
        const stream = recCanvas.captureStream(60);
        const chunks: BlobPart[] = [];
        const recorder = new MediaRecorder(stream, {
          mimeType,
          videoBitsPerSecond: 1_200_000,
        });
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };

        const stopped = new Promise<Blob>((resolve) => {
          recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
        });

        recorder.start();
        let pos = 0;
        let vel = 0;
        const totalDurationMs = 960;
        const startTs = performance.now();
        let lastTs = startTs;

        await new Promise<void>((resolve) => {
          const drawLoop = (now: number) => {
            const elapsed = now - startTs;
            const dt = Math.min(0.05, Math.max(0.004, (now - lastTs) / 1000)) * config.slowMo;
            lastTs = now;

            const isClosing = elapsed > 660;
            const target = isClosing ? 0.0 : 1.0;
            const resp = isClosing ? config.response * config.exitSpeedBoost : config.response;
            const next = core.stepSpring(pos, vel, target, config.dampingRatio, resp, dt);
            pos = next.pos;
            vel = next.vel;

            renderFrame(rCtx, frameW, frameH, config, pos, elapsed);

            if (elapsed < totalDurationMs) {
              requestAnimationFrame(drawLoop);
            } else {
              resolve();
            }
          };
          requestAnimationFrame(drawLoop);
        });

        recorder.stop();
        videoBlob = await stopped;
      }
    }
  }

  return {
    filmstripBlob,
    videoBlob,
    durationMs: 960,
    frameCount: sampleMs.length,
    configSummary: summary,
  };
}
