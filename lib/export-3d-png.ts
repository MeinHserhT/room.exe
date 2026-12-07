import { getBoundaryAreaCm2 } from './geometry';
import type {
  LayoutProject,
  LayoutVariant,
  LightingMood,
  Locale,
} from './geometry/types';
import { getTranslations } from './i18n';
import { formatArea, formatDimensions } from './units';

export interface Export3DOptions {
  showFrame: boolean;
  showRoomInfo: boolean;
  scale: 1 | 2;
}

export interface Export3DResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

export interface Compose3DSnapshotInput {
  rawCanvasDataUrl: string;
  project: LayoutProject;
  variant: LayoutVariant;
  locale: Locale;
  options: Export3DOptions;
}

interface PostcardPalette {
  cardBg: string;
  surfaceBg: string;
  overlayBg: string;
  borderSubtle: string;
  borderStrong: string;
  inkPrimary: string;
  inkMuted: string;
  accent: string;
}

const DAYLIGHT_POSTCARD: PostcardPalette = {
  cardBg: '#FCFBF8',
  surfaceBg: '#F4EFE6',
  overlayBg: 'rgba(252, 251, 248, 0.9)',
  borderSubtle: '#DFD9CE',
  borderStrong: '#C8BEB0',
  inkPrimary: '#1E1B2E',
  inkMuted: '#524E66',
  accent: '#C2411D',
};

const NIGHT_POSTCARD: PostcardPalette = {
  cardBg: '#1A2033',
  surfaceBg: '#232B42',
  overlayBg: 'rgba(26, 32, 51, 0.9)',
  borderSubtle: '#323D5C',
  borderStrong: '#45537A',
  inkPrimary: '#F4F1EA',
  inkMuted: '#B4BCD4',
  accent: '#FF8E63',
};

const FONT_SANS =
  "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const FONT_MONO =
  "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        reject(new Error('Decoded 3D canvas snapshot image has zero dimensions.'));
      }
    };
    img.onerror = () => reject(new Error('Failed to decode 3D canvas snapshot image.'));
    img.src = dataUrl;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let end = text.length;
  while (end > 1 && ctx.measureText(`${text.slice(0, end)}…`).width > maxWidth) {
    end -= 1;
  }
  return `${text.slice(0, Math.max(1, end)).trimEnd()}…`;
}

