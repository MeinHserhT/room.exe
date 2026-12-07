'use client';

import React, { useMemo } from 'react';
import { getPresetById } from '@/lib/catalog';
import { getItemClearancePolygons, type PointCm } from '@/lib/geometry';
import type {
  DisplayUnit,
  IssueSeverity,
  PlacedItem,
  SpatialIssue,
} from '@/lib/geometry/types';
import { formatDimensions } from '@/lib/units';
import type { ThemeMode } from '@/store/useUiStore';

function pointsToAttr(pts: PointCm[]): string {
  return pts.map((p) => `${p.x},${p.y}`).join(' ');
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

interface SymbolDetailsProps {
  svgKind: string;
  w: number;
  d: number;
  detailStroke: string;
  thinStroke: number;
}

/**
 * Architectural 2D top-down plan linework in local item coordinates
 * `[0..w] x [0..d]`, with furniture front strictly facing `+y` (bottom edge).
 */
const ArchitecturalDetails = React.memo(function ArchitecturalDetails({
  svgKind,
  w,
  d,
  detailStroke,
  thinStroke,
}: SymbolDetailsProps) {
  const strokeOpacity = 0.52;
  const subtleOpacity = 0.34;

  switch (svgKind) {
    case 'bed': {
      const headboardH = Math.min(14, d * 0.08);
      const pillowTop = headboardH + Math.min(8, d * 0.04);
      const pillowH = Math.min(34, d * 0.18);
      const pillowCount = w < 135 ? 1 : 2;
      const sidePad = Math.max(8, w * 0.07);
      const gap = pillowCount === 2 ? Math.max(8, w * 0.06) : 0;
      const pillowW = (w - sidePad * 2 - gap) / pillowCount;
      const foldY = Math.min(d * 0.42, pillowTop + pillowH + Math.min(18, d * 0.09));
      const foldCorner = Math.min(26, w * 0.18, d - foldY);

      return (
        <g pointerEvents="none">
          {/* Headboard along back (-y) */}
          <rect
            x={0}
            y={0}
            width={w}
            height={headboardH}
            fill={detailStroke}
            fillOpacity={0.18}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          {/* Pillows */}
          {Array.from({ length: pillowCount }).map((_, idx) => {
            const px = sidePad + idx * (pillowW + gap);
            return (
              <rect
                key={idx}
                x={px}
                y={pillowTop}
                width={Math.max(8, pillowW)}
                height={Math.max(8, pillowH)}
                rx={Math.min(6, pillowH * 0.25)}
                fill="var(--canvas-floor)"
                fillOpacity={0.35}
                stroke={detailStroke}
                strokeOpacity={strokeOpacity}
                strokeWidth={thinStroke}
              />
            );
          })}
          {/* Mattress duvet fold line */}
          <line
            x1={0}
            y1={foldY}
            x2={w}
            y2={foldY}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          {/* Turned-back corner detail */}
          <path
            d={`M ${w - foldCorner} ${foldY} L ${w} ${foldY + foldCorner * 0.65}`}
            fill="none"
            stroke={detailStroke}
            strokeOpacity={subtleOpacity}
            strokeWidth={thinStroke}
          />
        </g>
      );
    }

    case 'nightstand': {
      const inset = Math.min(4, w * 0.1, d * 0.1);
      const handleW = Math.min(16, w * 0.36);
      return (
        <g pointerEvents="none">
          <rect
            x={inset}
            y={inset}
            width={Math.max(2, w - inset * 2)}
            height={Math.max(2, d - inset * 2)}
            fill="none"
            stroke={detailStroke}
            strokeOpacity={subtleOpacity}
            strokeWidth={thinStroke}
          />
          {/* Front drawer pull (+y) */}
          <line
            x1={(w - handleW) / 2}
            y1={d - Math.max(2.5, d * 0.08)}
            x2={(w + handleW) / 2}
            y2={d - Math.max(2.5, d * 0.08)}
            stroke={detailStroke}
            strokeOpacity={0.75}
            strokeWidth={thinStroke * 1.4}
            strokeLinecap="round"
          />
        </g>
      );
    }

    case 'vanity': {
      const mirrorH = Math.min(5, d * 0.12);
      const mirrorW = w * 0.62;
      const drawerY = d - Math.max(5, d * 0.14);
      return (
        <g pointerEvents="none">
          {/* Mirror strip along back (-y) */}
          <rect
            x={(w - mirrorW) / 2}
            y={2}
            width={mirrorW}
            height={mirrorH}
            rx={1.5}
            fill={detailStroke}
            fillOpacity={0.22}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          {/* Front drawer divide (+y) */}
          <line
            x1={w * 0.08}
            y1={drawerY}
            x2={w * 0.92}
            y2={drawerY}
            stroke={detailStroke}
            strokeOpacity={subtleOpacity}
            strokeWidth={thinStroke}
          />
          {/* Front sitting notch cue */}
          <path
            d={`M ${w * 0.38} ${d} Q ${w * 0.5} ${d - Math.min(9, d * 0.2)} ${w * 0.62} ${d}`}
            fill="none"
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
        </g>
      );
    }

    case 'wardrobe-hinged': {
      const doors = w >= 145 ? 3 : 2;
      const railY = d * 0.48;
      const doorLineY = d - Math.max(4, d * 0.09);
      return (
        <g pointerEvents="none">
          {/* Interior dashed hanging rod */}
          <line
            x1={Math.min(8, w * 0.06)}
            y1={railY}
            x2={w - Math.min(8, w * 0.06)}
            y2={railY}
            stroke={detailStroke}
            strokeOpacity={subtleOpacity}
            strokeWidth={thinStroke}
            strokeDasharray={`${thinStroke * 4} ${thinStroke * 3}`}
          />
          {/* Front door panel seam (+y) */}
          <line
            x1={0}
            y1={doorLineY}
            x2={w}
            y2={doorLineY}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          {/* Vertical leaf dividers & front handle ticks */}
          {Array.from({ length: doors - 1 }).map((_, idx) => {
            const xDiv = ((idx + 1) * w) / doors;
            return (
              <g key={idx}>
                <line
                  x1={xDiv}
                  y1={doorLineY}
                  x2={xDiv}
                  y2={d}
                  stroke={detailStroke}
                  strokeOpacity={0.7}
                  strokeWidth={thinStroke}
                />
                {/* Paired pull handles on either side of door split */}
                <line
                  x1={xDiv - Math.min(5, w * 0.04)}
                  y1={d + thinStroke * 1.4}
                  x2={xDiv - Math.min(2, w * 0.015)}
                  y2={d + thinStroke * 1.4}
                  stroke={detailStroke}
                  strokeOpacity={0.7}
                  strokeWidth={thinStroke * 1.3}
                  strokeLinecap="round"
                />
                <line
                  x1={xDiv + Math.min(2, w * 0.015)}
                  y1={d + thinStroke * 1.4}
                  x2={xDiv + Math.min(5, w * 0.04)}
                  y2={d + thinStroke * 1.4}
                  stroke={detailStroke}
                  strokeOpacity={0.7}
                  strokeWidth={thinStroke * 1.3}
                  strokeLinecap="round"
                />
              </g>
            );
          })}
          {/* Outward front opening indicator chevron */}
          <path
            d={`M ${w * 0.5 - 5} ${d - 1} L ${w * 0.5} ${d + 4} L ${w * 0.5 + 5} ${d - 1}`}
            fill="none"
            stroke={detailStroke}
            strokeOpacity={0.65}
            strokeWidth={thinStroke}
          />
        </g>
      );
    }

    case 'wardrobe-sliding': {
      const trackOuter = d - Math.max(3, d * 0.06);
      const trackInner = d - Math.max(7, d * 0.14);
      const midX = w * 0.5;
      const overlap = Math.min(10, w * 0.06);
      return (
        <g pointerEvents="none">
          {/* Hanging rod */}
          <line
            x1={Math.min(8, w * 0.06)}
            y1={d * 0.45}
            x2={w - Math.min(8, w * 0.06)}
            y2={d * 0.45}
            stroke={detailStroke}
            strokeOpacity={subtleOpacity}
            strokeWidth={thinStroke}
            strokeDasharray={`${thinStroke * 4} ${thinStroke * 3}`}
          />
          {/* Overlapping sliding door leaves along front (+y) */}
          <line
            x1={3}
            y1={trackInner}
            x2={midX + overlap}
            y2={trackInner}
            stroke={detailStroke}
            strokeOpacity={0.75}
            strokeWidth={thinStroke * 1.5}
          />
          <line
            x1={midX - overlap}
            y1={trackOuter}
            x2={w - 3}
            y2={trackOuter}
            stroke={detailStroke}
            strokeOpacity={0.75}
            strokeWidth={thinStroke * 1.5}
          />
          {/* Subtle slide direction ticks */}
          <path
            d={`M ${w * 0.28} ${trackInner - 4} L ${w * 0.22} ${trackInner - 4} M ${w * 0.72} ${trackInner - 4} L ${w * 0.78} ${trackInner - 4}`}
            stroke={detailStroke}
            strokeOpacity={0.6}
            strokeWidth={thinStroke}
            strokeLinecap="round"
          />
        </g>
      );
    }

    case 'bookshelf': {
      const partitions = Math.max(3, Math.round(w / 18));
      const step = w / partitions;
      return (
        <g pointerEvents="none">
          {/* Backboard line */}
          <line
            x1={0}
            y1={Math.max(3, d * 0.14)}
            x2={w}
            y2={Math.max(3, d * 0.14)}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          {/* Vertical book/shelf edge hatching */}
          {Array.from({ length: partitions - 1 }).map((_, idx) => {
            const xPos = step * (idx + 1);
            return (
              <line
                key={idx}
                x1={xPos}
                y1={Math.max(3, d * 0.14)}
                x2={xPos}
                y2={d - Math.max(2, d * 0.12)}
                stroke={detailStroke}
                strokeOpacity={subtleOpacity}
                strokeWidth={thinStroke}
              />
            );
          })}
        </g>
      );
    }

    case 'shoe-cabinet': {
      const slats = 3;
      return (
        <g pointerEvents="none">
          {Array.from({ length: slats }).map((_, idx) => {
            const yPos = ((idx + 1) * d) / (slats + 1);
            return (
              <line
                key={idx}
                x1={Math.min(6, w * 0.08)}
                y1={yPos}
                x2={w - Math.min(6, w * 0.08)}
                y2={yPos}
                stroke={detailStroke}
                strokeOpacity={subtleOpacity}
                strokeWidth={thinStroke}
              />
            );
          })}
          {/* Front lip indicator (+y) */}
          <line
            x1={w * 0.35}
            y1={d - 2}
            x2={w * 0.65}
            y2={d - 2}
            stroke={detailStroke}
            strokeOpacity={0.72}
            strokeWidth={thinStroke * 1.4}
            strokeLinecap="round"
          />
        </g>
      );
    }

    case 'desk': {
      const cableW = Math.min(18, w * 0.16);
      const sitW = Math.min(44, w * 0.36);
      const sitDepth = Math.min(10, d * 0.18);
      return (
        <g pointerEvents="none">
          {/* Rear cable pass-through / monitor ledge (-y) */}
          <rect
            x={(w - cableW) / 2}
            y={Math.min(5, d * 0.09)}
            width={cableW}
            height={Math.min(4, d * 0.07)}
            rx={1.5}
            fill={detailStroke}
            fillOpacity={0.22}
          />
          {/* Subtle desk pad outline */}
          <rect
            x={w * 0.18}
            y={d * 0.32}
            width={w * 0.64}
            height={d * 0.46}
            rx={2}
            fill="none"
            stroke={detailStroke}
            strokeOpacity={0.24}
            strokeWidth={thinStroke}
          />
          {/* Front user sitting arc (+y) */}
          <path
            d={`M ${(w - sitW) / 2} ${d} Q ${w / 2} ${d - sitDepth} ${(w + sitW) / 2} ${d}`}
            fill="none"
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
        </g>
      );
    }

    case 'chair': {
      const armW = Math.max(5, w * 0.12);
      const backH = Math.max(7, d * 0.16);
      const pad = Math.max(3, w * 0.06);
      return (
        <g pointerEvents="none">
          {/* Curved ergonomic backrest along back (-y) */}
          <path
            d={`M ${pad} ${backH + 4} Q ${w / 2} ${pad * 0.5} ${w - pad} ${backH + 4} L ${w - pad} ${backH + 10} Q ${w / 2} ${backH * 0.8} ${pad} ${backH + 10} Z`}
            fill={detailStroke}
            fillOpacity={0.2}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          {/* Left & right armrests */}
          <rect
            x={pad}
            y={d * 0.28}
            width={armW}
            height={d * 0.48}
            rx={armW * 0.4}
            fill={detailStroke}
            fillOpacity={0.14}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          <rect
            x={w - pad - armW}
            y={d * 0.28}
            width={armW}
            height={d * 0.48}
            rx={armW * 0.4}
            fill={detailStroke}
            fillOpacity={0.14}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          {/* Seat cushion contour */}
          <rect
            x={pad + armW + 2}
            y={backH + 8}
            width={Math.max(8, w - (pad + armW + 2) * 2)}
            height={Math.max(8, d - backH - 14)}
            rx={Math.min(8, w * 0.14)}
            fill="none"
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
        </g>
      );
    }

    case 'sofa': {
      const backH = Math.min(20, d * 0.24);
      const armW = Math.min(18, w * 0.11);
      const cushions = w >= 155 ? 3 : 2;
      const innerW = Math.max(10, w - armW * 2);
      return (
        <g pointerEvents="none">
          {/* Backrest cushion (-y) */}
          <rect
            x={armW}
            y={0}
            width={innerW}
            height={backH}
            fill={detailStroke}
            fillOpacity={0.16}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          {/* Left & right armrests */}
          <rect
            x={0}
            y={0}
            width={armW}
            height={d}
            rx={2}
            fill={detailStroke}
            fillOpacity={0.14}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          <rect
            x={w - armW}
            y={0}
            width={armW}
            height={d}
            rx={2}
            fill={detailStroke}
            fillOpacity={0.14}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          {/* Seat cushion dividers */}
          {Array.from({ length: cushions - 1 }).map((_, idx) => {
            const xDiv = armW + ((idx + 1) * innerW) / cushions;
            return (
              <line
                key={idx}
                x1={xDiv}
                y1={backH}
                x2={xDiv}
                y2={d}
                stroke={detailStroke}
                strokeOpacity={strokeOpacity}
                strokeWidth={thinStroke}
              />
            );
          })}
          {/* Front seat crease */}
          <line
            x1={armW}
            y1={d - Math.min(6, d * 0.08)}
            x2={w - armW}
            y2={d - Math.min(6, d * 0.08)}
            stroke={detailStroke}
            strokeOpacity={subtleOpacity}
            strokeWidth={thinStroke}
          />
        </g>
      );
    }

    case 'armchair': {
      const backH = Math.min(18, d * 0.24);
      const armW = Math.min(14, w * 0.18);
      return (
        <g pointerEvents="none">
          <rect
            x={armW}
            y={0}
            width={Math.max(8, w - armW * 2)}
            height={backH}
            fill={detailStroke}
            fillOpacity={0.18}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          <rect
            x={0}
            y={0}
            width={armW}
            height={d}
            rx={2}
            fill={detailStroke}
            fillOpacity={0.14}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          <rect
            x={w - armW}
            y={0}
            width={armW}
            height={d}
            rx={2}
            fill={detailStroke}
            fillOpacity={0.14}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          <line
            x1={armW}
            y1={d - Math.min(7, d * 0.1)}
            x2={w - armW}
            y2={d - Math.min(7, d * 0.1)}
            stroke={detailStroke}
            strokeOpacity={subtleOpacity}
            strokeWidth={thinStroke}
          />
        </g>
      );
    }

    case 'coffee-table': {
      const inset = Math.min(6, w * 0.08, d * 0.1);
      return (
        <g pointerEvents="none">
          <rect
            x={inset}
            y={inset}
            width={Math.max(4, w - inset * 2)}
            height={Math.max(4, d - inset * 2)}
            rx={Math.min(5, inset)}
            fill="none"
            stroke={detailStroke}
            strokeOpacity={subtleOpacity}
            strokeWidth={thinStroke}
          />
        </g>
      );
    }

    case 'tv-stand': {
      const tvW = w * 0.68;
      const tvH = Math.min(5, d * 0.14);
      const standW = w * 0.22;
      return (
        <g pointerEvents="none">
          {/* Flat-panel screen bar near rear (-y) */}
          <rect
            x={(w - tvW) / 2}
            y={Math.min(6, d * 0.16)}
            width={tvW}
            height={tvH}
            rx={1.5}
            fill={detailStroke}
            fillOpacity={0.45}
          />
          {/* TV stand base */}
          <rect
            x={(w - standW) / 2}
            y={Math.min(6, d * 0.16) + tvH}
            width={standW}
            height={Math.min(5, d * 0.12)}
            fill={detailStroke}
            fillOpacity={0.2}
          />
          {/* Front cabinet seams (+y) */}
          <line
            x1={w / 3}
            y1={d - Math.min(6, d * 0.16)}
            x2={w / 3}
            y2={d}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          <line
            x1={(w * 2) / 3}
            y1={d - Math.min(6, d * 0.16)}
            x2={(w * 2) / 3}
            y2={d}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
        </g>
      );
    }

    case 'dining-table': {
      const inset = Math.min(5, w * 0.05, d * 0.07);
      const chairW = Math.min(28, w * 0.24);
      const chairH = Math.min(8, d * 0.12);
      const x1 = w * 0.28 - chairW / 2;
      const x2 = w * 0.72 - chairW / 2;
      return (
        <g pointerEvents="none">
          <rect
            x={inset}
            y={inset}
            width={Math.max(4, w - inset * 2)}
            height={Math.max(4, d - inset * 2)}
            fill="none"
            stroke={detailStroke}
            strokeOpacity={subtleOpacity}
            strokeWidth={thinStroke}
          />
          {/* Tucked chair hints along back (-y) and front (+y) */}
          {[x1, x2].map((cx, idx) => (
            <g key={idx}>
              <rect
                x={cx}
                y={1}
                width={chairW}
                height={chairH}
                rx={2}
                fill={detailStroke}
                fillOpacity={0.14}
                stroke={detailStroke}
                strokeOpacity={strokeOpacity}
                strokeWidth={thinStroke}
              />
              <rect
                x={cx}
                y={d - chairH - 1}
                width={chairW}
                height={chairH}
                rx={2}
                fill={detailStroke}
                fillOpacity={0.14}
                stroke={detailStroke}
                strokeOpacity={strokeOpacity}
                strokeWidth={thinStroke}
              />
            </g>
          ))}
        </g>
      );
    }

    case 'fridge': {
      const doorY = d - Math.max(6, d * 0.11);
      return (
        <g pointerEvents="none">
          {/* Front door thickness seam (+y) */}
          <line
            x1={0}
            y1={doorY}
            x2={w}
            y2={doorY}
            stroke={detailStroke}
            strokeOpacity={0.68}
            strokeWidth={thinStroke * 1.2}
          />
          {/* Door handle notch on front-right (+y) */}
          <line
            x1={w * 0.68}
            y1={d + thinStroke * 1.4}
            x2={w * 0.88}
            y2={d + thinStroke * 1.4}
            stroke={detailStroke}
            strokeOpacity={0.85}
            strokeWidth={thinStroke * 1.8}
            strokeLinecap="round"
          />
          {/* Top-left crisp corner mark */}
          <path
            d={`M ${Math.min(10, w * 0.18)} 3 L 3 3 L 3 ${Math.min(10, d * 0.18)}`}
            fill="none"
            stroke={detailStroke}
            strokeOpacity={subtleOpacity}
            strokeWidth={thinStroke}
          />
        </g>
      );
    }

    case 'washer': {
      const panelH = Math.min(11, d * 0.18);
      const cx = w / 2;
      const cy = panelH + (d - panelH) / 2;
      const rOuter = Math.max(5, Math.min(w, d - panelH) * 0.36);
      const rInner = rOuter * 0.65;
      return (
        <g pointerEvents="none">
          {/* Rear control panel (-y) */}
          <rect
            x={0}
            y={0}
            width={w}
            height={panelH}
            fill={detailStroke}
            fillOpacity={0.14}
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          {/* Control dial dot */}
          <circle
            cx={w * 0.78}
            cy={panelH / 2}
            r={Math.min(2.2, panelH * 0.25)}
            fill={detailStroke}
            fillOpacity={0.55}
          />
          {/* Circular washing drum */}
          <circle
            cx={cx}
            cy={cy}
            r={rOuter}
            fill="none"
            stroke={detailStroke}
            strokeOpacity={strokeOpacity}
            strokeWidth={thinStroke}
          />
          <circle
            cx={cx}
            cy={cy}
            r={rInner}
            fill="none"
            stroke={detailStroke}
            strokeOpacity={subtleOpacity}
            strokeWidth={thinStroke}
            strokeDasharray={`${thinStroke * 3} ${thinStroke * 2}`}
          />
          {/* Front door latch (+y) */}
          <line
            x1={w * 0.36}
            y1={d - 1.5}
            x2={w * 0.64}
            y2={d - 1.5}
            stroke={detailStroke}
            strokeOpacity={0.75}
            strokeWidth={thinStroke * 1.4}
            strokeLinecap="round"
          />
        </g>
      );
    }

    case 'plant': {
      const cx = w / 2;
      const cy = d / 2;
      const rPot = Math.max(4, Math.min(w, d) * 0.24);
      const rLeaf = Math.max(6, Math.min(w, d) * 0.44);
      const angles = [0, 60, 120, 180, 240, 300];
      return (
        <g pointerEvents="none">
          {/* Radial architectural foliage leaves */}
          {angles.map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const lx = cx + Math.cos(rad) * rLeaf;
            const ly = cy + Math.sin(rad) * rLeaf;
            const ctrlRad1 = ((deg - 24) * Math.PI) / 180;
            const ctrlRad2 = ((deg + 24) * Math.PI) / 180;
            const c1x = cx + Math.cos(ctrlRad1) * (rLeaf * 0.68);
            const c1y = cy + Math.sin(ctrlRad1) * (rLeaf * 0.68);
            const c2x = cx + Math.cos(ctrlRad2) * (rLeaf * 0.68);
            const c2y = cy + Math.sin(ctrlRad2) * (rLeaf * 0.68);
            return (
              <path
                key={deg}
                d={`M ${cx} ${cy} Q ${c1x} ${c1y} ${lx} ${ly} Q ${c2x} ${c2y} ${cx} ${cy}`}
                fill={detailStroke}
                fillOpacity={0.12}
                stroke={detailStroke}
                strokeOpacity={strokeOpacity}
                strokeWidth={thinStroke}
              />
            );
          })}
          {/* Center planter pot */}
          <circle
            cx={cx}
            cy={cy}
            r={rPot}
            fill="var(--canvas-floor)"
            fillOpacity={0.45}
            stroke={detailStroke}
            strokeOpacity={0.72}
            strokeWidth={thinStroke}
          />
        </g>
      );
    }

    case 'rug': {
      const border = Math.min(10, w * 0.08, d * 0.06);
      const fringeCount = Math.max(6, Math.min(16, Math.floor(w / 14)));
      const fringeStep = w / (fringeCount + 1);
      return (
        <g pointerEvents="none">
          {/* Inner woven rug border */}
          <rect
            x={border}
            y={border}
            width={Math.max(4, w - border * 2)}
            height={Math.max(4, d - border * 2)}
            fill="none"
            stroke={detailStroke}
            strokeOpacity={0.32}
            strokeWidth={thinStroke}
            strokeDasharray={`${thinStroke * 4} ${thinStroke * 3}`}
          />
          {/* Subtle woven fringe ticks along top & bottom edges */}
          {Array.from({ length: fringeCount }).map((_, idx) => {
            const fx = fringeStep * (idx + 1);
            return (
              <g key={idx}>
                <line
                  x1={fx}
                  y1={0}
                  x2={fx}
                  y2={3}
                  stroke={detailStroke}
                  strokeOpacity={0.35}
                  strokeWidth={thinStroke}
                />
                <line
                  x1={fx}
                  y1={d - 3}
                  x2={fx}
                  y2={d}
                  stroke={detailStroke}
                  strokeOpacity={0.35}
                  strokeWidth={thinStroke}
                />
              </g>
            );
          })}
        </g>
      );
    }

    default: {
      // Custom item: architectural frame + crisp front orientation tick (+y)
      const corner = Math.min(7, w * 0.14, d * 0.14);
      return (
        <g pointerEvents="none">
          <path
            d={`M 3 ${corner + 3} L 3 3 L ${corner + 3} 3`}
            fill="none"
            stroke={detailStroke}
            strokeOpacity={subtleOpacity}
            strokeWidth={thinStroke}
          />
          <path
            d={`M ${w - corner - 3} 3 L ${w - 3} 3 L ${w - 3} ${corner + 3}`}
            fill="none"
            stroke={detailStroke}
            strokeOpacity={subtleOpacity}
            strokeWidth={thinStroke}
          />
          {/* Front indicator notch (+y) */}
          <circle
            cx={w / 2}
            cy={d - Math.min(5, d * 0.14)}
            r={Math.max(1.6, Math.min(3, w * 0.04))}
            fill={detailStroke}
            fillOpacity={0.55}
          />
        </g>
      );
    }
  }
});

