import { getPresetById } from './catalog';
import {
  getBoundaryAreaCm2,
  getBoundaryPolygon,
  getItemAabb,
  getItemClearancePolygons,
  getOpeningGeometry,
  getWallSegments,
  type OpeningGeometry,
  type PointCm,
  type WallSegment,
} from './geometry';
import type {
  DisplayUnit,
  IssueSeverity,
  LayoutProject,
  LayoutVariant,
  Locale,
  PlacedItem,
  SpatialIssue,
} from './geometry/types';
import { getTranslations } from './i18n';
import { formatArea, formatDimensions, formatLength, formatWallLength } from './units';
import type { ThemeMode } from '../store/useUiStore';

export type ExportScale = 2 | 3;

export interface ExportOptions {
  scale: ExportScale;
  theme: ThemeMode;
  includeGrid: boolean;
  includeClearance: boolean;
  /** Optional explicit override for door swing arcs; defaults to `includeClearance`. */
  includeDoorSwings?: boolean;
  includeDimensions: boolean;
  includeLegend: boolean;
}

export interface ExportSvgResult {
  svg: string;
  width: number;
  height: number;
}

export interface ExportPngResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

interface ExportPalette {
  bgCanvas: string;
  bgPanel: string;
  bgSurface: string;
  textPrimary: string;
  textMuted: string;
  borderSubtle: string;
  borderStrong: string;
  accent: string;
  accentSoft: string;
  canvasFloor: string;
  canvasWall: string;
  canvasGridMinor: string;
  canvasGridMajor: string;
  canvasDeskSurface: string;
  itemFillNeutral: string;
  itemStroke: string;
  clearanceFill: string;
  clearanceStroke: string;
  measureLine: string;
  statusError: string;
  statusErrorText: string;
  statusErrorSoft: string;
  statusWarning: string;
  statusWarningText: string;
  statusWarningSoft: string;
  statusSuccess: string;
}

/**
 * Resolved Architectural Blueprint tokens from DESIGN.md.
 * Zero CSS `var(--*)` references so standalone SVG renders cleanly into `<canvas>`.
 */
const EXPORT_PALETTES: Record<ThemeMode, ExportPalette> = {
  light: {
    bgCanvas: '#F7F8FA',
    bgPanel: '#FFFFFF',
    bgSurface: '#EFF2F6',
    textPrimary: '#0F172A',
    textMuted: '#475569',
    borderSubtle: '#E2E8F0',
    borderStrong: '#CBD5E1',
    accent: '#1D4ED8',
    accentSoft: 'rgba(29, 78, 216, 0.10)',
    canvasFloor: '#FFFFFF',
    canvasWall: '#1E293B',
    canvasGridMinor: '#E8EDF3',
    canvasGridMajor: '#CFD8E3',
    canvasDeskSurface: '#F4EFE6',
    itemFillNeutral: '#F8FAFC',
    itemStroke: '#334155',
    clearanceFill: 'rgba(29, 78, 216, 0.08)',
    clearanceStroke: 'rgba(29, 78, 216, 0.45)',
    measureLine: '#475569',
    statusError: '#DC2626',
    statusErrorText: '#B91C1C',
    statusErrorSoft: 'rgba(220, 38, 38, 0.12)',
    statusWarning: '#D97706',
    statusWarningText: '#92400E',
    statusWarningSoft: 'rgba(217, 119, 6, 0.14)',
    statusSuccess: '#166534',
  },
  dark: {
    bgCanvas: '#0F141B',
    bgPanel: '#161D27',
    bgSurface: '#1E2736',
    textPrimary: '#F1F5F9',
    textMuted: '#94A3B8',
    borderSubtle: '#253041',
    borderStrong: '#36455B',
    accent: '#60A5FA',
    accentSoft: 'rgba(96, 165, 250, 0.14)',
    canvasFloor: '#131A24',
    canvasWall: '#CBD5E1',
    canvasGridMinor: '#1A2330',
    canvasGridMajor: '#263347',
    canvasDeskSurface: '#1F2630',
    itemFillNeutral: '#1E2736',
    itemStroke: '#CBD5E1',
    clearanceFill: 'rgba(96, 165, 250, 0.12)',
    clearanceStroke: 'rgba(96, 165, 250, 0.55)',
    measureLine: '#94A3B8',
    statusError: '#F87171',
    statusErrorText: '#FCA5A5',
    statusErrorSoft: 'rgba(248, 113, 113, 0.16)',
    statusWarning: '#FBBF24',
    statusWarningText: '#FCD34D',
    statusWarningSoft: 'rgba(251, 191, 36, 0.16)',
    statusSuccess: '#4ADE80',
  },
};

const FONT_SANS =
  "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const FONT_MONO =
  "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

const WALL_THICKNESS_CM = 10;
const BASE_EXPORT_WIDTH = 960;
const OUTER_PAD = 24;
const HEADER_HEIGHT = 64;

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const rounded = Math.round(n * 100) / 100;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

function sanitizeHexColor(color: string, fallback: string): string {
  const trimmed = color.trim();
  if (/^#[0-9a-f]{3}$/i.test(trimmed) || /^#[0-9a-f]{6}$/i.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function isLightHexColor(color: string): boolean {
  const match = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!match || !match[1]) return true;
  const hex = match[1];
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.54;
}

