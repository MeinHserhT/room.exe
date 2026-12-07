'use client';

import React from 'react';
import type { MeasurementRay, SnapGuideLine } from '@/lib/geometry';
import type { DisplayUnit, WorkspaceMode } from '@/lib/geometry/types';
import { formatLength } from '@/lib/units';

export interface MeasurementGuidesProps {
  snapGuides: SnapGuideLine[];
  measurementRays: MeasurementRay[];
  showMeasurements: boolean;
  showIssues: boolean;
  mode: WorkspaceMode;
  unit: DisplayUnit;
  scale: number;
}

const MIN_DISPLAY_RAY_CM = 0.5;
const NARROW_WALKWAY_MIN_CM = 5;
const NARROW_WALKWAY_MAX_CM = 60;

/**
 * Layer 7: Renders Cobalt smart-alignment snap guide lines during drag and
 * live 4-direction architectural measurement rays with compact numeric pills.
 */
export const MeasurementGuides = React.memo(function MeasurementGuides({
  snapGuides,
  measurementRays,
  showMeasurements,
  showIssues,
  mode,
  unit,
  scale,
}: MeasurementGuidesProps) {
  const guideStrokeW = 1.4 / scale;
  const guideDash = `${5 / scale} ${3 / scale}`;
  const dotR = 2.6 / scale;

  const rayStrokeW = 1.15 / scale;
  const rayTickHalf = 4.2 / scale;
  const fontSize = 11 / scale;
  const padX = 5 / scale;
  const padY = 2.5 / scale;
  const pillRadius = 4 / scale;

  return (
    <g data-layer="measurement-guides" pointerEvents="none">
      {/* Live smart snap guide lines (Cobalt dashed) */}
      {snapGuides.map((guide, idx) => {
        const isVert = guide.orientation === 'vertical';
        const x1 = isVert ? guide.pos : guide.from;
        const y1 = isVert ? guide.from : guide.pos;
        const x2 = isVert ? guide.pos : guide.to;
        const y2 = isVert ? guide.to : guide.pos;

        return (
          <g key={`snap-${guide.orientation}-${guide.kind}-${idx}`}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="var(--snap-guide)"
              strokeWidth={guideStrokeW}
              strokeDasharray={guideDash}
            />
            <circle cx={x1} cy={y1} r={dotR} fill="var(--snap-guide)" />
            <circle cx={x2} cy={y2} r={dotR} fill="var(--snap-guide)" />
          </g>
        );
      })}

      {/* 4-direction distance measurement rays for selected / dragged item */}
      {showMeasurements &&
        measurementRays.map((ray) => {
          if (ray.distanceCm < MIN_DISPLAY_RAY_CM) return null;

          const isVertical = ray.direction === 'top' || ray.direction === 'bottom';
          const isNarrow =
            showIssues &&
            mode === 'room' &&
            ray.distanceCm >= NARROW_WALKWAY_MIN_CM &&
            ray.distanceCm < NARROW_WALKWAY_MAX_CM;

          const lineColor = isNarrow
            ? 'var(--status-warning)'
            : 'var(--measure-line)';
          const textColor = isNarrow
            ? 'var(--status-warning-text)'
            : 'var(--text-primary)';
          const borderColor = isNarrow
            ? 'var(--status-warning)'
            : 'var(--border-strong)';

          const midX = (ray.from.x + ray.to.x) / 2;
          const midY = (ray.from.y + ray.to.y) / 2;
          const label = formatLength(ray.distanceCm, unit);
          const pillW = Math.max(30 / scale, (label.length * 6.5) / scale + padX * 2);
          const pillH = fontSize + padY * 2;

          // Only show pill if there's enough visual distance or offset slightly
          const screenDist = Math.hypot(
            (ray.to.x - ray.from.x) * scale,
            (ray.to.y - ray.from.y) * scale,
          );
          const showPill = screenDist >= 18;

          return (
            <g key={`ray-${ray.direction}`}>
              {/* Main distance ray line */}
              <line
                x1={ray.from.x}
                y1={ray.from.y}
                x2={ray.to.x}
                y2={ray.to.y}
                stroke={lineColor}
                strokeWidth={rayStrokeW}
                strokeDasharray={`${3.5 / scale} ${2.5 / scale}`}
              />

              {/* Crisp perpendicular architectural end-ticks */}
              {isVertical ? (
                <>
                  <line
                    x1={ray.from.x - rayTickHalf}
                    y1={ray.from.y}
                    x2={ray.from.x + rayTickHalf}
                    y2={ray.from.y}
                    stroke={lineColor}
                    strokeWidth={rayStrokeW}
                  />
                  <line
                    x1={ray.to.x - rayTickHalf}
                    y1={ray.to.y}
                    x2={ray.to.x + rayTickHalf}
                    y2={ray.to.y}
                    stroke={lineColor}
                    strokeWidth={rayStrokeW}
                  />
                </>
              ) : (
                <>
                  <line
                    x1={ray.from.x}
                    y1={ray.from.y - rayTickHalf}
                    x2={ray.from.x}
                    y2={ray.from.y + rayTickHalf}
                    stroke={lineColor}
                    strokeWidth={rayStrokeW}
                  />
                  <line
                    x1={ray.to.x}
                    y1={ray.to.y - rayTickHalf}
                    x2={ray.to.x}
                    y2={ray.to.y + rayTickHalf}
                    stroke={lineColor}
                    strokeWidth={rayStrokeW}
                  />
                </>
              )}

              {/* Compact JetBrains Mono numeric readout pill */}
              {showPill && (
                <g transform={`translate(${midX}, ${midY})`}>
                  <rect
                    x={-pillW / 2}
                    y={-pillH / 2}
                    width={pillW}
                    height={pillH}
                    rx={pillRadius}
                    fill="var(--bg-panel)"
                    stroke={borderColor}
                    strokeWidth={0.9 / scale}
                  />
                  <text
                    x={0}
                    y={0}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={textColor}
                    fontSize={fontSize}
                    fontFamily="var(--font-mono)"
                    fontWeight={500}
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {label}
                  </text>
                </g>
              )}
            </g>
          );
        })}
    </g>
  );
});
