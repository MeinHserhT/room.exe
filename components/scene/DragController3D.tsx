'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import {
  clampOpeningOffset,
  evaluateTilePlacement,
  getWallSegments,
  GRID_CELL_CM,
  type SnapGuideLine,
  type TileFootprint,
  type TilePlacementEvaluation,
  type WallSegment,
} from '@/lib/geometry';
import type {
  BoundaryShape,
  PlacedItem,
  WallOpening,
  WallSide,
} from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import { useLayoutStore } from '@/store/useLayoutStore';
import { useUiStore } from '@/store/useUiStore';
import { createRoomCoordSystem, type TileDragPreview } from './AnimeRoomShell';

const FLOOR_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

/**
 * Intersects a Three.js world ray with the `y = 0` room floor plane.
 * Returns `null` if the ray is parallel to or points away from the floor.
 */
export function intersectFloorPlane(
  ray: THREE.Ray,
  target = new THREE.Vector3()
): THREE.Vector3 | null {
  return ray.intersectPlane(FLOOR_PLANE, target);
}

function buildWallFlushGuides(
  footprint: TileFootprint,
  wallSegments: WallSegment[]
): SnapGuideLine[] {
  const minX = footprint.col * GRID_CELL_CM;
  const maxX = (footprint.col + footprint.cols) * GRID_CELL_CM;
  const minY = footprint.row * GRID_CELL_CM;
  const maxY = (footprint.row + footprint.rows) * GRID_CELL_CM;
  const eps = 0.01;
  const guides: SnapGuideLine[] = [];

  for (const seg of wallSegments) {
    if (seg.orientation === 'vertical') {
      const wallX = seg.start.x;
      const segMinY = Math.min(seg.start.y, seg.end.y);
      const segMaxY = Math.max(seg.start.y, seg.end.y);
      const overlapMin = Math.max(minY, segMinY);
      const overlapMax = Math.min(maxY, segMaxY);
      if (overlapMax <= overlapMin + eps) continue;

      if (Math.abs(minX - wallX) <= eps || Math.abs(maxX - wallX) <= eps) {
        guides.push({
          orientation: 'vertical',
          pos: wallX,
          from: segMinY,
          to: segMaxY,
          kind: 'wall',
        });
      }
    } else {
      const wallY = seg.start.y;
      const segMinX = Math.min(seg.start.x, seg.end.x);
      const segMaxX = Math.max(seg.start.x, seg.end.x);
      const overlapMin = Math.max(minX, segMinX);
      const overlapMax = Math.min(maxX, segMaxX);
      if (overlapMax <= overlapMin + eps) continue;

      if (Math.abs(minY - wallY) <= eps || Math.abs(maxY - wallY) <= eps) {
        guides.push({
          orientation: 'horizontal',
          pos: wallY,
          from: segMinX,
          to: segMaxX,
          kind: 'wall',
        });
      }
    }
  }

  return guides;
}

export type ActiveDrag3D =
  | {
      kind: 'item';
      itemId: string;
      originFootprint: TileFootprint;
      initialEvaluation: TilePlacementEvaluation;
      offsetMinXCm: number;
      offsetMinYCm: number;
    }
  | {
      kind: 'opening';
      openingId: string;
      wall: WallSide;
      grabDeltaCm: number;
    };

export interface DragController3DProps {
  boundary: BoundaryShape;
  items: PlacedItem[];
  openings: WallOpening[];
  activeDrag: ActiveDrag3D | null;
  onUpdateSnapGuides: (guides: SnapGuideLine[]) => void;
  onUpdateTilePreview: (preview: TileDragPreview | null) => void;
  onEndDrag: () => void;
}