function truncateText(text: string, maxChars: number): string {
  if (maxChars <= 2) return '';
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

function pointsToAttr(pts: PointCm[]): string {
  return pts.map((p) => `${fmt(p.x)},${fmt(p.y)}`).join(' ');
}

function buildWallMaskQuad(
  start: PointCm,
  end: PointCm,
  inwardNormal: PointCm,
  innerBleed: number,
  outerDepth: number,
): string {
  const ox = -inwardNormal.x;
  const oy = -inwardNormal.y;
  const p1: PointCm = { x: start.x - ox * innerBleed, y: start.y - oy * innerBleed };
  const p2: PointCm = { x: end.x - ox * innerBleed, y: end.y - oy * innerBleed };
  const p3: PointCm = { x: end.x + ox * outerDepth, y: end.y + oy * outerDepth };
  const p4: PointCm = { x: start.x + ox * outerDepth, y: start.y + oy * outerDepth };
  return pointsToAttr([p1, p2, p3, p4]);
}

function renderArchitecturalDetailsSvg(
  svgKind: string,
  w: number,
  d: number,
  detailStroke: string,
  thinStroke: number,
  floorColor: string,
): string {
  const strokeOpacity = 0.54;
  const subtleOpacity = 0.35;
  const sw = fmt(thinStroke);

  switch (svgKind) {
    case 'bed': {
      const headboardH = Math.min(14, d * 0.08);
      const pillowTop = headboardH + Math.min(8, d * 0.04);
      const pillowH = Math.min(34, d * 0.18);
      const pillowCount = w < 135 ? 1 : 2;
      const sidePad = Math.max(8, w * 0.07);
      const gap = pillowCount === 2 ? Math.max(8, w * 0.06) : 0;
      const pillowW = Math.max(8, (w - sidePad * 2 - gap) / pillowCount);
      const foldY = Math.min(d * 0.42, pillowTop + pillowH + Math.min(18, d * 0.09));
      const foldCorner = Math.min(26, w * 0.18, d - foldY);
      const pillows: string[] = [];
      for (let i = 0; i < pillowCount; i += 1) {
        const px = sidePad + i * (pillowW + gap);
        pillows.push(
          `<rect x="${fmt(px)}" y="${fmt(pillowTop)}" width="${fmt(pillowW)}" height="${fmt(Math.max(8, pillowH))}" rx="${fmt(Math.min(6, pillowH * 0.25))}" fill="${floorColor}" fill-opacity="0.38" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        );
      }
      return [
        `<rect x="0" y="0" width="${fmt(w)}" height="${fmt(headboardH)}" fill="${detailStroke}" fill-opacity="0.18" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        ...pillows,
        `<line x1="0" y1="${fmt(foldY)}" x2="${fmt(w)}" y2="${fmt(foldY)}" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        `<path d="M ${fmt(w - foldCorner)} ${fmt(foldY)} L ${fmt(w)} ${fmt(foldY + foldCorner * 0.65)}" fill="none" stroke="${detailStroke}" stroke-opacity="${subtleOpacity}" stroke-width="${sw}" />`,
      ].join('');
    }

    case 'nightstand': {
      const inset = Math.min(4, w * 0.1, d * 0.1);
      const handleW = Math.min(16, w * 0.36);
      const hy = d - Math.max(2.5, d * 0.08);
      return [
        `<rect x="${fmt(inset)}" y="${fmt(inset)}" width="${fmt(Math.max(2, w - inset * 2))}" height="${fmt(Math.max(2, d - inset * 2))}" fill="none" stroke="${detailStroke}" stroke-opacity="${subtleOpacity}" stroke-width="${sw}" />`,
        `<line x1="${fmt((w - handleW) / 2)}" y1="${fmt(hy)}" x2="${fmt((w + handleW) / 2)}" y2="${fmt(hy)}" stroke="${detailStroke}" stroke-opacity="0.75" stroke-width="${fmt(thinStroke * 1.4)}" stroke-linecap="round" />`,
      ].join('');
    }

    case 'vanity': {
      const mirrorH = Math.min(5, d * 0.12);
      const mirrorW = w * 0.62;
      const drawerY = d - Math.max(5, d * 0.14);
      return [
        `<rect x="${fmt((w - mirrorW) / 2)}" y="2" width="${fmt(mirrorW)}" height="${fmt(mirrorH)}" rx="1.5" fill="${detailStroke}" fill-opacity="0.22" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        `<line x1="${fmt(w * 0.08)}" y1="${fmt(drawerY)}" x2="${fmt(w * 0.92)}" y2="${fmt(drawerY)}" stroke="${detailStroke}" stroke-opacity="${subtleOpacity}" stroke-width="${sw}" />`,
        `<path d="M ${fmt(w * 0.38)} ${fmt(d)} Q ${fmt(w * 0.5)} ${fmt(d - Math.min(9, d * 0.2))} ${fmt(w * 0.62)} ${fmt(d)}" fill="none" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
      ].join('');
    }

    case 'wardrobe-hinged': {
      const doors = w >= 145 ? 3 : 2;
      const railY = d * 0.48;
      const doorLineY = d - Math.max(4, d * 0.09);
      const parts: string[] = [
        `<line x1="${fmt(Math.min(8, w * 0.06))}" y1="${fmt(railY)}" x2="${fmt(w - Math.min(8, w * 0.06))}" y2="${fmt(railY)}" stroke="${detailStroke}" stroke-opacity="${subtleOpacity}" stroke-width="${sw}" stroke-dasharray="${fmt(thinStroke * 4)} ${fmt(thinStroke * 3)}" />`,
        `<line x1="0" y1="${fmt(doorLineY)}" x2="${fmt(w)}" y2="${fmt(doorLineY)}" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
      ];
      for (let i = 0; i < doors - 1; i += 1) {
        const xDiv = ((i + 1) * w) / doors;
        parts.push(
          `<line x1="${fmt(xDiv)}" y1="${fmt(doorLineY)}" x2="${fmt(xDiv)}" y2="${fmt(d)}" stroke="${detailStroke}" stroke-opacity="0.7" stroke-width="${sw}" />`,
          `<line x1="${fmt(xDiv - Math.min(5, w * 0.04))}" y1="${fmt(d + thinStroke * 1.4)}" x2="${fmt(xDiv - Math.min(2, w * 0.015))}" y2="${fmt(d + thinStroke * 1.4)}" stroke="${detailStroke}" stroke-opacity="0.7" stroke-width="${fmt(thinStroke * 1.3)}" stroke-linecap="round" />`,
          `<line x1="${fmt(xDiv + Math.min(2, w * 0.015))}" y1="${fmt(d + thinStroke * 1.4)}" x2="${fmt(xDiv + Math.min(5, w * 0.04))}" y2="${fmt(d + thinStroke * 1.4)}" stroke="${detailStroke}" stroke-opacity="0.7" stroke-width="${fmt(thinStroke * 1.3)}" stroke-linecap="round" />`,
        );
      }
      parts.push(
        `<path d="M ${fmt(w * 0.5 - 5)} ${fmt(d - 1)} L ${fmt(w * 0.5)} ${fmt(d + 4)} L ${fmt(w * 0.5 + 5)} ${fmt(d - 1)}" fill="none" stroke="${detailStroke}" stroke-opacity="0.65" stroke-width="${sw}" />`,
      );
      return parts.join('');
    }

    case 'wardrobe-sliding': {
      const trackOuter = d - Math.max(3, d * 0.06);
      const trackInner = d - Math.max(7, d * 0.14);
      const midX = w * 0.5;
      const overlap = Math.min(10, w * 0.06);
      return [
        `<line x1="${fmt(Math.min(8, w * 0.06))}" y1="${fmt(d * 0.45)}" x2="${fmt(w - Math.min(8, w * 0.06))}" y2="${fmt(d * 0.45)}" stroke="${detailStroke}" stroke-opacity="${subtleOpacity}" stroke-width="${sw}" stroke-dasharray="${fmt(thinStroke * 4)} ${fmt(thinStroke * 3)}" />`,
        `<line x1="3" y1="${fmt(trackInner)}" x2="${fmt(midX + overlap)}" y2="${fmt(trackInner)}" stroke="${detailStroke}" stroke-opacity="0.75" stroke-width="${fmt(thinStroke * 1.5)}" />`,
        `<line x1="${fmt(midX - overlap)}" y1="${fmt(trackOuter)}" x2="${fmt(w - 3)}" y2="${fmt(trackOuter)}" stroke="${detailStroke}" stroke-opacity="0.75" stroke-width="${fmt(thinStroke * 1.5)}" />`,
      ].join('');
    }

    case 'bookshelf': {
      const partitions = Math.max(3, Math.round(w / 18));
      const step = w / partitions;
      const backY = Math.max(3, d * 0.14);
      const parts: string[] = [
        `<line x1="0" y1="${fmt(backY)}" x2="${fmt(w)}" y2="${fmt(backY)}" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
      ];
      for (let i = 1; i < partitions; i += 1) {
        const xPos = step * i;
        parts.push(
          `<line x1="${fmt(xPos)}" y1="${fmt(backY)}" x2="${fmt(xPos)}" y2="${fmt(d - Math.max(2, d * 0.12))}" stroke="${detailStroke}" stroke-opacity="${subtleOpacity}" stroke-width="${sw}" />`,
        );
      }
      return parts.join('');
    }

    case 'shoe-cabinet': {
      const parts: string[] = [];
      for (let i = 1; i <= 3; i += 1) {
        const yPos = (i * d) / 4;
        parts.push(
          `<line x1="${fmt(Math.min(6, w * 0.08))}" y1="${fmt(yPos)}" x2="${fmt(w - Math.min(6, w * 0.08))}" y2="${fmt(yPos)}" stroke="${detailStroke}" stroke-opacity="${subtleOpacity}" stroke-width="${sw}" />`,
        );
      }
      parts.push(
        `<line x1="${fmt(w * 0.35)}" y1="${fmt(d - 2)}" x2="${fmt(w * 0.65)}" y2="${fmt(d - 2)}" stroke="${detailStroke}" stroke-opacity="0.72" stroke-width="${fmt(thinStroke * 1.4)}" stroke-linecap="round" />`,
      );
      return parts.join('');
    }

    case 'desk': {
      const cableW = Math.min(18, w * 0.16);
      const sitW = Math.min(44, w * 0.36);
      const sitDepth = Math.min(10, d * 0.18);
      return [
        `<rect x="${fmt((w - cableW) / 2)}" y="${fmt(Math.min(5, d * 0.09))}" width="${fmt(cableW)}" height="${fmt(Math.min(4, d * 0.07))}" rx="1.5" fill="${detailStroke}" fill-opacity="0.22" />`,
        `<rect x="${fmt(w * 0.18)}" y="${fmt(d * 0.32)}" width="${fmt(w * 0.64)}" height="${fmt(d * 0.46)}" rx="2" fill="none" stroke="${detailStroke}" stroke-opacity="0.24" stroke-width="${sw}" />`,
        `<path d="M ${fmt((w - sitW) / 2)} ${fmt(d)} Q ${fmt(w / 2)} ${fmt(d - sitDepth)} ${fmt((w + sitW) / 2)} ${fmt(d)}" fill="none" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
      ].join('');
    }

    case 'chair': {
      const armW = Math.max(5, w * 0.12);
      const backH = Math.max(7, d * 0.16);
      const pad = Math.max(3, w * 0.06);
      return [
        `<path d="M ${fmt(pad)} ${fmt(backH + 4)} Q ${fmt(w / 2)} ${fmt(pad * 0.5)} ${fmt(w - pad)} ${fmt(backH + 4)} L ${fmt(w - pad)} ${fmt(backH + 10)} Q ${fmt(w / 2)} ${fmt(backH * 0.8)} ${fmt(pad)} ${fmt(backH + 10)} Z" fill="${detailStroke}" fill-opacity="0.2" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        `<rect x="${fmt(pad)}" y="${fmt(d * 0.28)}" width="${fmt(armW)}" height="${fmt(d * 0.48)}" rx="${fmt(armW * 0.4)}" fill="${detailStroke}" fill-opacity="0.14" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        `<rect x="${fmt(w - pad - armW)}" y="${fmt(d * 0.28)}" width="${fmt(armW)}" height="${fmt(d * 0.48)}" rx="${fmt(armW * 0.4)}" fill="${detailStroke}" fill-opacity="0.14" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        `<rect x="${fmt(pad + armW + 2)}" y="${fmt(backH + 8)}" width="${fmt(Math.max(8, w - (pad + armW + 2) * 2))}" height="${fmt(Math.max(8, d - backH - 14))}" rx="${fmt(Math.min(8, w * 0.14))}" fill="none" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
      ].join('');
    }

    case 'sofa': {
      const backH = Math.min(20, d * 0.24);
      const armW = Math.min(18, w * 0.11);
      const cushions = w >= 155 ? 3 : 2;
      const innerW = Math.max(10, w - armW * 2);
      const parts: string[] = [
        `<rect x="${fmt(armW)}" y="0" width="${fmt(innerW)}" height="${fmt(backH)}" fill="${detailStroke}" fill-opacity="0.16" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        `<rect x="0" y="0" width="${fmt(armW)}" height="${fmt(d)}" rx="2" fill="${detailStroke}" fill-opacity="0.14" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        `<rect x="${fmt(w - armW)}" y="0" width="${fmt(armW)}" height="${fmt(d)}" rx="2" fill="${detailStroke}" fill-opacity="0.14" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
      ];
      for (let i = 1; i < cushions; i += 1) {
        const xDiv = armW + (i * innerW) / cushions;
        parts.push(
          `<line x1="${fmt(xDiv)}" y1="${fmt(backH)}" x2="${fmt(xDiv)}" y2="${fmt(d)}" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        );
      }
      parts.push(
        `<line x1="${fmt(armW)}" y1="${fmt(d - Math.min(6, d * 0.08))}" x2="${fmt(w - armW)}" y2="${fmt(d - Math.min(6, d * 0.08))}" stroke="${detailStroke}" stroke-opacity="${subtleOpacity}" stroke-width="${sw}" />`,
      );
      return parts.join('');
    }

    case 'armchair': {
      const backH = Math.min(18, d * 0.24);
      const armW = Math.min(14, w * 0.18);
      return [
        `<rect x="${fmt(armW)}" y="0" width="${fmt(Math.max(8, w - armW * 2))}" height="${fmt(backH)}" fill="${detailStroke}" fill-opacity="0.18" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        `<rect x="0" y="0" width="${fmt(armW)}" height="${fmt(d)}" rx="2" fill="${detailStroke}" fill-opacity="0.14" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        `<rect x="${fmt(w - armW)}" y="0" width="${fmt(armW)}" height="${fmt(d)}" rx="2" fill="${detailStroke}" fill-opacity="0.14" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        `<line x1="${fmt(armW)}" y1="${fmt(d - Math.min(7, d * 0.1))}" x2="${fmt(w - armW)}" y2="${fmt(d - Math.min(7, d * 0.1))}" stroke="${detailStroke}" stroke-opacity="${subtleOpacity}" stroke-width="${sw}" />`,
      ].join('');
    }

    case 'coffee-table': {
      const inset = Math.min(6, w * 0.08, d * 0.1);
      return `<rect x="${fmt(inset)}" y="${fmt(inset)}" width="${fmt(Math.max(4, w - inset * 2))}" height="${fmt(Math.max(4, d - inset * 2))}" rx="${fmt(Math.min(5, inset))}" fill="none" stroke="${detailStroke}" stroke-opacity="${subtleOpacity}" stroke-width="${sw}" />`;
    }

    case 'tv-stand': {
      const tvW = w * 0.68;
      const tvH = Math.min(5, d * 0.14);
      const standW = w * 0.22;
      const tvY = Math.min(6, d * 0.16);
      const seamY = d - Math.min(6, d * 0.16);
      return [
        `<rect x="${fmt((w - tvW) / 2)}" y="${fmt(tvY)}" width="${fmt(tvW)}" height="${fmt(tvH)}" rx="1.5" fill="${detailStroke}" fill-opacity="0.45" />`,
        `<rect x="${fmt((w - standW) / 2)}" y="${fmt(tvY + tvH)}" width="${fmt(standW)}" height="${fmt(Math.min(5, d * 0.12))}" fill="${detailStroke}" fill-opacity="0.2" />`,
        `<line x1="${fmt(w / 3)}" y1="${fmt(seamY)}" x2="${fmt(w / 3)}" y2="${fmt(d)}" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        `<line x1="${fmt((w * 2) / 3)}" y1="${fmt(seamY)}" x2="${fmt((w * 2) / 3)}" y2="${fmt(d)}" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
      ].join('');
    }

    case 'dining-table': {
      const inset = Math.min(5, w * 0.05, d * 0.07);
      const chairW = Math.min(28, w * 0.24);
      const chairH = Math.min(8, d * 0.12);
      const xs = [w * 0.28 - chairW / 2, w * 0.72 - chairW / 2];
      const chairs = xs.map(
        (cx) =>
          `<rect x="${fmt(cx)}" y="1" width="${fmt(chairW)}" height="${fmt(chairH)}" rx="2" fill="${detailStroke}" fill-opacity="0.14" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />` +
          `<rect x="${fmt(cx)}" y="${fmt(d - chairH - 1)}" width="${fmt(chairW)}" height="${fmt(chairH)}" rx="2" fill="${detailStroke}" fill-opacity="0.14" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
      );
      return [
        `<rect x="${fmt(inset)}" y="${fmt(inset)}" width="${fmt(Math.max(4, w - inset * 2))}" height="${fmt(Math.max(4, d - inset * 2))}" fill="none" stroke="${detailStroke}" stroke-opacity="${subtleOpacity}" stroke-width="${sw}" />`,
        ...chairs,
      ].join('');
    }

    case 'fridge': {
      const doorY = d - Math.max(6, d * 0.11);
      return [
        `<line x1="0" y1="${fmt(doorY)}" x2="${fmt(w)}" y2="${fmt(doorY)}" stroke="${detailStroke}" stroke-opacity="0.68" stroke-width="${fmt(thinStroke * 1.2)}" />`,
        `<line x1="${fmt(w * 0.68)}" y1="${fmt(d + thinStroke * 1.4)}" x2="${fmt(w * 0.88)}" y2="${fmt(d + thinStroke * 1.4)}" stroke="${detailStroke}" stroke-opacity="0.85" stroke-width="${fmt(thinStroke * 1.8)}" stroke-linecap="round" />`,
        `<path d="M ${fmt(Math.min(10, w * 0.18))} 3 L 3 3 L 3 ${fmt(Math.min(10, d * 0.18))}" fill="none" stroke="${detailStroke}" stroke-opacity="${subtleOpacity}" stroke-width="${sw}" />`,
      ].join('');
    }

    case 'washer': {
      const panelH = Math.min(11, d * 0.18);
      const cx = w / 2;
      const cy = panelH + (d - panelH) / 2;
      const rOuter = Math.max(5, Math.min(w, d - panelH) * 0.36);
      const rInner = rOuter * 0.65;
      return [
        `<rect x="0" y="0" width="${fmt(w)}" height="${fmt(panelH)}" fill="${detailStroke}" fill-opacity="0.14" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        `<circle cx="${fmt(w * 0.78)}" cy="${fmt(panelH / 2)}" r="${fmt(Math.min(2.2, panelH * 0.25))}" fill="${detailStroke}" fill-opacity="0.55" />`,
        `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(rOuter)}" fill="none" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`,
        `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(rInner)}" fill="none" stroke="${detailStroke}" stroke-opacity="${subtleOpacity}" stroke-width="${sw}" stroke-dasharray="${fmt(thinStroke * 3)} ${fmt(thinStroke * 2)}" />`,
        `<line x1="${fmt(w * 0.36)}" y1="${fmt(d - 1.5)}" x2="${fmt(w * 0.64)}" y2="${fmt(d - 1.5)}" stroke="${detailStroke}" stroke-opacity="0.75" stroke-width="${fmt(thinStroke * 1.4)}" stroke-linecap="round" />`,
      ].join('');
    }

    case 'plant': {
      const cx = w / 2;
      const cy = d / 2;
      const rPot = Math.max(4, Math.min(w, d) * 0.24);
      const rLeaf = Math.max(6, Math.min(w, d) * 0.44);
      const leaves = [0, 60, 120, 180, 240, 300].map((deg) => {
        const rad = (deg * Math.PI) / 180;
        const lx = cx + Math.cos(rad) * rLeaf;
        const ly = cy + Math.sin(rad) * rLeaf;
        const c1Rad = ((deg - 24) * Math.PI) / 180;
        const c2Rad = ((deg + 24) * Math.PI) / 180;
        const c1x = cx + Math.cos(c1Rad) * (rLeaf * 0.68);
        const c1y = cy + Math.sin(c1Rad) * (rLeaf * 0.68);
        const c2x = cx + Math.cos(c2Rad) * (rLeaf * 0.68);
        const c2y = cy + Math.sin(c2Rad) * (rLeaf * 0.68);
        return `<path d="M ${fmt(cx)} ${fmt(cy)} Q ${fmt(c1x)} ${fmt(c1y)} ${fmt(lx)} ${fmt(ly)} Q ${fmt(c2x)} ${fmt(c2y)} ${fmt(cx)} ${fmt(cy)}" fill="${detailStroke}" fill-opacity="0.12" stroke="${detailStroke}" stroke-opacity="${strokeOpacity}" stroke-width="${sw}" />`;
      });
      return [
        ...leaves,
        `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(rPot)}" fill="${floorColor}" fill-opacity="0.45" stroke="${detailStroke}" stroke-opacity="0.72" stroke-width="${sw}" />`,
      ].join('');
    }

    case 'rug': {
      const border = Math.min(10, w * 0.08, d * 0.06);
      const fringeCount = Math.max(6, Math.min(16, Math.floor(w / 14)));
      const fringeStep = w / (fringeCount + 1);
      const fringes: string[] = [];
      for (let i = 1; i <= fringeCount; i += 1) {
        const fx = fringeStep * i;
        fringes.push(
          `<line x1="${fmt(fx)}" y1="0" x2="${fmt(fx)}" y2="3" stroke="${detailStroke}" stroke-opacity="0.35" stroke-width="${sw}" />`,
          `<line x1="${fmt(fx)}" y1="${fmt(d - 3)}" x2="${fmt(fx)}" y2="${fmt(d)}" stroke="${detailStroke}" stroke-opacity="0.35" stroke-width="${sw}" />`,
        );
      }
      return [
        `<rect x="${fmt(border)}" y="${fmt(border)}" width="${fmt(Math.max(4, w - border * 2))}" height="${fmt(Math.max(4, d - border * 2))}" fill="none" stroke="${detailStroke}" stroke-opacity="0.32" stroke-width="${sw}" stroke-dasharray="${fmt(thinStroke * 4)} ${fmt(thinStroke * 3)}" />`,
        ...fringes,
      ].join('');
    }

    default: {
      const corner = Math.min(7, w * 0.14, d * 0.14);
      return [
        `<path d="M 3 ${fmt(corner + 3)} L 3 3 L ${fmt(corner + 3)} 3" fill="none" stroke="${detailStroke}" stroke-opacity="${subtleOpacity}" stroke-width="${sw}" />`,
        `<path d="M ${fmt(w - corner - 3)} 3 L ${fmt(w - 3)} 3 L ${fmt(w - 3)} ${fmt(corner + 3)}" fill="none" stroke="${detailStroke}" stroke-opacity="${subtleOpacity}" stroke-width="${sw}" />`,
        `<circle cx="${fmt(w / 2)}" cy="${fmt(d - Math.min(5, d * 0.14))}" r="${fmt(Math.max(1.6, Math.min(3, w * 0.04)))}" fill="${detailStroke}" fill-opacity="0.55" />`,
      ].join('');
    }
  }
}

