import { memo, useEffect, useRef } from 'react';
export type Orbit =
  'idle' | 'listening' | 'thinking' | 'loading' | 'speaking' | 'decision' | 'done' | 'muted';
export interface Levels {
  input: number;
  output: number;
}
type Paint = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const stops = (gradient: CanvasGradient, colors: [number, string][]) => {
  for (const [pos, color] of colors) gradient.addColorStop(pos, color);
  return gradient;
};
let texture: HTMLCanvasElement | undefined;
function silk() {
  if (texture) return texture;
  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const ctx = tile.getContext('2d');
  if (!ctx) return;
  const grain = ctx.createImageData(256, 256);
  let seed = 5537;
  for (let i = 0; i < grain.data.length; i += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    const g = seed >>> 24;
    grain.data.set([g, g, g, 42], i);
  }
  ctx.putImageData(grain, 0, 0);
  texture = tile;
  return tile;
}
const leaf = (
  c: Paint,
  edge: [number, number, number, number, number, number, number, number],
  style: CanvasGradient,
  light: string,
  veins: boolean,
) => {
  const [x, y, a, b, d, e, u, v] = edge;
  const line = (t: number) => {
    c.beginPath();
    c.moveTo(x, y + t * 0.1);
    c.bezierCurveTo(a, b + t * 0.4, d, e + t * 1.25, u, v + t);
  };
  line(0);
  c.lineTo(u, 260);
  c.lineTo(x, 260);
  c.closePath();
  c.fillStyle = style;
  c.fill();
  c.save();
  c.clip();
  if (veins) {
    c.strokeStyle = 'rgba(229,255,221,.32)';
    c.lineWidth = 0.48;
    for (let i = 1; i < 21; i++) {
      line(i * 2.9 + i * i * 0.055);
      c.stroke();
    }
  }
  c.restore();
  line(0);
  c.strokeStyle = light;
  c.lineWidth = 1.3;
  c.stroke();
};
function paint(c: Paint, phase: Orbit, t: number, power: number, small: boolean) {
  const audible = phase === 'speaking';
  const listen = phase === 'listening';
  const k = power * (audible || listen ? 1 : 0);
  const shift = listen || audible || phase === 'thinking' ? Math.sin(t * 2.15) * (2.3 + 5 * k) : 0;
  const progress = phase === 'thinking' ? (1 - Math.cos(t * 2.9)) * 0.5 : 0;
  const crest = listen ? 8 * k : phase === 'done' ? 4 * Math.sin(Math.min(1, t / 0.48) * Math.PI) : 0;
  const sun = audible ? 16 * k : 0;
  const sky = stops(c.createRadialGradient(108, 140, 5, 110, 140, 141), [
    [0, '#fffde6'],
    [0.18, '#fff1a9'],
    [0.38, '#f6dc88'],
    [0.57, '#b7e4c4'],
    [0.77, '#62c6bf'],
    [0.96, '#198595'],
    [1, '#12627e'],
  ]);
  const sunX = 113 + shift * 0.32,
    sunY = 112 - sun * 0.32;
  c.clearRect(0, 0, 240, 240);
  c.save();
  c.beginPath();
  c.arc(120, 120, 118, 0, tau);
  c.clip();
  c.fillStyle = sky;
  c.fillRect(0, 0, 240, 240);
  const glow = (x: number, y: number, r: number, colors: [number, string][]) => {
    c.fillStyle = stops(c.createRadialGradient(x, y, 0, x, y, r), colors);
    c.fillRect(0, 0, 240, 240);
  };
  glow(57, 32, 105, [
    [0, '#efffefbd'],
    [0.6, '#beeee729'],
    [1, '#e7fcff00'],
  ]);
  glow(220, 101, 125, [
    [0, '#19c7d3cb'],
    [0.7, '#2299bd10'],
    [1, '#13556300'],
  ]);
  glow(sunX, sunY, 85 + sun, [
    [0, '#fffef6'],
    [0.38, '#fff8c1f2'],
    [0.54, '#ffcb56ad'],
    [1, '#fac84700'],
  ]);
  if (!small) {
    c.save();
    c.translate(sunX, sunY);
    c.strokeStyle = '#ffffe35e';
    c.lineWidth = 0.5;
    for (let i = 0; i <= 40; i++) {
      c.rotate(Math.PI / 40);
      c.beginPath();
      c.moveTo(-36, 0);
      c.lineTo(-65 - (i % 3) * 4, 0);
      c.stroke();
    }
    c.restore();
  }
  c.fillStyle = stops(c.createLinearGradient(90, 77, 109, 143), [
    [0, '#fffdeb'],
    [0.53, '#fff4b8'],
    [1, '#ffc441'],
  ]);
  c.beginPath();
  c.arc(sunX, sunY, 30 + sun * 0.35, 0, tau);
  c.fill();
  const low = stops(c.createLinearGradient(0, 85, 203, 186), [
    [0, '#20a898'],
    [0.38, '#83c788'],
    [0.65, '#efd86f'],
    [1, '#46c5ab'],
  ]);
  leaf(c, [-10, 70, 62, 55, 147, 178 + shift, 254, 91], low, '#f9ffceae', false);
  const east = stops(c.createLinearGradient(174, 61, 108, 194), [
    [0, '#027f87'],
    [0.32, '#2bbda7'],
    [0.58, '#71d9a2'],
    [0.72, '#169988'],
    [1, '#14715b'],
  ]);
  leaf(
    c,
    [249, 42 + shift, 188 + progress * 18, 136 - crest, 112, 98 + shift, 2, 177],
    east,
    '#b6fff0bf',
    !small,
  );
  const west = stops(c.createLinearGradient(42, 70, 132, 196), [
    [0, '#147c50'],
    [0.27, '#7bc351'],
    [0.46, '#bedf63'],
    [0.67, '#35b269'],
    [0.91, '#087e60'],
    [1, '#066854'],
  ]);
  leaf(
    c,
    [-6, 66 - shift, 38, 147 - crest, 93 + progress * 9, 95 - shift, 211, 205],
    west,
    '#faffcecc',
    !small,
  );
  const lowWest = stops(c.createLinearGradient(18, 109, 92, 229), [
    [0, '#07584e'],
    [0.45, '#069065'],
    [0.75, '#23ad71'],
    [1, '#02685b'],
  ]);
  leaf(c, [-24, 65, 11, 166 + shift, 131, 120 - crest, 200, 233], lowWest, '#bbf48685', !small);
  const front = stops(c.createLinearGradient(127, 112, 173, 240), [
    [0, '#b4f2af'],
    [0.23, '#35c79f'],
    [0.46, '#019b8b'],
    [0.69, '#04736d'],
    [1, '#103c55'],
  ]);
  leaf(
    c,
    [248, 66 + shift, 214, 158 + crest, 132 - progress * 14, 124 + shift, 19, 217],
    front,
    '#c7fff2d1',
    !small,
  );
  const pool = stops(c.createLinearGradient(248, 134, 121, 245), [
    [0, '#13ada8'],
    [0.19, '#068c8a'],
    [0.46, '#005769'],
    [0.83, '#093b52'],
    [1, '#158986'],
  ]);
  leaf(c, [249, 94, 206, 188 - crest, 134, 167 - shift, 17, 234], pool, '#75d6b9a6', !small);
  glow(125, 100, 146, [
    [0.55, '#062b5100'],
    [0.79, '#08384824'],
    [0.9, '#01345a6e'],
    [1, '#0220398a'],
  ]);
  if (!small) {
    const tile = silk();
    if (tile) {
      c.globalCompositeOperation = 'soft-light';
      c.drawImage(tile, 0, 0, 240, 240);
      c.globalCompositeOperation = 'source-over';
    }
  }
  c.fillStyle = stops(c.createRadialGradient(120, 120, 92, 120, 120, 118), [
    [0, '#64ffdf00'],
    [0.68, '#91fce319'],
    [0.93, '#c3ffff65'],
    [1, '#e5ffffb0'],
  ]);
  c.fillRect(0, 0, 240, 240);
  c.beginPath();
  c.ellipse(84, 27, 50, 8, -0.34, 0, tau);
  c.fillStyle = '#ffffff32';
  c.fill();
  c.beginPath();
  c.arc(120, 120, 115, Math.PI * 1.08, Math.PI * 1.59);
  c.strokeStyle = '#e5ffffbe';
  c.lineWidth = 1.15;
  c.stroke();
  // A narrow reflection travels along the lower leaf as the player starts.
  // Only the output meter changes its intensity, never the microphone.
  const light = audible ? Math.min(1, t / 0.68) : 0.42;
  const band = stops(c.createLinearGradient(12, 0, 228, 0), [
    [0, '#ffc56100'],
    [light * 0.76, '#ffbd4840'],
    [light * 0.76 + 0.12, '#fff1a4'],
    [1, '#ffc56100'],
  ]);
  c.beginPath();
  c.moveTo(5, 180);
  c.bezierCurveTo(76, 210, 173, 171 - sun, 236, 139);
  c.strokeStyle = band;
  c.lineWidth = (small ? 3.3 : 1.4) + sun * 0.16;
  c.stroke();
  if (phase === 'loading') {
    const angle = (1 - Math.pow(1 - Math.min(t / 1.35, 1), 2)) * tau - 1.2;
    c.beginPath();
    c.arc(120, 120, 115, angle - 1.05, angle);
    c.lineWidth = 3;
    c.lineCap = 'round';
    c.strokeStyle = '#fff5bf';
    c.stroke();
  }
  c.restore();
}

