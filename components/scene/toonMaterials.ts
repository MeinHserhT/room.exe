'use client';

import * as THREE from 'three';
import type { FloorFinishId, LightingMood, WallFinishId } from '@/lib/geometry/types';

export const ANIME_INK_COLOR = '#2C2638';
export const ANIME_INK_NIGHT_COLOR = '#171422';

export function getAnimeInkColor(lightingMood: LightingMood): string {
  return lightingMood === 'night' ? ANIME_INK_NIGHT_COLOR : ANIME_INK_COLOR;
}

export function resolveOutlineColor(
  lightingMood: LightingMood,
  isSelected?: boolean,
  issueSeverity?: 'error' | 'warning' | null
): string {
  const isNight = lightingMood === 'night';
  if (issueSeverity === 'error') return isNight ? '#FB7185' : '#C81E3A';
  if (issueSeverity === 'warning') return isNight ? '#FBBF24' : '#9A4A06';
  if (isSelected) return isNight ? '#FF8E63' : '#C2411D';
  return getAnimeInkColor(lightingMood);
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function parseHexColor(hex: string): Rgb {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = parseInt(cleaned.charAt(0) + cleaned.charAt(0), 16);
    const g = parseInt(cleaned.charAt(1) + cleaned.charAt(1), 16);
    const b = parseInt(cleaned.charAt(2) + cleaned.charAt(2), 16);
    return { r, g, b };
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    return { r, g, b };
  }
  return { r: 216, g: 207, b: 196 };
}