function renderFurnitureItemSvg(
  item: PlacedItem,
  pxPerCm: number,
  unit: DisplayUnit,
  theme: ThemeMode,
  palette: ExportPalette,
  issueSeverity: IssueSeverity | null,
  includeDimensions: boolean,
): string {
  const preset = getPresetById(item.presetId);
  const svgKind = preset?.svgKind ?? 'custom';
  const w = item.width;
  const d = item.depth;
  const cx = item.x + w / 2;
  const cy = item.y + d / 2;

  const isDark = theme === 'dark';
  const isRug = svgKind === 'rug' || Boolean(item.nonBlocking);
  const isPlant = svgKind === 'plant';
  const safeColor = sanitizeHexColor(item.color, palette.itemFillNeutral);

  const baseStrokeW = Math.max(0.75, 1.25 / pxPerCm);
  const detailStrokeW = Math.max(0.55, 0.95 / pxPerCm);

  const outlineColor =
    issueSeverity === 'error'
      ? palette.statusError
      : issueSeverity === 'warning'
        ? palette.statusWarning
        : palette.itemStroke;

  const outlineWidth =
    issueSeverity !== null ? Math.max(1.3, 2.0 / pxPerCm) : baseStrokeW;

  const lightSurface = !isDark && isLightHexColor(safeColor);
  const labelColor = isDark
    ? palette.textPrimary
    : lightSurface
      ? '#0F172A'
      : '#F8FAFC';
  const dimColor = isDark
    ? palette.textMuted
    : lightSurface
      ? '#334155'
      : '#E2E8F0';
  const detailStroke = isDark
    ? palette.itemStroke
    : lightSurface
      ? '#334155'
      : '#F1F5F9';

  const cornerRadius =
    svgKind === 'coffee-table'
      ? Math.min(4, w * 0.06, d * 0.08)
      : svgKind === 'chair' || svgKind === 'armchair'
        ? Math.min(4, w * 0.06)
        : isRug
          ? 1
          : 1.5;

  const parts: string[] = [];

  if (isPlant) {
    const r = Math.min(w, d) / 2;
    parts.push(
      `<circle cx="${fmt(w / 2)}" cy="${fmt(d / 2)}" r="${fmt(r)}" fill="${isDark ? palette.itemFillNeutral : safeColor}" fill-opacity="${isDark ? '0.92' : '0.88'}" />`,
    );
    if (isDark) {
      parts.push(
        `<circle cx="${fmt(w / 2)}" cy="${fmt(d / 2)}" r="${fmt(r)}" fill="${safeColor}" fill-opacity="0.22" />`,
      );
    }
  } else {
    parts.push(
      `<rect x="0" y="0" width="${fmt(w)}" height="${fmt(d)}" rx="${fmt(cornerRadius)}" fill="${isDark ? palette.itemFillNeutral : safeColor}" fill-opacity="${isRug ? (isDark ? '0.45' : '0.68') : isDark ? '0.95' : '0.94'}" />`,
    );
    if (isDark) {
      parts.push(
        `<rect x="0" y="0" width="${fmt(w)}" height="${fmt(d)}" rx="${fmt(cornerRadius)}" fill="${safeColor}" fill-opacity="${isRug ? '0.14' : '0.22'}" />`,
      );
    }
  }

  if (issueSeverity !== null) {
    const tint =
      issueSeverity === 'error'
        ? palette.statusErrorSoft
        : palette.statusWarningSoft;
    parts.push(
      `<rect x="0" y="0" width="${fmt(w)}" height="${fmt(d)}" rx="${fmt(cornerRadius)}" fill="${tint}" />`,
    );
  }

  parts.push(
    renderArchitecturalDetailsSvg(
      svgKind,
      w,
      d,
      detailStroke,
      detailStrokeW,
      palette.canvasFloor,
    ),
  );

  if (isPlant) {
    parts.push(
      `<circle cx="${fmt(w / 2)}" cy="${fmt(d / 2)}" r="${fmt(Math.min(w, d) / 2)}" fill="none" stroke="${outlineColor}" stroke-width="${fmt(outlineWidth)}" />`,
    );
  } else {
    const dashAttr =
      isRug && !issueSeverity
        ? ` stroke-dasharray="${fmt(4 / pxPerCm)} ${fmt(3 / pxPerCm)}"`
        : '';
    parts.push(
      `<rect x="0" y="0" width="${fmt(w)}" height="${fmt(d)}" rx="${fmt(cornerRadius)}" fill="none" stroke="${outlineColor}" stroke-width="${fmt(outlineWidth)}"${dashAttr} />`,
    );
  }

  const screenW = w * pxPerCm;
  const screenH = d * pxPerCm;
  const showLabel = isPlant
    ? screenW >= 64 && screenH >= 48
    : screenW >= 42 && screenH >= 22;
  const showDims =
    includeDimensions && !isPlant && screenW >= 62 && screenH >= 38;

  if (showLabel) {
    const fontSizeLabel = Math.min(12, Math.max(9.5, screenW / 11)) / pxPerCm;
    const fontSizeDims = Math.min(10.5, Math.max(8.5, screenW / 14)) / pxPerCm;
    const maxChars = Math.max(
      4,
      Math.floor((screenW - 12) / (fontSizeLabel * pxPerCm * 0.58)),
    );
    const displayLabel = truncateText(item.label, maxChars);
    const displayDims = showDims ? formatDimensions(w, d, unit) : '';
    const normRot = ((item.rotation % 360) + 360) % 360;
    const flipText = normRot > 90 && normRot <= 270;
    const textCenterY = svgKind === 'bed' ? d * 0.62 : d * 0.5;
    const flipAttr = flipText
      ? ` transform="rotate(180 ${fmt(w / 2)} ${fmt(textCenterY)})"`
      : '';

    if (displayLabel) {
      parts.push(`<g${flipAttr}>`);
      parts.push(
        `<text x="${fmt(w / 2)}" y="${fmt(showDims ? textCenterY - fontSizeDims * 0.58 : textCenterY)}" text-anchor="middle" dominant-baseline="central" fill="${labelColor}" font-size="${fmt(fontSizeLabel)}" font-family="${FONT_SANS}" font-weight="600">${escapeXml(displayLabel)}</text>`,
      );
      if (showDims) {
        parts.push(
          `<text x="${fmt(w / 2)}" y="${fmt(textCenterY + fontSizeLabel * 0.68)}" text-anchor="middle" dominant-baseline="central" fill="${dimColor}" font-size="${fmt(fontSizeDims)}" font-family="${FONT_MONO}" font-weight="400">${escapeXml(displayDims)}</text>`,
        );
      }
      parts.push('</g>');
    }
  }

  return `<g transform="translate(${fmt(cx)}, ${fmt(cy)}) rotate(${fmt(item.rotation)}) translate(${fmt(-w / 2)}, ${fmt(-d / 2)})">${parts.join('')}</g>`;
}

