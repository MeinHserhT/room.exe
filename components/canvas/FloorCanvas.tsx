'use client';

import React, { useCallback, useEffect, useId, useMemo, useRef } from 'react';
import {
  computeMeasurementRays,
  getItemCenter,
  getOpeningGeometry,
} from '@/lib/geometry';
import type {
  IssueSeverity,
  PlacedItem,
  SpatialIssue,
} from '@/lib/geometry/types';
import { t } from '@/lib/i18n';
import {
  BASE_PX_PER_CM,
  useCanvasInteractions,
  type ResizeHandleId,
} from '@/hooks/useCanvasInteractions';
import { getActiveVariant, useLayoutStore } from '@/store/useLayoutStore';
import { useUiStore } from '@/store/useUiStore';
import { CanvasControls } from './CanvasControls';
import { ClearanceZonesLayer, FurnitureSymbol } from './FurnitureSymbol';
import { MeasurementGuides } from './MeasurementGuides';
import { RoomFloorLayer, RoomWallLayer } from './RoomShellLayer';

export interface FloorCanvasProps {
  issues: SpatialIssue[];
  svgRef?: React.RefObject<SVGSVGElement | null>;
  onJumpToIssue?: (issue: SpatialIssue) => void;
}

const HANDLE_BASE_ANGLE: Record<ResizeHandleId, number> = {
  n: 0,
  ne: 45,
  e: 90,
  se: 135,
  s: 180,
  sw: 225,
  w: 270,
  nw: 315,
};

function getRotatedResizeCursor(
  handle: ResizeHandleId,
  rotationDeg: number,
): React.CSSProperties['cursor'] {
  const angle = (((HANDLE_BASE_ANGLE[handle] + rotationDeg) % 180) + 180) % 180;
  if (angle < 22.5 || angle >= 157.5) return 'ns-resize';
  if (angle < 67.5) return 'nesw-resize';
  if (angle < 112.5) return 'ew-resize';
  return 'nwse-resize';
}

interface SelectionOverlayProps {
  item: PlacedItem;
  scale: number;
  rotatingAngle: number | null;
  onResizePointerDown: (
    e: React.PointerEvent<SVGElement>,
    item: PlacedItem,
    handle: ResizeHandleId,
  ) => void;
  onRotatePointerDown: (
    e: React.PointerEvent<SVGElement>,
    item: PlacedItem,
  ) => void;
}

/**
 * Layer 8: Crisp Cobalt selection frame, 4 corner + 4 edge resize handles,
 * and top rotation knob rendered strictly above all walls and furniture.
 */
