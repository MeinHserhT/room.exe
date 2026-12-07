'use client';

import React, { useMemo } from 'react';
import {
  getBoundaryPolygon,
  getOpeningGeometry,
  getWallSegments,
  type OpeningGeometry,
  type PointCm,
  type WallSegment,
} from '@/lib/geometry';
import type {
  BoundaryShape,
  DisplayUnit,
  SpatialIssue,
  WallOpening,
  WorkspaceMode,
} from '@/lib/geometry/types';
import { formatWallLength } from '@/lib/units';

export const WALL_THICKNESS_CM = 10;

function pointsToSvgAttr(pts: PointCm[]): string {
  return pts.map((p) => `${p.x},${p.y}`).join(' ');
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
  return pointsToSvgAttr([p1, p2, p3, p4]);
}

export interface RoomFloorLayerProps {
  boundary: BoundaryShape;
  mode: WorkspaceMode;
  showGrid: boolean;
  gridPatternId: string;
}

/**
 * Layer 2: Renders the exterior architectural wall thickness band and the
 * interior floor polygon (with optional faint blueprint grid).
 */
export const RoomFloorLayer = React.memo(function RoomFloorLayer({
  boundary,
  mode,
  showGrid,
  gridPatternId,
}: RoomFloorLayerProps) {
  const polyPoints = useMemo(
    () => pointsToSvgAttr(getBoundaryPolygon(boundary)),
    [boundary],
  );

  const floorFill =
    mode === 'desk' ? 'var(--canvas-desk-surface)' : 'var(--canvas-floor)';

  return (
    <g data-layer="room-floor" pointerEvents="none">
      {mode === 'room' ? (
        <>
          {/* Outer mitered wall band strictly outside interior coordinates */}
          <polygon
            points={polyPoints}
            fill="none"
            stroke="var(--canvas-wall)"
            strokeWidth={WALL_THICKNESS_CM * 2}
            strokeLinejoin="miter"
            strokeMiterlimit={4}
          />
          <polygon points={polyPoints} fill={floorFill} />
        </>
      ) : (
        <polygon
          points={polyPoints}
          fill={floorFill}
          stroke="var(--canvas-wall)"
          strokeWidth={2}
          strokeLinejoin="round"
        />
      )}

      {showGrid && (
        <polygon
          points={polyPoints}
          fill={`url(#${gridPatternId})`}
          opacity={0.6}
        />
      )}
    </g>
  );
});

interface OpeningGraphicProps {
  geom: OpeningGeometry;
  scale: number;
  isSelected: boolean;
  isBlocked: boolean;
  isFocusedIssue: boolean;
  onOpeningPointerDown: (
    e: React.PointerEvent<SVGGElement>,
    opening: WallOpening,
  ) => void;
}