function renderOpeningSvg(
  geom: OpeningGeometry,
  pxPerCm: number,
  palette: ExportPalette,
  isBlocked: boolean,
  includeDoorSwings: boolean,
): string {
  const { opening, start, end, inwardNormal, doorArc } = geom;
  const ox = -inwardNormal.x;
  const oy = -inwardNormal.y;
  const strokeThin = Math.max(0.8, 1.35 / pxPerCm);
  const strokeMed = Math.max(1.2, 2.2 / pxPerCm);
  const primaryStroke = isBlocked ? palette.statusError : palette.canvasWall;

  if (opening.kind === 'door' && doorArc) {
    const maskPoints = buildWallMaskQuad(
      start,
      end,
      inwardNormal,
      1.2,
      WALL_THICKNESS_CM + 1.2,
    );
    const dashLen = Math.max(3, 5 / pxPerCm);
    const dashGap = Math.max(2.2, 3.5 / pxPerCm);
    const parts: string[] = [
      `<polygon points="${maskPoints}" fill="${palette.canvasFloor}" />`,
      `<line x1="${fmt(start.x)}" y1="${fmt(start.y)}" x2="${fmt(start.x + ox * WALL_THICKNESS_CM)}" y2="${fmt(start.y + oy * WALL_THICKNESS_CM)}" stroke="${primaryStroke}" stroke-width="${fmt(strokeThin)}" />`,
      `<line x1="${fmt(end.x)}" y1="${fmt(end.y)}" x2="${fmt(end.x + ox * WALL_THICKNESS_CM)}" y2="${fmt(end.y + oy * WALL_THICKNESS_CM)}" stroke="${primaryStroke}" stroke-width="${fmt(strokeThin)}" />`,
      `<line x1="${fmt(start.x)}" y1="${fmt(start.y)}" x2="${fmt(end.x)}" y2="${fmt(end.y)}" stroke="${primaryStroke}" stroke-width="${fmt(Math.max(0.5, 0.9 / pxPerCm))}" stroke-opacity="0.3" stroke-dasharray="${fmt(dashLen)} ${fmt(dashGap)}" />`,
    ];

    if (includeDoorSwings) {
      if (isBlocked) {
        parts.push(
          `<path d="${doorArc.sectorPath}" fill="${palette.statusErrorSoft}" />`,
        );
      }
      parts.push(
        `<path d="${doorArc.arcPath}" fill="none" stroke="${primaryStroke}" stroke-width="${fmt(isBlocked ? Math.max(1.2, 1.8 / pxPerCm) : strokeThin)}" stroke-opacity="${isBlocked ? '0.95' : '0.58'}" stroke-dasharray="${fmt(dashLen)} ${fmt(dashGap)}" />`,
      );
    }

    parts.push(
      `<line x1="${fmt(doorArc.hinge.x)}" y1="${fmt(doorArc.hinge.y)}" x2="${fmt(doorArc.latchOpen.x)}" y2="${fmt(doorArc.latchOpen.y)}" stroke="${primaryStroke}" stroke-width="${fmt(Math.max(2.4, 3.2 / pxPerCm))}" stroke-linecap="round" />`,
      `<circle cx="${fmt(doorArc.hinge.x)}" cy="${fmt(doorArc.hinge.y)}" r="${fmt(Math.max(1.8, 2.8 / pxPerCm))}" fill="${palette.canvasFloor}" stroke="${primaryStroke}" stroke-width="${fmt(strokeThin)}" />`,
    );
    return `<g>${parts.join('')}</g>`;
  }

  if (opening.kind === 'window') {
    const maskPoints = buildWallMaskQuad(
      start,
      end,
      inwardNormal,
      0.8,
      WALL_THICKNESS_CM + 0.8,
    );
    const pane1 = WALL_THICKNESS_CM * 0.36;
    const pane2 = WALL_THICKNESS_CM * 0.64;
    const paneSw = fmt(Math.max(0.7, 1.15 / pxPerCm));

    return [
      '<g>',
      `<polygon points="${maskPoints}" fill="${palette.canvasFloor}" />`,
      `<line x1="${fmt(start.x)}" y1="${fmt(start.y)}" x2="${fmt(end.x)}" y2="${fmt(end.y)}" stroke="${primaryStroke}" stroke-width="${fmt(strokeThin)}" />`,
      `<line x1="${fmt(start.x + ox * WALL_THICKNESS_CM)}" y1="${fmt(start.y + oy * WALL_THICKNESS_CM)}" x2="${fmt(end.x + ox * WALL_THICKNESS_CM)}" y2="${fmt(end.y + oy * WALL_THICKNESS_CM)}" stroke="${primaryStroke}" stroke-width="${fmt(strokeThin)}" />`,
      `<line x1="${fmt(start.x + ox * pane1)}" y1="${fmt(start.y + oy * pane1)}" x2="${fmt(end.x + ox * pane1)}" y2="${fmt(end.y + oy * pane1)}" stroke="${primaryStroke}" stroke-width="${paneSw}" />`,
      `<line x1="${fmt(start.x + ox * pane2)}" y1="${fmt(start.y + oy * pane2)}" x2="${fmt(end.x + ox * pane2)}" y2="${fmt(end.y + oy * pane2)}" stroke="${primaryStroke}" stroke-width="${paneSw}" />`,
      `<line x1="${fmt(start.x)}" y1="${fmt(start.y)}" x2="${fmt(start.x + ox * WALL_THICKNESS_CM)}" y2="${fmt(start.y + oy * WALL_THICKNESS_CM)}" stroke="${primaryStroke}" stroke-width="${fmt(strokeMed)}" />`,
      `<line x1="${fmt(end.x)}" y1="${fmt(end.y)}" x2="${fmt(end.x + ox * WALL_THICKNESS_CM)}" y2="${fmt(end.y + oy * WALL_THICKNESS_CM)}" stroke="${primaryStroke}" stroke-width="${fmt(strokeMed)}" />`,
      '</g>',
    ].join('');
  }

  // Outlet
  const midX = (start.x + end.x) / 2;
  const midY = (start.y + end.y) / 2;
  const r = Math.max(4.5, 6.2 / pxPerCm);
  const angleDeg = (Math.atan2(inwardNormal.y, inwardNormal.x) * 180) / Math.PI;
  const socketX = midX + inwardNormal.x * (r * 0.9);
  const socketY = midY + inwardNormal.y * (r * 0.9);

  return [
    `<g transform="translate(${fmt(socketX)}, ${fmt(socketY)}) rotate(${fmt(angleDeg)})">`,
    `<line x1="${fmt(-r * 0.9)}" y1="0" x2="${fmt(-r * 0.35)}" y2="0" stroke="${palette.canvasWall}" stroke-width="${fmt(strokeThin)}" />`,
    `<circle cx="0" cy="0" r="${fmt(r * 0.72)}" fill="${palette.canvasFloor}" stroke="${palette.canvasWall}" stroke-width="${fmt(strokeThin)}" />`,
    `<line x1="${fmt(r * 0.12)}" y1="${fmt(-r * 0.28)}" x2="${fmt(r * 0.95)}" y2="${fmt(-r * 0.28)}" stroke="${palette.canvasWall}" stroke-width="${fmt(strokeThin)}" stroke-linecap="round" />`,
    `<line x1="${fmt(r * 0.12)}" y1="${fmt(r * 0.28)}" x2="${fmt(r * 0.95)}" y2="${fmt(r * 0.28)}" stroke="${palette.canvasWall}" stroke-width="${fmt(strokeThin)}" stroke-linecap="round" />`,
    '</g>',
  ].join('');
}