function rgbToHex({ r, g, b }: Rgb): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((channel) => channel.toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * Blend two hex colors linearly (`t = 0` returns hexA, `t = 1` returns hexB).
 */
export function mixHex(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const a = parseHexColor(hexA);
  const b = parseHexColor(hexB);
  return rgbToHex({
    r: a.r + (b.r - a.r) * clamped,
    g: a.g + (b.g - a.g) * clamped,
    b: a.b + (b.b - a.b) * clamped,
  });
}

/**
 * Shift a hex color warmer/lighter (`amount > 0` toward cream highlight)
 * or deeper/cooler (`amount < 0` toward indigo-umber shadow) for anime shading harmony.
 */
export function tintHex(hex: string, amount: number): string {
  if (amount === 0) {
    return rgbToHex(parseHexColor(hex));
  }
  if (amount > 0) {
    return mixHex(hex, '#FFFDF7', Math.min(1, amount));
  }
  return mixHex(hex, '#2A2233', Math.min(1, -amount));
}

// ---------------------------------------------------------------------------
// Cached Cel-Shading Gradient Maps
// ---------------------------------------------------------------------------

const gradientMapCache = new Map<3 | 4, THREE.DataTexture>();

export function getToonGradientMap(steps: 3 | 4 = 3): THREE.DataTexture {
  const cached = gradientMapCache.get(steps);
  if (cached) return cached;

  // Warm sunlit anime tone ramps (avoid harsh pitch-black shadow band)
  const bands = steps === 4 ? [96, 154, 212, 255] : [112, 190, 255];
  const data = new Uint8Array(bands.length * 4);

  bands.forEach((value, idx) => {
    const offset = idx * 4;
    data[offset] = value;
    data[offset + 1] = value;
    data[offset + 2] = value;
    data[offset + 3] = 255;
  });

  const texture = new THREE.DataTexture(data, bands.length, 1, THREE.RGBAFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  gradientMapCache.set(steps, texture);
  return texture;
}

// ---------------------------------------------------------------------------
// Procedural Hand-Painted Anime Textures (Floor, Wall, Rugs, Crate Label)
// ---------------------------------------------------------------------------

function createCanvas(width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  wrap = true
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (wrap) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
  }
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createSsrFallbackTexture(hex: string): THREE.CanvasTexture {
  const fallback = new THREE.CanvasTexture(
    // Guarded fallback when evaluated outside a browser DOM
    undefined as unknown as HTMLCanvasElement
  );
  fallback.name = `ssr-fallback-${hex}`;
  return fallback;
}

/** Simple deterministic pseudo-random generator for stable hand-painted grain. */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawWoodPlanks(
  ctx: CanvasRenderingContext2D,
  size: number,
  palette: readonly string[],
  seamColor: string,
  grainColor: string,
  highlightColor: string,
  seed: number
): void {
  const rng = makeRng(seed);
  const rows = 8;
  const rowH = size / rows;

  for (let row = 0; row < rows; row++) {
    const y = row * rowH;
    const joints = row % 2 === 0 ? [0, size * 0.45, size] : [0, size * 0.22, size * 0.72, size];

    for (let j = 0; j < joints.length - 1; j++) {
      const x0 = joints[j] ?? 0;
      const x1 = joints[j + 1] ?? size;
      const plankColor = palette[Math.floor(rng() * palette.length)] ?? palette[0] ?? '#D8B184';

      ctx.fillStyle = plankColor;
      ctx.fillRect(x0, y, x1 - x0, rowH);

      // Gentle painted woodgrain bands
      ctx.strokeStyle = grainColor;
      ctx.lineWidth = 1.3;
      for (let g = 0; g < 5; g++) {
        const gy = y + ((g + 0.5) / 5) * rowH + (rng() - 0.5) * 4;
        ctx.beginPath();
        ctx.moveTo(x0, gy);
        const midX = (x0 + x1) * 0.5;
        const wave = (rng() - 0.5) * 6;
        ctx.quadraticCurveTo(midX, gy + wave, x1, gy + (rng() - 0.5) * 3);
        ctx.stroke();
      }

      // Soft sunlit brush highlight along upper edge of plank
      ctx.fillStyle = highlightColor;
      ctx.fillRect(x0, y + 2, x1 - x0, 3);

      // Vertical plank end seam
      if (x0 > 0) {
        ctx.strokeStyle = seamColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x0, y);
        ctx.lineTo(x0, y + rowH);
        ctx.stroke();
      }
    }

    // Horizontal anime ink plank seam
    ctx.strokeStyle = seamColor;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }
}

function drawHerringboneBirch(ctx: CanvasRenderingContext2D, size: number): void {
  const rng = makeRng(4201);
  const tones = ['#E2CBA9', '#D6BC96', '#EAD7BA', '#CCB088'];
  ctx.fillStyle = '#DCC4A0';
  ctx.fillRect(0, 0, size, size);

  const step = 64;
  ctx.save();
  for (let row = -2; row < size / step + 3; row++) {
    for (let col = -2; col < size / step + 3; col++) {
      const x = col * step;
      const y = row * step;
      const isRight = (row + col) % 2 === 0;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(isRight ? Math.PI / 4 : -Math.PI / 4);

      const plankW = step * 1.42;
      const plankH = step * 0.48;

      for (let sub = 0; sub < 2; sub++) {
        const sy = sub * plankH - plankH * 0.5;
        ctx.fillStyle = tones[Math.floor(rng() * tones.length)] ?? '#DCC4A0';
        ctx.fillRect(-plankW * 0.5, sy, plankW, plankH);

        // Subtle grain stroke
        ctx.strokeStyle = 'rgba(110, 84, 58, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-plankW * 0.45, sy + plankH * 0.45);
        ctx.lineTo(plankW * 0.45, sy + plankH * 0.55);
        ctx.stroke();

        // Crisp ink parquet seam
        ctx.strokeStyle = 'rgba(44, 38, 56, 0.36)';
        ctx.lineWidth = 2;
        ctx.strokeRect(-plankW * 0.5, sy, plankW, plankH);
      }

      ctx.restore();
    }
  }
  ctx.restore();
}

function drawTatamiMat(ctx: CanvasRenderingContext2D, size: number): void {
  const rng = makeRng(7711);
  const half = size / 2;
  const border = 20;

  // Interlocking authentic Japanese tatami panels with woven rush (igusa)
  const panels = [
    { x: 0, y: 0, w: size, h: half, horizontalWeave: true, base: '#B2BE6E' },
    { x: 0, y: half, w: half, h: half, horizontalWeave: false, base: '#A6B362' },
    { x: half, y: half, w: half, h: half, horizontalWeave: false, base: '#BCC67A' },
  ];

  for (const p of panels) {
    ctx.fillStyle = p.base;
    ctx.fillRect(p.x, p.y, p.w, p.h);

    // Woven rush (igusa) micro-lines
    const step = 4;
    if (p.horizontalWeave) {
      for (let ly = p.y; ly < p.y + p.h; ly += step) {
        ctx.fillStyle =
          rng() > 0.5 ? 'rgba(64, 78, 34, 0.18)' : 'rgba(255, 252, 214, 0.16)';
        ctx.fillRect(p.x, ly, p.w, 1.6);
      }
    } else {
      for (let lx = p.x; lx < p.x + p.w; lx += step) {
        ctx.fillStyle =
          rng() > 0.5 ? 'rgba(64, 78, 34, 0.18)' : 'rgba(255, 252, 214, 0.16)';
        ctx.fillRect(lx, p.y, 1.6, p.h);
      }
    }

    // Authentic dark indigo-navy fabric heri borders along long edges
    ctx.fillStyle = '#22314A';
    if (p.horizontalWeave) {
      ctx.fillRect(p.x, p.y, p.w, border);
      ctx.fillRect(p.x, p.y + p.h - border, p.w, border);
      // Gold-cream diamond stitch detail
      ctx.fillStyle = 'rgba(228, 212, 166, 0.52)';
      for (let dx = p.x + 8; dx < p.x + p.w; dx += 18) {
        ctx.fillRect(dx, p.y + border * 0.42, 5, 3);
        ctx.fillRect(dx, p.y + p.h - border * 0.58, 5, 3);
      }
    } else {
      ctx.fillRect(p.x, p.y, border, p.h);
      ctx.fillRect(p.x + p.w - border, p.y, border, p.h);
      ctx.fillStyle = 'rgba(228, 212, 166, 0.52)';
      for (let dy = p.y + 8; dy < p.y + p.h; dy += 18) {
        ctx.fillRect(p.x + border * 0.42, dy, 3, 5);
        ctx.fillRect(p.x + p.w - border * 0.58, dy, 3, 5);
      }
    }

    // Crisp outer ink mat outline
    ctx.strokeStyle = 'rgba(26, 24, 38, 0.52)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(p.x + 1, p.y + 1, p.w - 2, p.h - 2);
  }
}

function drawCreamTile(ctx: CanvasRenderingContext2D, size: number): void {
  const rng = makeRng(3312);
  const cells = 4;
  const cell = size / cells;
  const tones = ['#ECE4D6', '#E4DAC8', '#F2EBE0', '#DFD4C0'];

  ctx.fillStyle = '#B8AA96';
  ctx.fillRect(0, 0, size, size);

  const grout = 6;
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const x = c * cell + grout * 0.5;
      const y = r * cell + grout * 0.5;
      const w = cell - grout;
      const h = cell - grout;

      ctx.fillStyle = tones[Math.floor(rng() * tones.length)] ?? '#ECE4D6';
      ctx.fillRect(x, y, w, h);

      // Soft ceramic highlight glaze corner
      ctx.fillStyle = 'rgba(255, 255, 250, 0.4)';
      ctx.fillRect(x + 3, y + 3, w - 6, 6);

      // Subtle warm stoneware speckles
      ctx.fillStyle = 'rgba(116, 100, 82, 0.12)';
      for (let s = 0; s < 16; s++) {
        ctx.fillRect(x + rng() * w, y + rng() * h, 2, 2);
      }

      ctx.strokeStyle = 'rgba(44, 38, 56, 0.24)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x, y, w, h);
    }
  }
}