const OpeningGraphic = React.memo(function OpeningGraphic({
  geom,
  scale,
  isSelected,
  isBlocked,
  isFocusedIssue,
  onOpeningPointerDown,
}: OpeningGraphicProps) {
  const { opening, start, end, inwardNormal, doorArc } = geom;
  const ox = -inwardNormal.x;
  const oy = -inwardNormal.y;
  const strokeThin = Math.max(0.8, 1.35 / scale);
  const strokeMed = Math.max(1.2, 2.2 / scale);
  const hitWidth = Math.max(12, 18 / scale);

  const primaryStroke = isBlocked
    ? 'var(--status-error)'
    : isSelected
      ? 'var(--accent)'
      : 'var(--canvas-wall)';

  const cursorClass =
    geom.wallSegment.orientation === 'horizontal'
      ? 'cursor-ew-resize'
      : 'cursor-ns-resize';

  if (opening.kind === 'door' && doorArc) {
    const maskPoints = buildWallMaskQuad(
      start,
      end,
      inwardNormal,
      1.2,
      WALL_THICKNESS_CM + 1.2,
    );

    const sectorFill = isBlocked
      ? 'var(--status-error-soft)'
      : isSelected
        ? 'var(--accent-soft)'
        : 'transparent';

    const arcStroke = isBlocked
      ? 'var(--status-error)'
      : isSelected
        ? 'var(--accent)'
        : 'var(--canvas-wall)';

    const arcOpacity = isBlocked || isSelected ? 0.95 : 0.55;
    const dashLen = Math.max(3, 5 / scale);
    const dashGap = Math.max(2.2, 3.5 / scale);

    return (
      <g
        data-opening-id={opening.id}
        data-opening-kind="door"
        className={cursorClass}
        onPointerDown={(e) => onOpeningPointerDown(e, opening)}
      >
        {/* Clean architectural break through wall thickness */}
        <polygon points={maskPoints} fill="var(--canvas-floor)" />

        {/* Wall jamb end caps */}
        <line
          x1={start.x}
          y1={start.y}
          x2={start.x + ox * WALL_THICKNESS_CM}
          y2={start.y + oy * WALL_THICKNESS_CM}
          stroke={primaryStroke}
          strokeWidth={strokeThin}
        />
        <line
          x1={end.x}
          y1={end.y}
          x2={end.x + ox * WALL_THICKNESS_CM}
          y2={end.y + oy * WALL_THICKNESS_CM}
          stroke={primaryStroke}
          strokeWidth={strokeThin}
        />

        {/* Subtle sill threshold line */}
        <line
          x1={start.x}
          y1={start.y}
          x2={end.x}
          y2={end.y}
          stroke={primaryStroke}
          strokeWidth={Math.max(0.5, 0.9 / scale)}
          strokeOpacity={0.3}
          strokeDasharray={`${dashLen} ${dashGap}`}
        />

        {/* Swing clearance sector tint */}
        <path
          d={doorArc.sectorPath}
          fill={sectorFill}
          pointerEvents="none"
        />

        {/* Focused issue halo on swing sector */}
        {isFocusedIssue && (
          <path
            d={doorArc.sectorPath}
            fill="none"
            stroke="var(--status-error)"
            strokeWidth={Math.max(2, 3 / scale)}
            strokeOpacity={0.55}
            pointerEvents="none"
          />
        )}

        {/* Dashed quarter-circle door swing arc */}
        <path
          d={doorArc.arcPath}
          fill="none"
          stroke={arcStroke}
          strokeWidth={isBlocked || isSelected ? Math.max(1.2, 1.8 / scale) : strokeThin}
          strokeOpacity={arcOpacity}
          strokeDasharray={`${dashLen} ${dashGap}`}
          pointerEvents="none"
        />

        {/* Door leaf */}
        <line
          x1={doorArc.hinge.x}
          y1={doorArc.hinge.y}
          x2={doorArc.latchOpen.x}
          y2={doorArc.latchOpen.y}
          stroke={primaryStroke}
          strokeWidth={Math.max(2.4, 3.2 / scale)}
          strokeLinecap="round"
        />

        {/* Hinge pin */}
        <circle
          cx={doorArc.hinge.x}
          cy={doorArc.hinge.y}
          r={Math.max(1.8, 2.8 / scale)}
          fill="var(--canvas-floor)"
          stroke={primaryStroke}
          strokeWidth={strokeThin}
        />

        {/* Wide invisible hit target along wall opening for smooth dragging */}
        <line
          x1={start.x + ox * (WALL_THICKNESS_CM / 2)}
          y1={start.y + oy * (WALL_THICKNESS_CM / 2)}
          x2={end.x + ox * (WALL_THICKNESS_CM / 2)}
          y2={end.y + oy * (WALL_THICKNESS_CM / 2)}
          stroke="transparent"
          strokeWidth={hitWidth}
        />

        {isSelected && (
          <>
            <circle
              cx={start.x + ox * (WALL_THICKNESS_CM / 2)}
              cy={start.y + oy * (WALL_THICKNESS_CM / 2)}
              r={Math.max(2.5, 4 / scale)}
              fill="var(--bg-panel)"
              stroke="var(--accent)"
              strokeWidth={strokeThin}
            />
            <circle
              cx={end.x + ox * (WALL_THICKNESS_CM / 2)}
              cy={end.y + oy * (WALL_THICKNESS_CM / 2)}
              r={Math.max(2.5, 4 / scale)}
              fill="var(--bg-panel)"
              stroke="var(--accent)"
              strokeWidth={strokeThin}
            />
          </>
        )}
      </g>
    );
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

    return (
      <g
        data-opening-id={opening.id}
        data-opening-kind="window"
        className={cursorClass}
        onPointerDown={(e) => onOpeningPointerDown(e, opening)}
      >
        {/* Break outer wall with crisp sill fill */}
        <polygon
          points={maskPoints}
          fill={isSelected ? 'var(--accent-soft)' : 'var(--canvas-floor)'}
        />

        {/* Outer and inner window sill boundaries */}
        <line
          x1={start.x}
          y1={start.y}
          x2={end.x}
          y2={end.y}
          stroke={primaryStroke}
          strokeWidth={strokeThin}
        />
        <line
          x1={start.x + ox * WALL_THICKNESS_CM}
          y1={start.y + oy * WALL_THICKNESS_CM}
          x2={end.x + ox * WALL_THICKNESS_CM}
          y2={end.y + oy * WALL_THICKNESS_CM}
          stroke={primaryStroke}
          strokeWidth={strokeThin}
        />

        {/* Double-pane glazing lines */}
        <line
          x1={start.x + ox * pane1}
          y1={start.y + oy * pane1}
          x2={end.x + ox * pane1}
          y2={end.y + oy * pane1}
          stroke={primaryStroke}
          strokeWidth={Math.max(0.7, 1.15 / scale)}
        />
        <line
          x1={start.x + ox * pane2}
          y1={start.y + oy * pane2}
          x2={end.x + ox * pane2}
          y2={end.y + oy * pane2}
          stroke={primaryStroke}
          strokeWidth={Math.max(0.7, 1.15 / scale)}
        />

        {/* Jamb caps */}
        <line
          x1={start.x}
          y1={start.y}
          x2={start.x + ox * WALL_THICKNESS_CM}
          y2={start.y + oy * WALL_THICKNESS_CM}
          stroke={primaryStroke}
          strokeWidth={strokeMed}
        />
        <line
          x1={end.x}
          y1={end.y}
          x2={end.x + ox * WALL_THICKNESS_CM}
          y2={end.y + oy * WALL_THICKNESS_CM}
          stroke={primaryStroke}
          strokeWidth={strokeMed}
        />

        {/* Invisible hit target */}
        <line
          x1={start.x + ox * (WALL_THICKNESS_CM / 2)}
          y1={start.y + oy * (WALL_THICKNESS_CM / 2)}
          x2={end.x + ox * (WALL_THICKNESS_CM / 2)}
          y2={end.y + oy * (WALL_THICKNESS_CM / 2)}
          stroke="transparent"
          strokeWidth={hitWidth}
        />

        {isSelected && (
          <>
            <circle
              cx={start.x + ox * (WALL_THICKNESS_CM / 2)}
              cy={start.y + oy * (WALL_THICKNESS_CM / 2)}
              r={Math.max(2.5, 4 / scale)}
              fill="var(--bg-panel)"
              stroke="var(--accent)"
              strokeWidth={strokeThin}
            />
            <circle
              cx={end.x + ox * (WALL_THICKNESS_CM / 2)}
              cy={end.y + oy * (WALL_THICKNESS_CM / 2)}
              r={Math.max(2.5, 4 / scale)}
              fill="var(--bg-panel)"
              stroke="var(--accent)"
              strokeWidth={strokeThin}
            />
          </>
        )}
      </g>
    );
  }

  // Electrical outlet symbol mounted flush on the inner wall face
  const midX = (start.x + end.x) / 2;
  const midY = (start.y + end.y) / 2;
  const r = Math.max(4.5, 6.5 / scale);
  const angleDeg = (Math.atan2(inwardNormal.y, inwardNormal.x) * 180) / Math.PI;
  const socketX = midX + inwardNormal.x * (r * 0.9);
  const socketY = midY + inwardNormal.y * (r * 0.9);
  const outletStroke = isSelected ? 'var(--accent)' : 'var(--canvas-wall)';

  return (
    <g
      data-opening-id={opening.id}
      data-opening-kind="outlet"
      className={cursorClass}
      onPointerDown={(e) => onOpeningPointerDown(e, opening)}
    >
      <g transform={`translate(${socketX}, ${socketY}) rotate(${angleDeg})`}>
        {/* Stem connecting to wall face */}
        <line
          x1={-r * 0.9}
          y1={0}
          x2={-r * 0.35}
          y2={0}
          stroke={outletStroke}
          strokeWidth={strokeThin}
        />
        {/* Socket body circle */}
        <circle
          cx={0}
          cy={0}
          r={r * 0.72}
          fill={isSelected ? 'var(--accent-soft)' : 'var(--canvas-floor)'}
          stroke={outletStroke}
          strokeWidth={strokeThin}
        />
        {/* Twin parallel electrical prongs pointing inward (+x in rotated frame) */}
        <line
          x1={r * 0.12}
          y1={-r * 0.28}
          x2={r * 0.95}
          y2={-r * 0.28}
          stroke={outletStroke}
          strokeWidth={strokeThin}
          strokeLinecap="round"
        />
        <line
          x1={r * 0.12}
          y1={r * 0.28}
          x2={r * 0.95}
          y2={r * 0.28}
          stroke={outletStroke}
          strokeWidth={strokeThin}
          strokeLinecap="round"
        />
        {/* Generous touch/pointer hit target */}
        <circle cx={0} cy={0} r={Math.max(12, 16 / scale)} fill="transparent" />
      </g>
    </g>
  );
});