function renderWallDimensionSvg(
  segment: WallSegment,
  unit: DisplayUnit,
  pxPerCm: number,
  mode: LayoutProject['mode'],
  palette: ExportPalette,
): string {
  if (segment.length < 10) return '';

  const ox = -segment.inwardNormal.x;
  const oy = -segment.inwardNormal.y;
  const baseWallOffset = mode === 'room' ? WALL_THICKNESS_CM : 2;
  const dimDist = baseWallOffset + Math.max(14, 24 / pxPerCm);
  const extStartOffset = baseWallOffset + Math.max(3, 5 / pxPerCm);
  const extOvershoot = Math.max(3, 5 / pxPerCm);

  const p1: PointCm = {
    x: segment.start.x + ox * dimDist,
    y: segment.start.y + oy * dimDist,
  };
  const p2: PointCm = {
    x: segment.end.x + ox * dimDist,
    y: segment.end.y + oy * dimDist,
  };
  const midX = (p1.x + p2.x) / 2;
  const midY = (p1.y + p2.y) / 2;

  const label = formatWallLength(segment.length, unit);
  const fontSize = 11.5 / pxPerCm;
  const padX = 5 / pxPerCm;
  const padY = 2.5 / pxPerCm;
  const pillW = Math.max(32 / pxPerCm, (label.length * 6.8) / pxPerCm + padX * 2);
  const pillH = fontSize + padY * 2;
  const strokeW = 1 / pxPerCm;
  const tickHalf = 3.5 / pxPerCm;
  const isVertical = segment.orientation === 'vertical';
  const labelTransform = isVertical
    ? `translate(${fmt(midX)}, ${fmt(midY)}) rotate(-90)`
    : `translate(${fmt(midX)}, ${fmt(midY)})`;

  return [
    '<g>',
    `<line x1="${fmt(segment.start.x + ox * extStartOffset)}" y1="${fmt(segment.start.y + oy * extStartOffset)}" x2="${fmt(segment.start.x + ox * (dimDist + extOvershoot))}" y2="${fmt(segment.start.y + oy * (dimDist + extOvershoot))}" stroke="${palette.measureLine}" stroke-width="${fmt(strokeW)}" stroke-opacity="0.55" />`,
    `<line x1="${fmt(segment.end.x + ox * extStartOffset)}" y1="${fmt(segment.end.y + oy * extStartOffset)}" x2="${fmt(segment.end.x + ox * (dimDist + extOvershoot))}" y2="${fmt(segment.end.y + oy * (dimDist + extOvershoot))}" stroke="${palette.measureLine}" stroke-width="${fmt(strokeW)}" stroke-opacity="0.55" />`,
    `<line x1="${fmt(p1.x)}" y1="${fmt(p1.y)}" x2="${fmt(p2.x)}" y2="${fmt(p2.y)}" stroke="${palette.measureLine}" stroke-width="${fmt(strokeW)}" stroke-opacity="0.78" />`,
    `<line x1="${fmt(p1.x - tickHalf)}" y1="${fmt(p1.y + tickHalf)}" x2="${fmt(p1.x + tickHalf)}" y2="${fmt(p1.y - tickHalf)}" stroke="${palette.measureLine}" stroke-width="${fmt(1.3 / pxPerCm)}" />`,
    `<line x1="${fmt(p2.x - tickHalf)}" y1="${fmt(p2.y + tickHalf)}" x2="${fmt(p2.x + tickHalf)}" y2="${fmt(p2.y - tickHalf)}" stroke="${palette.measureLine}" stroke-width="${fmt(1.3 / pxPerCm)}" />`,
    `<g transform="${labelTransform}">`,
    `<rect x="${fmt(-pillW / 2)}" y="${fmt(-pillH / 2)}" width="${fmt(pillW)}" height="${fmt(pillH)}" rx="${fmt(3 / pxPerCm)}" fill="${palette.bgCanvas}" />`,
    `<text x="0" y="0" text-anchor="middle" dominant-baseline="central" fill="${palette.textMuted}" font-size="${fmt(fontSize)}" font-family="${FONT_MONO}" font-weight="500">${escapeXml(label)}</text>`,
    '</g>',
    '</g>',
  ].join('');
}