export function DragController3D({
  boundary,
  items,
  openings,
  activeDrag,
  onUpdateSnapGuides,
  onUpdateTilePreview,
  onEndDrag,
}: DragController3DProps) {
  const coord = useMemo(() => createRoomCoordSystem(boundary), [boundary]);
  const wallSegments = useMemo(() => getWallSegments(boundary), [boundary]);
  const finishedRef = useRef(false);
  const latestEvaluationRef = useRef<TilePlacementEvaluation | null>(null);
  const lastTileCoordRef = useRef<{ col: number; row: number } | null>(null);
  const hasMovedTileRef = useRef(false);

  useEffect(() => {
    finishedRef.current = false;
    if (activeDrag?.kind === 'item') {
      latestEvaluationRef.current = activeDrag.initialEvaluation;
      lastTileCoordRef.current = {
        col: activeDrag.originFootprint.col,
        row: activeDrag.originFootprint.row,
      };
      hasMovedTileRef.current = false;
    } else {
      latestEvaluationRef.current = null;
      lastTileCoordRef.current = null;
      hasMovedTileRef.current = false;
    }
  }, [activeDrag]);

  const finishDrag = useCallback(
    (cancel: boolean) => {
      if (finishedRef.current) return;
      finishedRef.current = true;

      const layout = useLayoutStore.getState();
      const ui = useUiStore.getState();

      if (cancel) {
        layout.cancelInteraction();
      } else if (activeDrag?.kind === 'item') {
        const latestEval = latestEvaluationRef.current ?? activeDrag.initialEvaluation;
        if (latestEval && !latestEval.valid) {
          layout.cancelInteraction();
          if (hasMovedTileRef.current) {
            const tr = getTranslations(ui.locale);
            const blockedMessage = latestEval.blockedReasons.includes('door-blocked')
              ? tr.tileGrid.dropBlockedDoor
              : latestEval.blockedReasons.includes('out-of-bounds')
                ? tr.tileGrid.dropBlockedOutOfBounds
                : tr.tileGrid.dropBlockedOccupied;
            ui.showToast(blockedMessage, 'error');
          }
        } else {
          layout.commitInteraction();
        }
      } else {
        layout.commitInteraction();
      }

      latestEvaluationRef.current = null;
      lastTileCoordRef.current = null;
      hasMovedTileRef.current = false;
      onUpdateSnapGuides([]);
      onUpdateTilePreview(null);
      ui.setIsDragging3D(false);
      onEndDrag();
    },
    [activeDrag, onUpdateSnapGuides, onUpdateTilePreview, onEndDrag]
  );

  // Ensure drag always finishes cleanly even if pointer releases outside the canvas
  useEffect(() => {
    if (!activeDrag) return;

    const handleGlobalUp = () => finishDrag(false);
    const handleGlobalCancel = () => finishDrag(true);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finishDrag(true);
      }
    };

    window.addEventListener('pointerup', handleGlobalUp);
    window.addEventListener('pointercancel', handleGlobalCancel);
    window.addEventListener('blur', handleGlobalCancel);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('pointerup', handleGlobalUp);
      window.removeEventListener('pointercancel', handleGlobalCancel);
      window.removeEventListener('blur', handleGlobalCancel);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeDrag, finishDrag]);

  // Safety cleanup if component unmounts mid-drag
  useEffect(() => {
    return () => {
      if (useUiStore.getState().isDragging3D) {
        useLayoutStore.getState().cancelInteraction();
        useUiStore.getState().setIsDragging3D(false);
      }
    };
  }, []);

  if (!activeDrag) {
    return null;
  }

  const handlePlaneMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const hitCm = coord.worldToCm(e.point.x, e.point.z);

    if (activeDrag.kind === 'item') {
      const item = items.find((entry) => entry.id === activeDrag.itemId);
      if (!item) return;

      const rawMinX = hitCm.x + activeDrag.offsetMinXCm;
      const rawMinY = hitCm.y + activeDrag.offsetMinYCm;
      const col = Math.round(rawMinX / GRID_CELL_CM);
      const row = Math.round(rawMinY / GRID_CELL_CM);

      if (
        lastTileCoordRef.current &&
        lastTileCoordRef.current.col === col &&
        lastTileCoordRef.current.row === row
      ) {
        return;
      }

      lastTileCoordRef.current = { col, row };
      if (
        col !== activeDrag.originFootprint.col ||
        row !== activeDrag.originFootprint.row
      ) {
        hasMovedTileRef.current = true;
      }

      const evaluation = evaluateTilePlacement({
        item,
        col,
        row,
        boundary,
        otherItems: items,
        openings,
      });
      latestEvaluationRef.current = evaluation;

      useLayoutStore.getState().previewUpdateItem(item.id, {
        x: evaluation.itemX,
        y: evaluation.itemY,
      });
      onUpdateTilePreview({
        itemId: item.id,
        originFootprint: activeDrag.originFootprint,
        evaluation,
      });
      onUpdateSnapGuides(
        evaluation.valid ? buildWallFlushGuides(evaluation.footprint, wallSegments) : []
      );
      return;
    }

    const opening = openings.find((entry) => entry.id === activeDrag.openingId);
    if (!opening) return;

    const segment = wallSegments.find((seg) => seg.side === opening.wall);
    if (!segment || segment.length <= 0) return;

    const tx = (segment.end.x - segment.start.x) / segment.length;
    const ty = (segment.end.y - segment.start.y) / segment.length;
    const projCm = (hitCm.x - segment.start.x) * tx + (hitCm.y - segment.start.y) * ty;
    const rawOffset = projCm + activeDrag.grabDeltaCm;
    const step = e.altKey ? 1 : 5;
    const snappedOffset = Math.round(rawOffset / step) * step;
    const clampedOffset = clampOpeningOffset(
      { wall: opening.wall, offset: snappedOffset, width: opening.width },
      boundary
    );

    useLayoutStore.getState().previewUpdateOpening(opening.id, {
      offset: clampedOffset,
    });
  };

  const handlePlaneUp = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    finishDrag(false);
  };

  return (
    <mesh
      name="drag-controller-floor-plane"
      position={[0, 0.001, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      onPointerMove={handlePlaneMove}
      onPointerUp={handlePlaneUp}
    >
      <planeGeometry args={[120, 120]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}