const floorTextureCache = new Map<FloorFinishId, THREE.CanvasTexture>();

export function getFloorTexture(finish: FloorFinishId): THREE.CanvasTexture {
  const cached = floorTextureCache.get(finish);
  if (cached) return cached;

  const size = 512;
  const canvas = createCanvas(size, size);
  if (!canvas) {
    return createSsrFallbackTexture(finish);
  }

  const ctx = canvas.getContext('2d');
  if (ctx) {
    switch (finish) {
      case 'warm-oak':
        drawWoodPlanks(
          ctx,
          size,
          ['#CC9B68', '#BF8C58', '#D6A876', '#B3804D'],
          'rgba(44, 34, 48, 0.42)',
          'rgba(108, 68, 34, 0.24)',
          'rgba(255, 245, 224, 0.2)',
          101
        );
        break;
      case 'herringbone-birch':
        drawHerringboneBirch(ctx, size);
        break;
      case 'tatami-mat':
        drawTatamiMat(ctx, size);
        break;
      case 'cream-tile':
        drawCreamTile(ctx, size);
        break;
      case 'walnut-plank':
        drawWoodPlanks(
          ctx,
          size,
          ['#66432E', '#583825', '#734E36', '#4E3120'],
          'rgba(22, 16, 26, 0.56)',
          'rgba(34, 18, 10, 0.3)',
          'rgba(224, 182, 146, 0.14)',
          505
        );
        break;
    }
  }

  const texture = finalizeTexture(canvas, 1, 1, true);
  floorTextureCache.set(finish, texture);
  return texture;
}