function chooseScaleBarCm(pxPerCm: number, unit: DisplayUnit): number {
  const candidates =
    unit === 'metric'
      ? [20, 50, 100, 200, 300, 500]
      : [30.48, 60.96, 91.44, 152.4, 304.8]; // 1', 2', 3', 5', 10'
  for (const cm of candidates) {
    const px = cm * pxPerCm;
    if (px >= 64 && px <= 160) {
      return cm;
    }
  }
  // Pick closest to 100px
  let best = candidates[0] ?? 100;
  let bestDiff = Infinity;
  for (const cm of candidates) {
    const diff = Math.abs(cm * pxPerCm - 100);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = cm;
    }
  }
  return best;
}

interface LegendEntry {
  label: string;
  width: number;
  depth: number;
  color: string;
  count: number;
}

function groupLegendItems(items: PlacedItem[], fallbackColor: string): LegendEntry[] {
  const map = new Map<string, LegendEntry>();
  for (const item of items) {
    const safeColor = sanitizeHexColor(item.color, fallbackColor);
    const key = `${item.label.trim().toLowerCase()}|${item.width}|${item.depth}|${safeColor.toLowerCase()}`;
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, {
        label: item.label.trim() || item.presetId,
        width: item.width,
        depth: item.depth,
        color: safeColor,
        count: 1,
      });
    }
  }
  return Array.from(map.values());
}

/**
 * Builds a completely self-contained Architectural Blueprint SVG string with
 * resolved hex colors and safe system font stacks (zero `var(--*)`).
 */