interface WallDimensionCalloutProps {
  segment: WallSegment;
  unit: DisplayUnit;
  scale: number;
  mode: WorkspaceMode;
}

const WallDimensionCallout = React.memo(function WallDimensionCallout({
  segment,
  unit,
  scale,
  mode,
}: WallDimensionCalloutProps) {
  if (segment.length < 10) return null;

  const ox = -segment.inwardNormal.x;
  const oy = -segment.inwardNormal.y;

  const baseWallOffset = mode === 'room' ? WALL_THICKNESS_CM : 2;
  const dimDist = baseWallOffset + Math.max(14, 24 / scale);
  const extStartOffset = baseWallOffset + Math.max(3, 5 / scale);
  const extOvershoot = Math.max(3, 5 / scale);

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
  const fontSize = 11.5 / scale;
  const padX = 5 / scale;
  const padY = 2.5 / scale;
  const pillW = Math.max(32 / scale, label.length * 6.8 / scale + padX * 2);
  const pillH = fontSize + padY * 2;

  const strokeW = 1 / scale;
  const tickHalf = 3.5 / scale;
  const isVertical = segment.orientation === 'vertical';

  return (
    <g pointerEvents="none" data-wall-dim={segment.side}>
      {/* Extension lines */}
      <line
        x1={segment.start.x + ox * extStartOffset}
        y1={segment.start.y + oy * extStartOffset}
        x2={segment.start.x + ox * (dimDist + extOvershoot)}
        y2={segment.start.y + oy * (dimDist + extOvershoot)}
        stroke="var(--measure-line)"
        strokeWidth={strokeW}
        strokeOpacity={0.55}
      />
      <line
        x1={segment.end.x + ox * extStartOffset}
        y1={segment.end.y + oy * extStartOffset}
        x2={segment.end.x + ox * (dimDist + extOvershoot)}
        y2={segment.end.y + oy * (dimDist + extOvershoot)}
        stroke="var(--measure-line)"
        strokeWidth={strokeW}
        strokeOpacity={0.55}
      />

      {/* Main dimension line */}
      <line
        x1={p1.x}
        y1={p1.y}
        x2={p2.x}
        y2={p2.y}
        stroke="var(--measure-line)"
        strokeWidth={strokeW}
        strokeOpacity={0.75}
      />

      {/* 45-degree architectural end ticks */}
      <line
        x1={p1.x - tickHalf}
        y1={p1.y + tickHalf}
        x2={p1.x + tickHalf}
        y2={p1.y - tickHalf}
        stroke="var(--measure-line)"
        strokeWidth={1.3 / scale}
      />
      <line
        x1={p2.x - tickHalf}
        y1={p2.y + tickHalf}
        x2={p2.x + tickHalf}
        y2={p2.y - tickHalf}
        stroke="var(--measure-line)"
        strokeWidth={1.3 / scale}
      />

      {/* Dimension label pill */}
      <g
        transform={
          isVertical
            ? `translate(${midX}, ${midY}) rotate(-90)`
            : `translate(${midX}, ${midY})`
        }
      >
        <rect
          x={-pillW / 2}
          y={-pillH / 2}
          width={pillW}
          height={pillH}
          rx={3 / scale}
          fill="var(--bg-canvas)"
        />
        <text
          x={0}
          y={0}
          textAnchor="middle"
          dominantBaseline="central"
          fill="var(--text-muted)"
          fontSize={fontSize}
          fontFamily="var(--font-mono)"
          fontWeight={500}
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {label}
        </text>
      </g>
    </g>
  );
});