export const Sunrise = memo(function Sunrise({
  phase,
  levels,
  small,
}: {
  phase: Orbit;
  levels: Levels;
  small: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext('2d', { alpha: true });
    if (!node || !ctx) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pixels = Math.round((small ? 76 : 200) * Math.min(window.devicePixelRatio || 1, 2));
    if (node.width !== pixels) node.width = node.height = pixels;
    ctx.setTransform(pixels / 240, 0, 0, pixels / 240, 0, 0);
    const start = performance.now();
    let raf = 0,
      last = -50,
      energy = 0;
    const frame = (now: number) => {
      if (document.hidden) return;
      const t = (now - start) / 1000;
      const draw =
        !motion.matches &&
        (phase === 'speaking' ||
          phase === 'listening' ||
          phase === 'thinking' ||
          (phase === 'loading' && t < 1.35) ||
          (phase === 'done' && t < 0.5));
      if (draw) raf = requestAnimationFrame(frame);
      if (draw && now - last < 30) return;
      last = now;
      const sample = phase === 'listening' ? levels.input : levels.output;
      const target = motion.matches ? 0 : Math.max(0, Math.min(1, sample));
      energy += (target - energy) * (target > energy ? 0.55 : 0.14);
      paint(ctx, phase, motion.matches ? 0 : t, energy, small);
    };
    function renew() {
      cancelAnimationFrame(raf);
      last = -50;
      frame(performance.now());
    }
    renew();
    motion.addEventListener?.('change', renew);
    document.addEventListener('visibilitychange', renew);
    return () => {
      cancelAnimationFrame(raf);
      motion.removeEventListener?.('change', renew);
      document.removeEventListener('visibilitychange', renew);
    };
  }, [levels, phase, small]);
  return <canvas ref={canvas} className="fa-sunrise" aria-hidden="true" width={240} height={240} />;
});

export const Horizon = memo(function Horizon() {
  return (
    <svg
      aria-hidden="true"
      className="fa-horizon"
      viewBox="0 0 440 170"
      preserveAspectRatio="none"
      fill="none"
    >
      {Array.from({ length: 12 }, (_, i) => (
        <path
          key={i}
          d={`M-12 ${25 + i * 6} C 65 ${-4 + i * 9}, 119 ${149 - i * 0.6}, 238 ${122 + i * 3} S 352 ${34 + i * 6}, 461 ${59 + i * 7}`}
        />
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <path
          key={i + 13}
          d={`M-12 ${72 + i * 5} C 95 ${127 + i * 3}, 130 ${61 + i * 10}, 254 ${90 + i * 8} S 387 ${118 + i * 4}, 458 ${65 + i * 8}`}
        />
      ))}
    </svg>
  );
});