export function buildExportSvg(
  project: LayoutProject,
  variant: LayoutVariant,
  issues: SpatialIssue[],
  options: ExportOptions,
  locale: Locale,
): ExportSvgResult {
  const palette = EXPORT_PALETTES[options.theme];
  const tr = getTranslations(locale);
  const showDoorSwings = options.includeDoorSwings ?? options.includeClearance;

  const boundary = variant.boundary;
  const poly = getBoundaryPolygon(boundary);
  const wallSegments = getWallSegments(boundary);
  const openingGeometries: OpeningGeometry[] = [];
  for (const op of variant.openings) {
    const geom = getOpeningGeometry(op, boundary);
    if (geom) openingGeometries.push(geom);
  }

  // Compute world-space bounds in cm (include walls, outward door swings, and any out-of-bounds items)
  let minX = 0;
  let minY = 0;
  let maxX = Math.max(10, boundary.width);
  let maxY = Math.max(10, boundary.height);

  for (const item of variant.items) {
    const aabb = getItemAabb(item);
    if (aabb.minX < minX) minX = aabb.minX;
    if (aabb.minY < minY) minY = aabb.minY;
    if (aabb.maxX > maxX) maxX = aabb.maxX;
    if (aabb.maxY > maxY) maxY = aabb.maxY;
  }

  if (project.mode === 'room' && showDoorSwings) {
    for (const geom of openingGeometries) {
      if (geom.doorArc) {
        for (const pt of geom.doorArc.swingPolygon) {
          if (pt.x < minX) minX = pt.x;
          if (pt.y < minY) minY = pt.y;
          if (pt.x > maxX) maxX = pt.x;
          if (pt.y > maxY) maxY = pt.y;
        }
      }
    }
  }

  const wallMargin = project.mode === 'room' ? WALL_THICKNESS_CM : 4;
  const dimMargin = options.includeDimensions ? 46 : 18;
  const worldPad = wallMargin + dimMargin;

  const worldMinX = minX - worldPad;
  const worldMinY = minY - worldPad;
  const worldW = Math.max(40, maxX - minX + worldPad * 2);
  const worldH = Math.max(40, maxY - minY + worldPad * 2);

  const totalWidth = BASE_EXPORT_WIDTH;
  const stageX = OUTER_PAD;
  const stageW = totalWidth - OUTER_PAD * 2;
  const stageY = options.includeLegend ? OUTER_PAD + HEADER_HEIGHT + 16 : OUTER_PAD;

  // Choose stage height harmoniously based on floorplan aspect ratio
  const aspect = worldH / worldW;
  const rawStageH = Math.round(stageW * aspect);
  const stageH = Math.min(720, Math.max(420, rawStageH));

  // Leave subtle breathing space inside stage (extra bottom room for scale bar)
  const stageInnerPadX = 24;
  const stageInnerPadTop = 20;
  const stageInnerPadBottom = 38;
  const availW = stageW - stageInnerPadX * 2;
  const availH = stageH - stageInnerPadTop - stageInnerPadBottom;

  const pxPerCm = Math.min(availW / worldW, availH / worldH);
  const drawnW = worldW * pxPerCm;
  const drawnH = worldH * pxPerCm;
  const worldOffsetX =
    stageX + stageInnerPadX + (availW - drawnW) / 2 - worldMinX * pxPerCm;
  const worldOffsetY =
    stageY + stageInnerPadTop + (availH - drawnH) / 2 - worldMinY * pxPerCm;

  // Legend layout calculations
  const legendEntries = groupLegendItems(variant.items, palette.itemFillNeutral);
  const legendCols = 3;
  const legendRowH = 26;
  const legendRows =
    legendEntries.length > 0 ? Math.ceil(legendEntries.length / legendCols) : 1;
  const legendHeaderH = 34;
  const legendPadY = 14;
  const legendGapTop = 16;
  const legendH = options.includeLegend
    ? legendHeaderH + legendRows * legendRowH + legendPadY
    : 0;

  const totalHeight =
    stageY +
    stageH +
    (options.includeLegend ? legendGapTop + legendH : 0) +
    OUTER_PAD;

  // Build severity maps for semantic highlighting
  const itemSeverityMap = new Map<string, IssueSeverity>();
  const blockedClearanceIds = new Set<string>();
  const blockedOpeningIds = new Set<string>();
  let errorCount = 0;
  let warningCount = 0;

  for (const issue of issues) {
    if (issue.severity === 'error') errorCount += 1;
    else warningCount += 1;

    if (issue.code === 'CLEARANCE_BLOCKED' && issue.itemIds[0]) {
      blockedClearanceIds.add(issue.itemIds[0]);
    }
    if (issue.code === 'DOOR_SWING_BLOCKED' && issue.openingId) {
      blockedOpeningIds.add(issue.openingId);
    }
    for (const itemId of issue.itemIds) {
      const prev = itemSeverityMap.get(itemId);
      if (prev !== 'error') {
        itemSeverityMap.set(itemId, issue.severity);
      }
    }
  }

  // Separate rugs / non-blocking items beneath normal items
  const floorItems = variant.items.filter((i) => Boolean(i.nonBlocking));
  const solidItems = variant.items.filter((i) => !i.nonBlocking);

  const minorGridCm = project.mode === 'desk' ? 5 : 10;
  const majorGridCm = project.mode === 'desk' ? 20 : 50;
  const showMinorLines = minorGridCm * pxPerCm >= 7;

  const gridMinorId = 'exp-grid-minor';
  const gridMajorId = 'exp-grid-major';
  const stageClipId = 'exp-stage-clip';

  const defsParts: string[] = [
    `<clipPath id="${stageClipId}"><rect x="${fmt(stageX)}" y="${fmt(stageY)}" width="${fmt(stageW)}" height="${fmt(stageH)}" rx="10" /></clipPath>`,
  ];

  if (options.includeGrid) {
    if (showMinorLines) {
      defsParts.push(
        `<pattern id="${gridMinorId}" width="${fmt(minorGridCm)}" height="${fmt(minorGridCm)}" patternUnits="userSpaceOnUse">` +
          `<path d="M ${fmt(minorGridCm)} 0 L 0 0 0 ${fmt(minorGridCm)}" fill="none" stroke="${palette.canvasGridMinor}" stroke-width="${fmt(0.8 / pxPerCm)}" />` +
          '</pattern>',
      );
    }
    defsParts.push(
      `<pattern id="${gridMajorId}" width="${fmt(majorGridCm)}" height="${fmt(majorGridCm)}" patternUnits="userSpaceOnUse">` +
        (showMinorLines
          ? `<rect width="${fmt(majorGridCm)}" height="${fmt(majorGridCm)}" fill="url(#${gridMinorId})" />`
          : '') +
        `<path d="M ${fmt(majorGridCm)} 0 L 0 0 0 ${fmt(majorGridCm)}" fill="none" stroke="${palette.canvasGridMajor}" stroke-width="${fmt(1 / pxPerCm)}" />` +
        '</pattern>',
    );
  }

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="${totalHeight}" viewBox="0 0 ${totalWidth} ${totalHeight}">`,
  );
  parts.push(`<defs>${defsParts.join('')}</defs>`);

  // Sheet background
  parts.push(
    `<rect x="0" y="0" width="${totalWidth}" height="${totalHeight}" fill="${palette.bgCanvas}" />`,
  );

  // Header bar (when includeLegend is enabled)
  if (options.includeLegend) {
    const headerX = OUTER_PAD;
    const headerY = OUTER_PAD;
    const headerW = stageW;
    const areaCm2 = getBoundaryAreaCm2(boundary);
    const roomDimsLabel = `${formatWallLength(boundary.width, project.unit)} × ${formatWallLength(boundary.height, project.unit)}`;
    const areaLabel = formatArea(areaCm2, project.unit);
    const modeLabel =
      project.mode === 'room' ? tr.app.modeRoom : tr.app.modeDesk;
    const safeProjectName = truncateText(
      project.name.trim() || tr.app.brand,
      36,
    );
    const safeVariantName = truncateText(variant.label.trim(), 24);

    parts.push(
      `<rect x="${headerX}" y="${headerY}" width="${headerW}" height="${HEADER_HEIGHT}" rx="10" fill="${palette.bgPanel}" stroke="${palette.borderSubtle}" stroke-width="1" />`,
    );

    // Brand architectural blueprint emblem
    const markX = headerX + 18;
    const markY = headerY + 18;
    parts.push(
      `<rect x="${markX}" y="${markY}" width="28" height="28" rx="6" fill="${palette.accentSoft}" stroke="${palette.accent}" stroke-width="1.5" />`,
      `<path d="M ${markX + 7} ${markY + 10} H ${markX + 21} V ${markY + 21} H ${markX + 14} V ${markY + 15} H ${markX + 7} Z" fill="none" stroke="${palette.accent}" stroke-width="1.5" stroke-linejoin="round" />`,
    );

    // Brand wordmark & project/variant title
    const textStartX = markX + 40;
    parts.push(
      `<text x="${textStartX}" y="${headerY + 27}" fill="${palette.textPrimary}" font-size="16" font-family="${FONT_SANS}" font-weight="700" letter-spacing="-0.02em">${escapeXml(tr.app.brand)}</text>`,
      `<line x1="${textStartX + 82}" y1="${headerY + 15}" x2="${textStartX + 82}" y2="${headerY + 49}" stroke="${palette.borderSubtle}" stroke-width="1" />`,
      `<text x="${textStartX + 96}" y="${headerY + 28}" fill="${palette.textPrimary}" font-size="15" font-family="${FONT_SANS}" font-weight="600">${escapeXml(safeProjectName)}</text>`,
      `<text x="${textStartX + 96}" y="${headerY + 47}" fill="${palette.textMuted}" font-size="12.5" font-family="${FONT_SANS}" font-weight="500">${escapeXml(safeVariantName)} · ${escapeXml(modeLabel)}</text>`,
    );

    // Right metrics: Room dimensions + Total area
    const rightX = headerX + headerW - 18;
    parts.push(
      `<text x="${rightX}" y="${headerY + 28}" text-anchor="end" fill="${palette.textPrimary}" font-size="14" font-family="${FONT_MONO}" font-weight="600">${escapeXml(roomDimsLabel)} · ${escapeXml(areaLabel)}</text>`,
      `<text x="${rightX}" y="${headerY + 47}" text-anchor="end" fill="${palette.textMuted}" font-size="12" font-family="${FONT_SANS}" font-weight="500">${escapeXml(String(variant.items.length))} ${escapeXml(tr.common.items)}</text>`,
    );
  }

  // Drawing Stage Frame
  parts.push(
    `<rect x="${fmt(stageX)}" y="${fmt(stageY)}" width="${fmt(stageW)}" height="${fmt(stageH)}" rx="10" fill="${palette.bgCanvas}" stroke="${palette.borderSubtle}" stroke-width="1" />`,
  );

  // Clipped World Layer
  parts.push(`<g clip-path="url(#${stageClipId})">`);
  parts.push(
    `<g transform="translate(${fmt(worldOffsetX)}, ${fmt(worldOffsetY)}) scale(${fmt(pxPerCm)})">`,
  );

  // Outer blueprint grid across stage if enabled
  if (options.includeGrid) {
    const gridRectX = (stageX - worldOffsetX) / pxPerCm;
    const gridRectY = (stageY - worldOffsetY) / pxPerCm;
    const gridRectW = stageW / pxPerCm;
    const gridRectH = stageH / pxPerCm;
    parts.push(
      `<rect x="${fmt(gridRectX)}" y="${fmt(gridRectY)}" width="${fmt(gridRectW)}" height="${fmt(gridRectH)}" fill="url(#${gridMajorId})" opacity="0.55" />`,
    );
  }

  // Room floor + exterior wall thickness band
  const polyAttr = pointsToAttr(poly);
  const floorFill =
    project.mode === 'desk' ? palette.canvasDeskSurface : palette.canvasFloor;

  if (project.mode === 'room') {
    parts.push(
      `<polygon points="${polyAttr}" fill="none" stroke="${palette.canvasWall}" stroke-width="${fmt(WALL_THICKNESS_CM * 2)}" stroke-linejoin="miter" stroke-miterlimit="4" />`,
      `<polygon points="${polyAttr}" fill="${floorFill}" />`,
    );
  } else {
    parts.push(
      `<polygon points="${polyAttr}" fill="${floorFill}" stroke="${palette.canvasWall}" stroke-width="2" stroke-linejoin="round" />`,
    );
  }

  if (options.includeGrid) {
    parts.push(
      `<polygon points="${polyAttr}" fill="url(#${gridMajorId})" opacity="0.6" />`,
    );
  }

  // Layer: Non-blocking rugs underneath
  for (const item of floorItems) {
    parts.push(
      renderFurnitureItemSvg(
        item,
        pxPerCm,
        project.unit,
        options.theme,
        palette,
        itemSeverityMap.get(item.id) ?? null,
        options.includeDimensions,
      ),
    );
  }

  // Layer: Clearance zones (optional)
  if (options.includeClearance) {
    const dash = `${fmt(5 / pxPerCm)} ${fmt(3.5 / pxPerCm)}`;
    const strokeW = fmt(Math.max(0.8, 1.2 / pxPerCm));
    for (const item of variant.items) {
      if (!item.clearance) continue;
      const zones = getItemClearancePolygons(item);
      if (zones.length === 0) continue;
      const isBlocked = blockedClearanceIds.has(item.id);
      const fill = isBlocked ? palette.statusWarningSoft : palette.clearanceFill;
      const stroke = isBlocked
        ? palette.statusWarning
        : palette.clearanceStroke;
      for (const zone of zones) {
        parts.push(
          `<polygon points="${pointsToAttr(zone.polygon)}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}" stroke-dasharray="${dash}" />`,
        );
      }
    }
  }

  // Layer: Solid architectural furniture items
  for (const item of solidItems) {
    parts.push(
      renderFurnitureItemSvg(
        item,
        pxPerCm,
        project.unit,
        options.theme,
        palette,
        itemSeverityMap.get(item.id) ?? null,
        options.includeDimensions,
      ),
    );
  }

  // Layer: Crisp interior wall outline
  parts.push(
    `<polygon points="${polyAttr}" fill="none" stroke="${palette.canvasWall}" stroke-width="${fmt(Math.max(1, 1.6 / pxPerCm))}" stroke-linejoin="miter" />`,
  );

  // Layer: Openings (doors, windows, outlets)
  if (project.mode === 'room') {
    for (const geom of openingGeometries) {
      parts.push(
        renderOpeningSvg(
          geom,
          pxPerCm,
          palette,
          blockedOpeningIds.has(geom.opening.id),
          showDoorSwings,
        ),
      );
    }
  }

  // Layer: Outer wall dimension lines
  if (options.includeDimensions) {
    for (const seg of wallSegments) {
      parts.push(
        renderWallDimensionSvg(seg, project.unit, pxPerCm, project.mode, palette),
      );
    }
  }

  parts.push('</g>'); // end world transform

  // Subtle architectural scale bar (bottom-right of drawing stage)
  const scaleCm = chooseScaleBarCm(pxPerCm, project.unit);
  const scaleBarW = scaleCm * pxPerCm;
  const barRight = stageX + stageW - 18;
  const barLeft = barRight - scaleBarW;
  const barY = stageY + stageH - 16;
  const scaleLabel = formatLength(scaleCm, project.unit, {
    preferLargeUnit: true,
  });

  parts.push(
    `<rect x="${fmt(barLeft - 8)}" y="${fmt(barY - 19)}" width="${fmt(scaleBarW + 16)}" height="27" rx="5" fill="${palette.bgPanel}" fill-opacity="0.88" stroke="${palette.borderSubtle}" stroke-width="1" />`,
    `<line x1="${fmt(barLeft)}" y1="${fmt(barY)}" x2="${fmt(barRight)}" y2="${fmt(barY)}" stroke="${palette.textPrimary}" stroke-width="1.5" />`,
    `<line x1="${fmt(barLeft)}" y1="${fmt(barY - 4)}" x2="${fmt(barLeft)}" y2="${fmt(barY + 3)}" stroke="${palette.textPrimary}" stroke-width="1.5" />`,
    `<line x1="${fmt(barLeft + scaleBarW / 2)}" y1="${fmt(barY - 3)}" x2="${fmt(barLeft + scaleBarW / 2)}" y2="${fmt(barY + 2)}" stroke="${palette.textMuted}" stroke-width="1" />`,
    `<line x1="${fmt(barRight)}" y1="${fmt(barY - 4)}" x2="${fmt(barRight)}" y2="${fmt(barY + 3)}" stroke="${palette.textPrimary}" stroke-width="1.5" />`,
    `<text x="${fmt(barLeft + scaleBarW / 2)}" y="${fmt(barY - 7)}" text-anchor="middle" fill="${palette.textMuted}" font-size="10.5" font-family="${FONT_MONO}" font-weight="500">${escapeXml(scaleLabel)}</text>`,
  );

  parts.push('</g>'); // end stage clip

  // Furniture Legend Footer (when includeLegend is enabled)
  if (options.includeLegend) {
    const legX = OUTER_PAD;
    const legY = stageY + stageH + legendGapTop;
    const legW = stageW;

    parts.push(
      `<rect x="${legX}" y="${legY}" width="${legW}" height="${legendH}" rx="10" fill="${palette.bgPanel}" stroke="${palette.borderSubtle}" stroke-width="1" />`,
    );

    // Legend top strip: title + spatial check status
    parts.push(
      `<text x="${legX + 18}" y="${legY + 22}" fill="${palette.textPrimary}" font-size="13" font-family="${FONT_SANS}" font-weight="600">${escapeXml(tr.catalog.title)} (${variant.items.length})</text>`,
    );

    if (issues.length > 0) {
      const statusSegments: string[] = [];
      if (errorCount > 0) {
        statusSegments.push(`${errorCount} ${tr.inspector.errorsLabel}`);
      }
      if (warningCount > 0) {
        statusSegments.push(`${warningCount} ${tr.inspector.warningsLabel}`);
      }
      const statusColor =
        errorCount > 0 ? palette.statusErrorText : palette.statusWarningText;
      parts.push(
        `<text x="${legX + legW - 18}" y="${legY + 22}" text-anchor="end" fill="${statusColor}" font-size="12" font-family="${FONT_SANS}" font-weight="600">${escapeXml(statusSegments.join(' · '))}</text>`,
      );
    } else {
      parts.push(
        `<text x="${legX + legW - 18}" y="${legY + 22}" text-anchor="end" fill="${palette.statusSuccess}" font-size="12" font-family="${FONT_SANS}" font-weight="500">${escapeXml(tr.inspector.noIssues)}</text>`,
      );
    }

    parts.push(
      `<line x1="${legX + 18}" y1="${legY + 32}" x2="${legX + legW - 18}" y2="${legY + 32}" stroke="${palette.borderSubtle}" stroke-width="1" />`,
    );

    if (legendEntries.length === 0) {
      parts.push(
        `<text x="${legX + 18}" y="${legY + legendHeaderH + 18}" fill="${palette.textMuted}" font-size="12.5" font-family="${FONT_SANS}">${escapeXml(tr.canvas.emptyRoomTitle)}</text>`,
      );
    } else {
      const innerPadX = 18;
      const colGap = 18;
      const colW = (legW - innerPadX * 2 - colGap * (legendCols - 1)) / legendCols;

      legendEntries.forEach((entry, idx) => {
        const col = idx % legendCols;
        const row = Math.floor(idx / legendCols);
        const cx = legX + innerPadX + col * (colW + colGap);
        const cy = legY + legendHeaderH + row * legendRowH + 16;

        const dimsStr = formatDimensions(entry.width, entry.depth, project.unit);
        const qtySuffix = entry.count > 1 ? ` ×${entry.count}` : '';
        const labelText = truncateText(`${entry.label}${qtySuffix}`, 22);

        parts.push(
          `<rect x="${fmt(cx)}" y="${fmt(cy - 9)}" width="11" height="11" rx="2.5" fill="${entry.color}" stroke="${palette.borderStrong}" stroke-width="1" />`,
          `<text x="${fmt(cx + 17)}" y="${fmt(cy)}" fill="${palette.textPrimary}" font-size="12" font-family="${FONT_SANS}" font-weight="500">${escapeXml(labelText)}</text>`,
          `<text x="${fmt(cx + colW)}" y="${fmt(cy)}" text-anchor="end" fill="${palette.textMuted}" font-size="11.5" font-family="${FONT_MONO}">${escapeXml(dimsStr)}</text>`,
        );
      });
    }
  }

  parts.push('</svg>');

  return {
    svg: parts.join(''),
    width: totalWidth,
    height: totalHeight,
  };
}

/**
 * Renders the self-contained Architectural Blueprint SVG onto an offscreen
 * `<canvas>` at 2x or 3x resolution and returns a PNG Blob + dataUrl.
 */
export async function renderExportPng(
  project: LayoutProject,
  variant: LayoutVariant,
  issues: SpatialIssue[],
  options: ExportOptions,
  locale: Locale,
): Promise<ExportPngResult> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new Error('PNG rendering requires a browser DOM environment.');
  }

  const { svg, width, height } = buildExportSvg(
    project,
    variant,
    issues,
    options,
    locale,
  );
  const scale = options.scale;
  const outWidth = Math.round(width * scale);
  const outHeight = Math.round(height * scale);

  const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const objectUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to load export SVG into image.'));
      image.src = objectUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = outWidth;
    canvas.height = outHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not acquire 2D canvas rendering context.');
    }

    const bgColor = EXPORT_PALETTES[options.theme].bgCanvas;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, outWidth, outHeight);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) {
          resolve(result);
        } else {
          reject(new Error('Canvas failed to produce PNG blob.'));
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
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function buildExportFilename(
  projectName: string,
  variantLabel: string,
  scale: ExportScale,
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

  const projSlug = slugify(projectName) || 'room-plan';
  const varSlug = slugify(variantLabel) || 'layout';
  return `${projSlug}-${varSlug}-${scale}x.png`;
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

export type ClipboardCopyStatus = 'copied' | 'unsupported' | 'failed';

export async function copyPngBlobToClipboard(
  blob: Blob,
): Promise<ClipboardCopyStatus> {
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
    return 'failed';
  }
}