export interface RoomWallLayerProps {
  boundary: BoundaryShape;
  openings: WallOpening[];
  mode: WorkspaceMode;
  unit: DisplayUnit;
  scale: number;
  selectedOpeningId: string | null;
  issues: SpatialIssue[];
  showIssues: boolean;
  focusedIssueId: string | null;
  onOpeningPointerDown: (
    e: React.PointerEvent<SVGGElement>,
    opening: WallOpening,
  ) => void;
}

/**
 * Layer 6: Renders crisp interior wall outlines, interactive wall openings
 * (doors with swing arcs, double-pane windows, electrical outlets), and outer
 * architectural wall dimension callouts.
 */
export const RoomWallLayer = React.memo(function RoomWallLayer({
  boundary,
  openings,
  mode,
  unit,
  scale,
  selectedOpeningId,
  issues,
  showIssues,
  focusedIssueId,
  onOpeningPointerDown,
}: RoomWallLayerProps) {
  const polyPoints = useMemo(
    () => pointsToSvgAttr(getBoundaryPolygon(boundary)),
    [boundary],
  );
  const wallSegments = useMemo(() => getWallSegments(boundary), [boundary]);

  const openingGeometries = useMemo(() => {
    const result: OpeningGeometry[] = [];
    for (const op of openings) {
      const geom = getOpeningGeometry(op, boundary);
      if (geom) result.push(geom);
    }
    return result;
  }, [openings, boundary]);

  const blockedOpeningIds = useMemo(() => {
    const set = new Set<string>();
    if (!showIssues) return set;
    for (const issue of issues) {
      if (issue.code === 'DOOR_SWING_BLOCKED' && issue.openingId) {
        set.add(issue.openingId);
      }
    }
    return set;
  }, [issues, showIssues]);

  const focusedOpeningId = useMemo(() => {
    if (!focusedIssueId) return null;
    const match = issues.find((i) => i.id === focusedIssueId);
    return match?.openingId ?? null;
  }, [issues, focusedIssueId]);

  const interiorStrokeW = Math.max(1, 1.6 / scale);

  return (
    <g data-layer="room-walls">
      {/* Crisp interior boundary outline */}
      <polygon
        points={polyPoints}
        fill="none"
        stroke="var(--canvas-wall)"
        strokeWidth={interiorStrokeW}
        strokeLinejoin="miter"
        pointerEvents="none"
      />

      {/* Interactive wall openings (doors, windows, outlets) */}
      {mode === 'room' &&
        openingGeometries.map((geom) => (
          <OpeningGraphic
            key={geom.opening.id}
            geom={geom}
            scale={scale}
            isSelected={selectedOpeningId === geom.opening.id}
            isBlocked={blockedOpeningIds.has(geom.opening.id)}
            isFocusedIssue={focusedOpeningId === geom.opening.id}
            onOpeningPointerDown={onOpeningPointerDown}
          />
        ))}

      {/* Exterior architectural wall dimension callouts */}
      {wallSegments.map((seg) => (
        <WallDimensionCallout
          key={seg.side}
          segment={seg}
          unit={unit}
          scale={scale}
          mode={mode}
        />
      ))}
    </g>
  );
});

export interface RoomShellLayerProps
  extends RoomFloorLayerProps,
    Omit<RoomWallLayerProps, 'boundary' | 'mode'> {}

/**
 * Combined convenience wrapper exporting both floor and walls when rendered
 * together (FloorCanvas renders RoomFloorLayer and RoomWallLayer separately to
 * sandwich furniture layers cleanly in between).
 */
export function RoomShellLayer(props: RoomShellLayerProps) {
  return (
    <>
      <RoomFloorLayer
        boundary={props.boundary}
        mode={props.mode}
        showGrid={props.showGrid}
        gridPatternId={props.gridPatternId}
      />
      <RoomWallLayer
        boundary={props.boundary}
        openings={props.openings}
        mode={props.mode}
        unit={props.unit}
        scale={props.scale}
        selectedOpeningId={props.selectedOpeningId}
        issues={props.issues}
        showIssues={props.showIssues}
        focusedIssueId={props.focusedIssueId}
        onOpeningPointerDown={props.onOpeningPointerDown}
      />
    </>
  );
}