function drawBrandMark(
  ctx: CanvasRenderingContext2D,
  rightX: number,
  centerY: number,
  palette: PostcardPalette
): void {
  ctx.save();
  ctx.font = `600 15px ${FONT_MONO}`;
  const brandText = 'room.exe';
  const textWidth = ctx.measureText(brandText).width;
  const dotRadius = 4.5;
  const dotX = rightX - textWidth - 11;

  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.arc(dotX, centerY, dotRadius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = palette.inkPrimary;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(brandText, rightX, centerY);
  ctx.restore();
}

export async function compose3DSnapshotPng({
  rawCanvasDataUrl,
  project,
  variant,
  locale,
  options,
}: Compose3DSnapshotInput): Promise<Export3DResult> {
  if (typeof document === 'undefined') {
    throw new Error('3D PNG snapshot export is only available in the browser.');
  }
  if (!rawCanvasDataUrl || !rawCanvasDataUrl.startsWith('data:image/')) {
    throw new Error('Missing or invalid raw 3D canvas data URL.');
  }

  const img = await loadImage(rawCanvasDataUrl);
  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);
  const aspect = srcH / srcW;

  // Normalize logical viewport width so 1x is crisp ~1280px and 2x is studio ~2560px
  const logicalImageW = Math.round(Math.min(1400, Math.max(960, srcW)));
  const logicalImageH = Math.round(logicalImageW * aspect);

  const mood: LightingMood = variant.roomStyle?.lightingMood ?? 'afternoon';
  const palette = mood === 'night' ? NIGHT_POSTCARD : DAYLIGHT_POSTCARD;
  const tr = getTranslations(locale);

  const pad = options.showFrame ? 36 : 0;
  const footerH = options.showFrame ? (options.showRoomInfo ? 88 : 36) : 0;
  const logicalW = logicalImageW + pad * 2;
  const logicalH = logicalImageH + pad + footerH;

  const outWidth = Math.round(logicalW * options.scale);
  const outHeight = Math.round(logicalH * options.scale);

  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas rendering context.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(options.scale, options.scale);

  const projectName = project.name.trim() || tr.app.brand;
  const variantLabel = variant.label.trim();
  const dimsText = formatDimensions(
    variant.boundary.width,
    variant.boundary.height,
    project.unit
  );
  const areaText = formatArea(getBoundaryAreaCm2(variant.boundary), project.unit);
  const moodLabel = tr.scene3d.lightingMoods[mood];
  const metaLine = `${dimsText} · ${areaText} · ${moodLabel}`;

  if (options.showFrame) {
    // Studio postcard Washi-Ivory / Twilight-Ink card backdrop
    ctx.fillStyle = palette.cardBg;
    ctx.fillRect(0, 0, logicalW, logicalH);

    // Subtle outer hairline frame
    ctx.strokeStyle = palette.borderSubtle;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(10, 10, logicalW - 20, logicalH - 20);

    // Rounded clipped 3D stage image window
    ctx.save();
    drawRoundedRectPath(ctx, pad, pad, logicalImageW, logicalImageH, 12);
    ctx.clip();
    ctx.drawImage(img, pad, pad, logicalImageW, logicalImageH);
    ctx.restore();

    // Crisp hairline border around stage window
    ctx.save();
    drawRoundedRectPath(ctx, pad, pad, logicalImageW, logicalImageH, 12);
    ctx.strokeStyle = palette.borderStrong;
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();

    if (options.showRoomInfo) {
      const footerTop = pad + logicalImageH;
      const titleY = footerTop + 31;
      const metaY = footerTop + 57;
      const maxTextW = logicalImageW - 150;

      // Project title + variant pill
      ctx.save();
      ctx.font = `700 20px ${FONT_SANS}`;
      ctx.fillStyle = palette.inkPrimary;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const titleText = truncateToWidth(ctx, projectName, maxTextW * 0.68);
      ctx.fillText(titleText, pad + 2, titleY);

      if (variantLabel) {
        const titleW = ctx.measureText(titleText).width;
        const pillX = pad + 2 + titleW + 12;
        ctx.font = `500 13px ${FONT_SANS}`;
        const pillText = truncateToWidth(ctx, variantLabel, Math.max(80, maxTextW - titleW - 36));
        const pillTextW = ctx.measureText(pillText).width;
        const pillW = pillTextW + 18;
        const pillH = 24;

        drawRoundedRectPath(ctx, pillX, titleY - pillH / 2, pillW, pillH, 6);
        ctx.fillStyle = palette.surfaceBg;
        ctx.fill();
        ctx.strokeStyle = palette.borderSubtle;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = palette.inkMuted;
        ctx.textAlign = 'center';
        ctx.fillText(pillText, pillX + pillW / 2, titleY + 0.5);
      }

      // Room dimensions, area, and lighting mood metadata
      ctx.font = `500 14px ${FONT_MONO}`;
      ctx.fillStyle = palette.inkMuted;
      ctx.textAlign = 'left';
      ctx.fillText(truncateToWidth(ctx, metaLine, maxTextW), pad + 2, metaY);
      ctx.restore();

      // Right-aligned room.exe mark
      drawBrandMark(ctx, pad + logicalImageW - 2, footerTop + footerH / 2, palette);
    }
  } else {
    // Full-bleed 3D render
    ctx.drawImage(img, 0, 0, logicalW, logicalH);

    if (options.showRoomInfo) {
      // Compact frosted studio overlay bar tucked at bottom edge
      const margin = 20;
      const barH = 62;
      const barW = logicalW - margin * 2;
      const barY = logicalH - margin - barH;

      ctx.save();
      drawRoundedRectPath(ctx, margin, barY, barW, barH, 12);
      ctx.fillStyle = palette.overlayBg;
      ctx.fill();
      ctx.strokeStyle = palette.borderSubtle;
      ctx.lineWidth = 1;
      ctx.stroke();

      const innerLeft = margin + 18;
      const maxTextW = barW - 165;

      ctx.font = `700 17px ${FONT_SANS}`;
      ctx.fillStyle = palette.inkPrimary;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const titleCombo = variantLabel ? `${projectName} · ${variantLabel}` : projectName;
      ctx.fillText(truncateToWidth(ctx, titleCombo, maxTextW), innerLeft, barY + 22);

      ctx.font = `500 13px ${FONT_MONO}`;
      ctx.fillStyle = palette.inkMuted;
      ctx.fillText(truncateToWidth(ctx, metaLine, maxTextW), innerLeft, barY + 43);
      ctx.restore();

      drawBrandMark(ctx, margin + barW - 18, barY + barH / 2, palette);
    }
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) {
        resolve(result);
      } else {
        reject(new Error('Canvas failed to produce 3D PNG blob.'));
      }
    }, 'image/png');
  });

  const dataUrl = canvas.toDataURL('image/png');

  return {
    blob,
    dataUrl,
    width: outWidth,
    height: outHeight,
  };
}

export function buildExportFilename(
  projectName: string,
  variantLabel: string
): string {
  const slugify = (text: string) =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

  const projSlug = slugify(projectName) || 'room-3d';
  const varSlug = slugify(variantLabel) || 'layout';
  return `${projSlug}-${varSlug}-3d.png`;
}

export function downloadPngBlob(blob: Blob, filename: string): void {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);
}

export async function copyPngBlobToClipboard(
  blob: Blob
): Promise<'copied' | 'unsupported'> {
  if (
    typeof navigator === 'undefined' ||
    typeof ClipboardItem === 'undefined' ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== 'function'
  ) {
    return 'unsupported';
  }

  try {
    const item = new ClipboardItem({ 'image/png': blob });
    await navigator.clipboard.write([item]);
    return 'copied';
  } catch {
    return 'unsupported';
  }
}