const WALL_PALETTES: Record<WallFinishId, { base: string; warm: string; cool: string; fiber: string }> = {
  'washi-cream': {
    base: '#F7F1E4',
    warm: 'rgba(242, 224, 196, 0.22)',
    cool: 'rgba(218, 208, 196, 0.16)',
    fiber: 'rgba(182, 164, 140, 0.15)',
  },
  'sunlit-peach': {
    base: '#F5DFCB',
    warm: 'rgba(248, 198, 162, 0.24)',
    cool: 'rgba(222, 186, 168, 0.16)',
    fiber: 'rgba(186, 138, 114, 0.14)',
  },
  'sage-mist': {
    base: '#DCE5D7',
    warm: 'rgba(238, 242, 224, 0.22)',
    cool: 'rgba(176, 196, 174, 0.2)',
    fiber: 'rgba(116, 140, 118, 0.14)',
  },
  'sky-plaster': {
    base: '#D9E7F2',
    warm: 'rgba(244, 248, 252, 0.24)',
    cool: 'rgba(174, 200, 224, 0.2)',
    fiber: 'rgba(116, 144, 174, 0.14)',
  },
  'soft-slate': {
    base: '#D5D8E3',
    warm: 'rgba(234, 232, 242, 0.2)',
    cool: 'rgba(168, 172, 196, 0.22)',
    fiber: 'rgba(102, 108, 134, 0.15)',
  },
};

const wallTextureCache = new Map<WallFinishId, THREE.CanvasTexture>();

export function getWallTexture(finish: WallFinishId): THREE.CanvasTexture {
  const cached = wallTextureCache.get(finish);
  if (cached) return cached;

  const size = 256;
  const canvas = createCanvas(size, size);
  if (!canvas) {
    return createSsrFallbackTexture(finish);
  }

  const ctx = canvas.getContext('2d');
  const palette = WALL_PALETTES[finish];
  if (ctx) {
    const rng = makeRng(finish.length * 997 + finish.charCodeAt(0) * 31);
    ctx.fillStyle = palette.base;
    ctx.fillRect(0, 0, size, size);

    // Subtle hand-painted plaster watercolor washes
    for (let i = 0; i < 36; i++) {
      const cx = rng() * size;
      const cy = rng() * size;
      const r = 18 + rng() * 44;
      ctx.fillStyle = i % 2 === 0 ? palette.warm : palette.cool;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Delicate washi paper / mineral plaster wisps
    ctx.strokeStyle = palette.fiber;
    ctx.lineWidth = 1;
    for (let i = 0; i < 65; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const len = 6 + rng() * 16;
      const angle = rng() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
      ctx.stroke();
    }
  }

  const texture = finalizeTexture(canvas, 1, 1, true);
  wallTextureCache.set(finish, texture);
  return texture;
}

// ---------------------------------------------------------------------------
// Cached Rug & Crate Detail Textures
// ---------------------------------------------------------------------------

const detailTextureCache = new Map<string, THREE.CanvasTexture>();
const MAX_DETAIL_CACHE_SIZE = 48;

function putDetailCache(key: string, texture: THREE.CanvasTexture): void {
  if (detailTextureCache.size >= MAX_DETAIL_CACHE_SIZE) {
    const firstKey = detailTextureCache.keys().next().value;
    if (firstKey) {
      detailTextureCache.get(firstKey)?.dispose();
      detailTextureCache.delete(firstKey);
    }
  }
  detailTextureCache.set(key, texture);
}

export function getCheckeredRugTexture(
  primaryHex: string,
  secondaryHex: string
): THREE.CanvasTexture {
  const key = `checkered:${primaryHex}:${secondaryHex}`;
  const cached = detailTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = createCanvas(size, size);
  if (!canvas) return createSsrFallbackTexture(primaryHex);

  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cells = 6;
    const step = size / cells;
    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? primaryHex : secondaryHex;
        ctx.fillRect(c * step, r * step, step, step);
      }
    }
    // Soft woven textile grain
    ctx.strokeStyle = 'rgba(44, 38, 56, 0.08)';
    ctx.lineWidth = 1;
    for (let y = 0; y < size; y += 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  }

  const tex = finalizeTexture(canvas, 1, 1, false);
  putDetailCache(key, tex);
  return tex;
}