const SelectionOverlay = React.memo(function SelectionOverlay({
  item,
  scale,
  rotatingAngle,
  onResizePointerDown,
  onRotatePointerDown,
}: SelectionOverlayProps) {
  const w = item.width;
  const d = item.depth;
  const cx = item.x + w / 2;
  const cy = item.y + d / 2;

  const strokeW = 1.75 / scale;
  const cornerSize = 9 / scale;
  const cornerHit = 22 / scale;
  const edgeLong = 14 / scale;
  const edgeShort = 5 / scale;
  const edgeHit = 18 / scale;

  const rotateStemLen = 22 / scale;
  const rotateKnobR = 6 / scale;
  const rotateHitR = 16 / scale;

  const showHorizontalEdges = w * scale >= 52;
  const showVerticalEdges = d * scale >= 52;

  const corners: Array<{ id: ResizeHandleId; x: number; y: number }> = [
    { id: 'nw', x: -w / 2, y: -d / 2 },
    { id: 'ne', x: w / 2, y: -d / 2 },
    { id: 'se', x: w / 2, y: d / 2 },
    { id: 'sw', x: -w / 2, y: d / 2 },
  ];

  const edges: Array<{
    id: ResizeHandleId;
    x: number;
    y: number;
    rw: number;
    rh: number;
    show: boolean;
  }> = [
    {
      id: 'n',
      x: 0,
      y: -d / 2,
      rw: edgeLong,
      rh: edgeShort,
      show: showHorizontalEdges,
    },
    {
      id: 's',
      x: 0,
      y: d / 2,
      rw: edgeLong,
      rh: edgeShort,
      show: showHorizontalEdges,
    },
    {
      id: 'w',
      x: -w / 2,
      y: 0,
      rw: edgeShort,
      rh: edgeLong,
      show: showVerticalEdges,
    },
    {
      id: 'e',
      x: w / 2,
      y: 0,
      rw: edgeShort,
      rh: edgeLong,
      show: showVerticalEdges,
    },
  ];

  const anglePillFont = 11 / scale;
  const anglePillW = 36 / scale;
  const anglePillH = 18 / scale;

  return (
    <g
      data-layer="selection-handles"
      transform={`translate(${cx}, ${cy}) rotate(${item.rotation})`}
    >
      {/* Crisp selection outline */}
      <rect
        x={-w / 2}
        y={-d / 2}
        width={w}
        height={d}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={strokeW}
        strokeDasharray={item.locked ? `${5 / scale} ${3 / scale}` : undefined}
        pointerEvents="none"
      />

      {!item.locked && (
        <>
          {/* Rotation stem and top knob */}
          <line
            x1={0}
            y1={-d / 2}
            x2={0}
            y2={-d / 2 - rotateStemLen}
            stroke="var(--accent)"
            strokeWidth={1.3 / scale}
            pointerEvents="none"
          />

          <g
            transform={`translate(0, ${-d / 2 - rotateStemLen})`}
            style={{ cursor: rotatingAngle !== null ? 'grabbing' : 'grab' }}
            onPointerDown={(e) => onRotatePointerDown(e, item)}
          >
            <circle cx={0} cy={0} r={rotateHitR} fill="transparent" />
            <circle
              cx={0}
              cy={0}
              r={rotateKnobR}
              fill="var(--bg-panel)"
              stroke="var(--accent)"
              strokeWidth={strokeW}
            />
            <circle cx={0} cy={0} r={2 / scale} fill="var(--accent)" />

            {/* Live angle readout badge while rotating */}
            {rotatingAngle !== null && (
              <g
                pointerEvents="none"
                transform={`rotate(${-item.rotation}) translate(${rotateKnobR + anglePillW / 2 + 6 / scale}, 0)`}
              >
                <rect
                  x={-anglePillW / 2}
                  y={-anglePillH / 2}
                  width={anglePillW}
                  height={anglePillH}
                  rx={4 / scale}
                  fill="var(--bg-panel)"
                  stroke="var(--accent)"
                  strokeWidth={1 / scale}
                />
                <text
                  x={0}
                  y={0}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="var(--accent)"
                  fontSize={anglePillFont}
                  fontFamily="var(--font-mono)"
                  fontWeight={600}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {rotatingAngle}°
                </text>
              </g>
            )}
          </g>

          {/* Edge midpoint resize handles */}
          {edges.map(
            (edge) =>
              edge.show && (
                <g
                  key={edge.id}
                  transform={`translate(${edge.x}, ${edge.y})`}
                  style={{
                    cursor: getRotatedResizeCursor(edge.id, item.rotation),
                  }}
                  onPointerDown={(e) => onResizePointerDown(e, item, edge.id)}
                >
                  <rect
                    x={-edgeHit / 2}
                    y={-edgeHit / 2}
                    width={edgeHit}
                    height={edgeHit}
                    fill="transparent"
                  />
                  <rect
                    x={-edge.rw / 2}
                    y={-edge.rh / 2}
                    width={edge.rw}
                    height={edge.rh}
                    rx={2 / scale}
                    fill="var(--bg-panel)"
                    stroke="var(--accent)"
                    strokeWidth={1.4 / scale}
                  />
                </g>
              ),
          )}

          {/* 4 corner resize handles */}
          {corners.map((corner) => (
            <g
              key={corner.id}
              transform={`translate(${corner.x}, ${corner.y})`}
              style={{
                cursor: getRotatedResizeCursor(corner.id, item.rotation),
              }}
              onPointerDown={(e) => onResizePointerDown(e, item, corner.id)}
            >
              <rect
                x={-cornerHit / 2}
                y={-cornerHit / 2}
                width={cornerHit}
                height={cornerHit}
                fill="transparent"
              />
              <rect
                x={-cornerSize / 2}
                y={-cornerSize / 2}
                width={cornerSize}
                height={cornerSize}
                rx={2 / scale}
                fill="var(--bg-panel)"
                stroke="var(--accent)"
                strokeWidth={strokeW}
              />
            </g>
          ))}
        </>
      )}
    </g>
  );
});