export interface FurnitureSymbolProps {
  item: PlacedItem;
  scale: number;
  unit: DisplayUnit;
  theme: ThemeMode;
  isSelected: boolean;
  issueSeverity: IssueSeverity | null;
  isFocusedIssue: boolean;
  onPointerDown: (e: React.PointerEvent<SVGGElement>, item: PlacedItem) => void;
}

export const FurnitureSymbol = React.memo(function FurnitureSymbol({
  item,
  scale,
  unit,
  theme,
  isSelected,
  issueSeverity,
  isFocusedIssue,
  onPointerDown,
}: FurnitureSymbolProps) {
  const preset = getPresetById(item.presetId);
  const svgKind = preset?.svgKind ?? 'custom';

  const w = item.width;
  const d = item.depth;
  const cx = item.x + w / 2;
  const cy = item.y + d / 2;

  const baseStrokeW = Math.max(0.8, 1.25 / scale);
  const detailStrokeW = Math.max(0.6, 1.0 / scale);

  const outlineColor =
    issueSeverity === 'error'
      ? 'var(--status-error)'
      : issueSeverity === 'warning'
        ? 'var(--status-warning)'
        : isSelected
          ? 'var(--accent)'
          : 'var(--item-stroke)';

  const outlineWidth =
    issueSeverity !== null
      ? Math.max(1.4, 2.2 / scale)
      : isSelected
        ? Math.max(1.2, 1.8 / scale)
        : baseStrokeW;

  const isRug = svgKind === 'rug';
  const isPlant = svgKind === 'plant';
  const isDark = theme === 'dark';

  const lightSurface = !isDark && isLightHexColor(item.color);
  const labelColor = isDark
    ? 'var(--text-primary)'
    : lightSurface
      ? '#0F172A'
      : '#F8FAFC';
  const dimColor = isDark
    ? 'var(--text-muted)'
    : lightSurface
      ? '#334155'
      : '#E2E8F0';
  const detailStroke = isDark
    ? 'var(--item-stroke)'
    : lightSurface
      ? '#334155'
      : '#F1F5F9';

  // Screen-space size check so labels never overflow or clutter tiny objects
  const screenW = w * scale;
  const screenH = d * scale;
  const showLabel = isPlant ? screenW >= 72 && screenH >= 52 : screenW >= 44 && screenH >= 24;
  const showDims = !isPlant && screenW >= 66 && screenH >= 42;

  const fontSizeLabel = Math.min(12, Math.max(9.5, screenW / 11)) / scale;
  const fontSizeDims = Math.min(10.5, Math.max(8.5, screenW / 14)) / scale;
  const maxChars = Math.max(4, Math.floor((screenW - 14) / (fontSizeLabel * scale * 0.58)));
  const displayLabel = showLabel ? truncateText(item.label, maxChars) : '';
  const displayDims = showDims ? formatDimensions(w, d, unit) : '';

  // Keep text readable (never upside down at 180 deg)
  const normRot = ((item.rotation % 360) + 360) % 360;
  const flipText = normRot > 90 && normRot <= 270;
  const textCenterY = svgKind === 'bed' ? d * 0.62 : d * 0.5;

  const cornerRadius =
    svgKind === 'coffee-table'
      ? Math.min(4, w * 0.06, d * 0.08)
      : svgKind === 'chair' || svgKind === 'armchair'
        ? Math.min(4, w * 0.06)
        : svgKind === 'rug'
          ? 1
          : 1.5;

  const cursorClass = item.locked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing';

  // Lock badge sizing scaled inversely so it remains a crisp 14px badge on screen
  const lockSize = 14 / scale;
  const lockPad = 4 / scale;

  return (
    <g
      data-item-id={item.id}
      data-svg-kind={svgKind}
      transform={`translate(${cx}, ${cy}) rotate(${item.rotation}) translate(${-w / 2}, ${-d / 2})`}
      className={cursorClass}
      onPointerDown={(e) => onPointerDown(e, item)}
    >
      {/* Base architectural fill (dark mode uses deep slate + tinted overlay) */}
      {isPlant ? (
        <circle
          cx={w / 2}
          cy={d / 2}
          r={Math.min(w, d) / 2}
          fill={isDark ? 'var(--item-fill-neutral)' : item.color}
          fillOpacity={isDark ? 0.92 : 0.86}
        />
      ) : (
        <rect
          x={0}
          y={0}
          width={w}
          height={d}
          rx={cornerRadius}
          fill={isDark ? 'var(--item-fill-neutral)' : item.color}
          fillOpacity={isRug ? (isDark ? 0.45 : 0.68) : isDark ? 0.95 : 0.94}
        />
      )}

      {/* Dark mode subtle color tint overlay so swatch colors stay distinguishable */}
      {isDark && !isPlant && (
        <rect
          x={0}
          y={0}
          width={w}
          height={d}
          rx={cornerRadius}
          fill={item.color}
          fillOpacity={isRug ? 0.14 : 0.22}
          pointerEvents="none"
        />
      )}
      {isDark && isPlant && (
        <circle
          cx={w / 2}
          cy={d / 2}
          r={Math.min(w, d) / 2}
          fill={item.color}
          fillOpacity={0.22}
          pointerEvents="none"
        />
      )}

      {/* Semantic spatial issue translucent tint */}
      {issueSeverity !== null && (
        <rect
          x={0}
          y={0}
          width={w}
          height={d}
          rx={cornerRadius}
          fill={
            issueSeverity === 'error'
              ? 'var(--status-error-soft)'
              : 'var(--status-warning-soft)'
          }
          pointerEvents="none"
        />
      )}

      {/* Bespoke 2D architectural plan symbol */}
      <ArchitecturalDetails
        svgKind={svgKind}
        w={w}
        d={d}
        detailStroke={detailStroke}
        thinStroke={detailStrokeW}
      />

      {/* Crisp outer silhouette border */}
      {isPlant ? (
        <circle
          cx={w / 2}
          cy={d / 2}
          r={Math.min(w, d) / 2}
          fill="none"
          stroke={outlineColor}
          strokeWidth={outlineWidth}
          pointerEvents="none"
        />
      ) : (
        <rect
          x={0}
          y={0}
          width={w}
          height={d}
          rx={cornerRadius}
          fill="none"
          stroke={outlineColor}
          strokeWidth={outlineWidth}
          strokeDasharray={isRug && !issueSeverity && !isSelected ? `${4 / scale} ${3 / scale}` : undefined}
          pointerEvents="none"
        />
      )}

      {/* Focused issue halo when user jumps to a spatial issue */}
      {isFocusedIssue && (
        <rect
          x={-3 / scale}
          y={-3 / scale}
          width={w + 6 / scale}
          height={d + 6 / scale}
          rx={cornerRadius + 2 / scale}
          fill="none"
          stroke={
            issueSeverity === 'warning'
              ? 'var(--status-warning)'
              : 'var(--status-error)'
          }
          strokeWidth={2.5 / scale}
          strokeOpacity={0.75}
          pointerEvents="none"
        />
      )}

      {/* Centered upright label & dimensions */}
      {showLabel && displayLabel && (
        <g
          pointerEvents="none"
          transform={
            flipText ? `rotate(180 ${w / 2} ${textCenterY})` : undefined
          }
        >
          <text
            x={w / 2}
            y={showDims ? textCenterY - fontSizeDims * 0.58 : textCenterY}
            textAnchor="middle"
            dominantBaseline="central"
            fill={labelColor}
            fontSize={fontSizeLabel}
            fontFamily="var(--font-sans)"
            fontWeight={600}
          >
            {displayLabel}
          </text>
          {showDims && (
            <text
              x={w / 2}
              y={textCenterY + fontSizeLabel * 0.68}
              textAnchor="middle"
              dominantBaseline="central"
              fill={dimColor}
              fontSize={fontSizeDims}
              fontFamily="var(--font-mono)"
              fontWeight={400}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {displayDims}
            </text>
          )}
        </g>
      )}

      {/* Padlock indicator badge when item position is locked */}
      {item.locked && screenW >= 26 && screenH >= 24 && (
        <g
          pointerEvents="none"
          transform={`translate(${w - lockSize - lockPad}, ${lockPad})`}
        >
          <rect
            x={0}
            y={0}
            width={lockSize}
            height={lockSize}
            rx={3 / scale}
            fill="var(--bg-panel)"
            fillOpacity={0.92}
            stroke="var(--border-strong)"
            strokeWidth={0.9 / scale}
          />
          <g transform={`scale(${lockSize / 14})`}>
            <rect
              x={4}
              y={6.5}
              width={6}
              height={4.5}
              rx={1}
              fill="none"
              stroke="var(--text-muted)"
              strokeWidth={1.3}
            />
            <path
              d="M 5.3 6.5 V 5 A 1.7 1.7 0 0 1 8.7 5 V 6.5"
              fill="none"
              stroke="var(--text-muted)"
              strokeWidth={1.3}
              strokeLinecap="round"
            />
          </g>
        </g>
      )}
    </g>
  );
});