export function getWovenRugTexture(primaryHex: string): THREE.CanvasTexture {
  const key = `woven:${primaryHex}`;
  const cached = detailTextureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = createCanvas(size, size);
  if (!canvas) return createSsrFallbackTexture(primaryHex);

  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = primaryHex;
    ctx.fillRect(0, 0, size, size);

    // Subtle woven weft stripes
    const stripeLight = tintHex(primaryHex, 0.16);
    const stripeDark = tintHex(primaryHex, -0.1);
    for (let y = 0; y < size; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? stripeLight : stripeDark;
      ctx.globalAlpha = 0.25;
      ctx.fillRect(0, y, size, 3);
    }
    ctx.globalAlpha = 1;

    // Inset woven border frame
    ctx.strokeStyle = tintHex(primaryHex, -0.24);
    ctx.lineWidth = 8;
    ctx.strokeRect(18, 18, size - 36, size - 36);

    ctx.strokeStyle = tintHex(primaryHex, 0.35);
    ctx.lineWidth = 2.5;
    ctx.strokeRect(27, 27, size - 54, size - 54);
  }

  const tex = finalizeTexture(canvas, 1, 1, false);
  putDetailCache(key, tex);
  return tex;
}

export function getCrateLabelTexture(label: string): THREE.CanvasTexture {
  const trimmed = (label || '3D Model').slice(0, 26);
  const key = `crate:${trimmed}`;
  const cached = detailTextureCache.get(key);
  if (cached) return cached;

  const width = 256;
  const height = 160;
  const canvas = createCanvas(width, height);
  if (!canvas) return createSsrFallbackTexture('#D7B58C');

  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Warm shipping sticker on timber crate
    ctx.fillStyle = '#F7EFE0';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#2C2638';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, width - 16, height - 16);

    // .GLB tag banner
    ctx.fillStyle = '#C2411D';
    ctx.fillRect(22, 22, 74, 30);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('.GLB', 59, 38);

    // Subtitle
    ctx.fillStyle = '#524E66';
    ctx.font = '600 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('LOCAL 3D ASSET', 108, 38);

    // Model name
    ctx.fillStyle = '#1E1B2E';
    ctx.font = '700 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(trimmed, width / 2, 102, width - 44);
  }

  const tex = finalizeTexture(canvas, 1, 1, false);
  putDetailCache(key, tex);
  return tex;
}

export function getErgoMeshTexture(primaryHex: string): THREE.CanvasTexture {
  const key = `ergo-mesh:${primaryHex}`;
  const cached = detailTextureCache.get(key);
  if (cached) return cached;

  const size = 128;
  const canvas = createCanvas(size, size);
  if (!canvas) return createSsrFallbackTexture(primaryHex);

  const ctx = canvas.getContext('2d');
  if (ctx) {
    const poreDark = tintHex(primaryHex, -0.34);
    const ribDark = tintHex(primaryHex, -0.14);
    const glintLight = tintHex(primaryHex, 0.18);

    ctx.fillStyle = primaryHex;
    ctx.fillRect(0, 0, size, size);

    // Subtle horizontal tension weave ribs
    for (let y = 0; y < size; y += 8) {
      ctx.fillStyle = ribDark;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(0, y, size, 2);
      ctx.fillStyle = glintLight;
      ctx.globalAlpha = 0.2;
      ctx.fillRect(0, y + 3, size, 1.5);
    }

    // Staggered breathable ergonomic mesh perforations
    ctx.globalAlpha = 0.52;
    const stepX = 8;
    const stepY = 8;
    for (let row = 0; row < size / stepY; row++) {
      const offsetX = row % 2 === 0 ? 0 : stepX * 0.5;
      for (let col = 0; col <= size / stepX; col++) {
        const cx = col * stepX + offsetX;
        const cy = row * stepY + 4;
        ctx.fillStyle = poreDark;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 2.2, 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  const tex = finalizeTexture(canvas, 2, 2, true);
  putDetailCache(key, tex);
  return tex;
}