export function FloorCanvas({
  issues,
  svgRef,
  onJumpToIssue,
}: FloorCanvasProps) {
  const localSvgRef = useRef<SVGSVGElement | null>(null);
  const rawUid = useId();
  const safeUid = rawUid.replace(/[^a-zA-Z0-9_-]/g, '');
  const outerGridId = `room-grid-outer-${safeUid}`;
  const floorGridId = `room-grid-floor-${safeUid}`;

  const setCombinedSvgRef = useCallback(
    (node: SVGSVGElement | null) => {
      localSvgRef.current = node;
      if (svgRef) {
        svgRef.current = node;
      }
    },
    [svgRef],
  );

  const project = useLayoutStore((s) => s.project);
  const activeVariant = useMemo(
    () => getActiveVariant({ project }),
    [project],
  );

  const selectedItemId = useUiStore((s) => s.selectedItemId);
  const selectedOpeningId = useUiStore((s) => s.selectedOpeningId);
  const zoom = useUiStore((s) => s.zoom);
  const pan = useUiStore((s) => s.pan);
  const showGrid = useUiStore((s) => s.showGrid);
  const showClearance = useUiStore((s) => s.showClearance);
  const showMeasurements = useUiStore((s) => s.showMeasurements);
  const showIssues = useUiStore((s) => s.showIssues);
  const locale = useUiStore((s) => s.locale);
  const theme = useUiStore((s) => s.theme);
  const focusedIssueId = useUiStore((s) => s.focusedIssueId);

  const copy = t(locale);
  const scale = zoom * BASE_PX_PER_CM;

  const {
    interactionKind,
    snapGuides,
    isSpacePressed,
    isAltDragging,
    isDragOverPreset,
    rotatingAngle,
    fitToScreen,
    zoomByStep,
    resetZoomTo100,
    focusWorldPoint,
    handleCanvasPointerDown,
    handleItemPointerDown,
    handleResizePointerDown,
    handleRotatePointerDown,
    handleOpeningPointerDown,
    handleDragOver,
    handleDragLeave,
    handleDrop,
  } = useCanvasInteractions({ svgRef: localSvgRef });

  // Split items cleanly into Layer 3 (nonBlocking rugs) and Layer 5 (blocking furniture)
  const { nonBlockingItems, blockingItems } = useMemo(() => {
    const rugs: PlacedItem[] = [];
    const furniture: PlacedItem[] = [];
    for (const item of activeVariant.items) {
      if (item.nonBlocking) rugs.push(item);
      else furniture.push(item);
    }
    return { nonBlockingItems: rugs, blockingItems: furniture };
  }, [activeVariant.items]);

  const selectedItem = useMemo(() => {
    if (!selectedItemId) return null;
    return activeVariant.items.find((it) => it.id === selectedItemId) ?? null;
  }, [activeVariant.items, selectedItemId]);

  // Highest spatial issue severity per item (error takes precedence over warning)
  const itemSeverityMap = useMemo(() => {
    const map = new Map<string, IssueSeverity>();
    if (!showIssues) return map;
    for (const issue of issues) {
      for (const itemId of issue.itemIds) {
        const existing = map.get(itemId);
        if (existing !== 'error') {
          map.set(itemId, issue.severity);
        }
      }
    }
    return map;
  }, [issues, showIssues]);

  const focusedIssueItemIds = useMemo(() => {
    const set = new Set<string>();
    if (!focusedIssueId) return set;
    const match = issues.find((i) => i.id === focusedIssueId);
    if (!match) return set;
    for (const id of match.itemIds) {
      set.add(id);
    }
    return set;
  }, [issues, focusedIssueId]);

  const measurementRays = useMemo(() => {
    if (!showMeasurements || !selectedItem) return [];
    return computeMeasurementRays(selectedItem, activeVariant);
  }, [showMeasurements, selectedItem, activeVariant]);

  const focusIssueTarget = useCallback(
    (issue: SpatialIssue) => {
      if (issue.openingId) {
        const opening = activeVariant.openings.find(
          (op) => op.id === issue.openingId,
        );
        if (opening) {
          const geom = getOpeningGeometry(opening, activeVariant.boundary);
          if (geom) {
            focusWorldPoint({
              x: (geom.start.x + geom.end.x) / 2,
              y: (geom.start.y + geom.end.y) / 2,
            });
          }
        }
        return;
      }

      const firstItemId = issue.itemIds[0];
      if (firstItemId) {
        const item = activeVariant.items.find((it) => it.id === firstItemId);
        if (item) {
          focusWorldPoint(getItemCenter(item));
        }
      }
    },
    [activeVariant.boundary, activeVariant.items, activeVariant.openings, focusWorldPoint],
  );

  // When focusedIssueId changes externally (e.g. from InspectorPanel), bring target into view
  useEffect(() => {
    if (!focusedIssueId) return;
    const match = issues.find((i) => i.id === focusedIssueId);
    if (match) {
      focusIssueTarget(match);
    }
  }, [focusedIssueId, issues, focusIssueTarget]);

  const handleCycleIssue = useCallback(() => {
    if (issues.length === 0) return;
    const currentIdx = focusedIssueId
      ? issues.findIndex((i) => i.id === focusedIssueId)
      : -1;
    const nextIssue = issues[(currentIdx + 1) % issues.length];
    if (!nextIssue) return;

    const ui = useUiStore.getState();
    if (!ui.showIssues) {
      ui.toggleIssues();
    }
    ui.setFocusedIssueId(nextIssue.id);

    if (nextIssue.openingId) {
      ui.selectOpening(nextIssue.openingId);
    } else if (nextIssue.itemIds[0]) {
      ui.selectItem(nextIssue.itemIds[0]);
    }

    focusIssueTarget(nextIssue);
    onJumpToIssue?.(nextIssue);
  }, [issues, focusedIssueId, focusIssueTarget, onJumpToIssue]);

  const canvasCursorClass =
    interactionKind === 'pan' || interactionKind === 'pinch'
      ? 'cursor-grabbing'
      : isSpacePressed
        ? 'cursor-grab'
        : 'cursor-default';

  const minorStrokeW = 0.75 / scale;
  const majorStrokeW = 1.05 / scale;

  return (
    <div
      className="relative flex-1 min-w-0 min-h-0 overflow-hidden bg-[var(--bg-canvas)] select-none"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <svg
        ref={setCombinedSvgRef}
        data-room-canvas="true"
        role="application"
        aria-label={project.name || copy.app.brand}
        className={`block h-full w-full touch-none ${canvasCursorClass}`}
        onPointerDown={handleCanvasPointerDown}
      >
        <defs>
          {/* Viewport-aligned infinite blueprint grid (10 cm minor / 50 cm major) */}
          <pattern
            id={outerGridId}
            width={50}
            height={50}
            patternUnits="userSpaceOnUse"
            patternTransform={`translate(${pan.x} ${pan.y}) scale(${scale})`}
          >
            <path
              d="M 10 0 V 50 M 20 0 V 50 M 30 0 V 50 M 40 0 V 50 M 0 10 H 50 M 0 20 H 50 M 0 30 H 50 M 0 40 H 50"
              fill="none"
              stroke="var(--canvas-grid-minor)"
              strokeWidth={minorStrokeW}
            />
            <path
              d="M 50 0 L 0 0 0 50"
              fill="none"
              stroke="var(--canvas-grid-major)"
              strokeWidth={majorStrokeW}
            />
          </pattern>

          {/* World-space interior floor blueprint grid */}
          <pattern
            id={floorGridId}
            width={50}
            height={50}
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 10 0 V 50 M 20 0 V 50 M 30 0 V 50 M 40 0 V 50 M 0 10 H 50 M 0 20 H 50 M 0 30 H 50 M 0 40 H 50"
              fill="none"
              stroke="var(--canvas-grid-minor)"
              strokeWidth={minorStrokeW}
            />
            <path
              d="M 50 0 L 0 0 0 50"
              fill="none"
              stroke="var(--canvas-grid-major)"
              strokeWidth={majorStrokeW * 0.85}
            />
          </pattern>
        </defs>

        {/* Layer 1: Blueprint grid backdrop */}
        {showGrid && (
          <rect
            data-layer="grid-backdrop"
            x={0}
            y={0}
            width="100%"
            height="100%"
            fill={`url(#${outerGridId})`}
            pointerEvents="none"
          />
        )}

        {/* World coordinate space (1 unit = 1 cm), zero CSS easing lag */}
        <g
          data-layer="world"
          transform={`translate(${pan.x}, ${pan.y}) scale(${scale})`}
        >
          {/* Layer 2: Room floor fill & exterior mitered wall band */}
          <RoomFloorLayer
            boundary={activeVariant.boundary}
            mode={project.mode}
            showGrid={showGrid}
            gridPatternId={floorGridId}
          />

          {/* Layer 3: Non-blocking floor items (rugs / floor mats) */}
          <g data-layer="non-blocking-items">
            {nonBlockingItems.map((item) => (
              <FurnitureSymbol
                key={item.id}
                item={item}
                scale={scale}
                unit={project.unit}
                theme={theme}
                isSelected={selectedItemId === item.id}
                issueSeverity={itemSeverityMap.get(item.id) ?? null}
                isFocusedIssue={focusedIssueItemIds.has(item.id)}
                onPointerDown={handleItemPointerDown}
              />
            ))}
          </g>

          {/* Layer 4: Dashed translucent clearance zones */}
          <ClearanceZonesLayer
            items={activeVariant.items}
            selectedItemId={selectedItemId}
            showClearance={showClearance}
            issues={issues}
            showIssues={showIssues}
            scale={scale}
          />

          {/* Layer 5: Blocking furniture items */}
          <g data-layer="furniture-items">
            {blockingItems.map((item) => (
              <FurnitureSymbol
                key={item.id}
                item={item}
                scale={scale}
                unit={project.unit}
                theme={theme}
                isSelected={selectedItemId === item.id}
                issueSeverity={itemSeverityMap.get(item.id) ?? null}
                isFocusedIssue={focusedIssueItemIds.has(item.id)}
                onPointerDown={handleItemPointerDown}
              />
            ))}
          </g>

          {/* Layer 6: Walls, openings (doors/windows/outlets) & outer dimensions */}
          <RoomWallLayer
            boundary={activeVariant.boundary}
            openings={activeVariant.openings}
            mode={project.mode}
            unit={project.unit}
            scale={scale}
            selectedOpeningId={selectedOpeningId}
            issues={issues}
            showIssues={showIssues}
            focusedIssueId={focusedIssueId}
            onOpeningPointerDown={handleOpeningPointerDown}
          />

          {/* Layer 7: Smart snap guide lines & 4 measurement rays */}
          <MeasurementGuides
            snapGuides={snapGuides}
            measurementRays={measurementRays}
            showMeasurements={showMeasurements}
            showIssues={showIssues}
            mode={project.mode}
            unit={project.unit}
            scale={scale}
          />

          {/* Layer 8: Selection outline, resize handles & rotate handle */}
          {selectedItem && (
            <SelectionOverlay
              item={selectedItem}
              scale={scale}
              rotatingAngle={rotatingAngle}
              onResizePointerDown={handleResizePointerDown}
              onRotatePointerDown={handleRotatePointerDown}
            />
          )}
        </g>
      </svg>

      {/* Catalog drag-over visual drop target frame */}
      {isDragOverPreset && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 z-10 rounded-[var(--radius-panel)] border-2 border-dashed border-[var(--accent)] bg-[var(--accent-soft)]"
        />
      )}

      {/* Subtle empty-room prompt when no furniture is placed yet */}
      {activeVariant.items.length === 0 && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute top-4 left-1/2 z-10 w-max max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-[var(--radius-panel)] border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-2.5 text-center shadow-[var(--shadow-sm)]"
        >
          <p className="text-[14px] font-semibold text-[var(--text-primary)]">
            {copy.canvas.emptyRoomTitle}
          </p>
          <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">
            {copy.canvas.emptyRoomHint}
          </p>
        </div>
      )}

      {/* Live snap-disabled indicator while holding Alt during drag/resize */}
      {isAltDragging && (
        <div
          aria-live="polite"
          className="pointer-events-none absolute top-3 left-3 z-20 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 py-1 text-[13px] font-medium text-[var(--text-primary)] shadow-[var(--shadow-sm)]"
        >
          {copy.canvas.snapOffHint}
        </div>
      )}

      {/* Floating bottom architectural canvas controls */}
      <CanvasControls
        issues={issues}
        onZoomIn={() => zoomByStep(1)}
        onZoomOut={() => zoomByStep(-1)}
        onResetZoom={resetZoomTo100}
        onFitToScreen={fitToScreen}
        onCycleIssue={handleCycleIssue}
      />
    </div>
  );
}