export interface ClearanceZonesLayerProps {
  items: PlacedItem[];
  selectedItemId: string | null;
  showClearance: boolean;
  issues: SpatialIssue[];
  showIssues: boolean;
  scale: number;
}

/**
 * Layer 4: Renders translucent dashed clearance zones (wardrobe swing,
 * chair pull-out, appliance front access) beneath normal furniture.
 */
export const ClearanceZonesLayer = React.memo(function ClearanceZonesLayer({
  items,
  selectedItemId,
  showClearance,
  issues,
  showIssues,
  scale,
}: ClearanceZonesLayerProps) {
  const blockedClearanceIds = useMemo(() => {
    const set = new Set<string>();
    if (!showIssues) return set;
    for (const issue of issues) {
      if (issue.code === 'CLEARANCE_BLOCKED') {
        const primaryId = issue.itemIds[0];
        if (primaryId) set.add(primaryId);
      }
    }
    return set;
  }, [issues, showIssues]);

  const dash = `${5 / scale} ${3.5 / scale}`;
  const strokeW = Math.max(0.8, 1.2 / scale);

  return (
    <g data-layer="clearance-zones" pointerEvents="none">
      {items.map((item) => {
        if (!showClearance && item.id !== selectedItemId) return null;
        if (!item.clearance) return null;

        const zones = getItemClearancePolygons(item);
        if (zones.length === 0) return null;

        const isBlocked = blockedClearanceIds.has(item.id);
        const fill = isBlocked
          ? 'var(--status-warning-soft)'
          : 'var(--clearance-fill)';
        const stroke = isBlocked
          ? 'var(--status-warning)'
          : 'var(--clearance-stroke)';

        return (
          <g key={item.id} data-clearance-for={item.id}>
            {zones.map((zone) => (
              <polygon
                key={`${item.id}-${zone.side}`}
                points={pointsToAttr(zone.polygon)}
                fill={fill}
                stroke={stroke}
                strokeWidth={strokeW}
                strokeDasharray={dash}
              />
            ))}
          </g>
        );
      })}
    </g>
  );
});
