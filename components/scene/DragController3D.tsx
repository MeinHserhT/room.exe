'use client';

import { type RefObject, useCallback, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import {
  BASE_GRID_CM,
  clampOpeningOffset,
  evaluateVolumetricPlacement,
  evaluateWallPlacement,
  getItemEffectiveTileSize,
  getItemHeightCm,
  getItemPlacementZone,
  getWallSegments,
  snapCoordToGridStep,
  type SnapGuideLine,
  type TileFootprint,
  type VolumetricPlacementEvaluation,
  type WallPlacementEvaluation,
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
import {
  CM_PER_UNIT,
  createRoomCoordSystem,
  WALL_HEIGHT_M,
  type RoomCoordSystem,
  type TileDragPreview,
  type WallDragPreview,
} from './AnimeRoomShell';

const FLOOR_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const ELEVATED_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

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

/**
 * Intersects a Three.js world ray with a horizontal plane at `y = elevationM`.
 */
export function intersectHorizontalPlane(
  ray: THREE.Ray,
  elevationM: number,
  target = new THREE.Vector3()
): THREE.Vector3 | null {
  if (Math.abs(elevationM) < 1e-4) {
    return ray.intersectPlane(FLOOR_PLANE, target);
  }
  ELEVATED_PLANE.constant = -elevationM;
  return ray.intersectPlane(ELEVATED_PLANE, target);
}

/**
 * Raycasts a Three.js world ray against all currently visible (non-cutaway)
 * interior wall planes and returns the closest valid front-facing hit.
 */
export function raycastVisibleWall(
  ray: THREE.Ray,
  wallSegments: WallSegment[],
  coord: RoomCoordSystem,
  cutawayFactors: Record<string, number>,
): {
  segment: WallSegment;
  offsetCm: number;
  elevationCm: number;
  distSq: number;
} | null {
  let bestHit: {
    segment: WallSegment;
    offsetCm: number;
    elevationCm: number;
    distSq: number;
  } | null = null;

  for (const seg of wallSegments) {
    if ((cutawayFactors[seg.side] ?? 1) < 0.25) continue;
    if (seg.length <= 0) continue;

    const nx = seg.inwardNormal.x;
    const nz = seg.inwardNormal.y;
    const denom = ray.direction.x * nx + ray.direction.z * nz;
    // Only accept front-facing hits (ray traveling into the interior wall face)
    if (denom >= -1e-4) continue;

    const [sx, sz] = coord.cmToWorld(seg.start.x, seg.start.y);
    const t = ((sx - ray.origin.x) * nx + (sz - ray.origin.z) * nz) / denom;
    if (t <= 0) continue;

    const hitX = ray.origin.x + t * ray.direction.x;
    const hitY = ray.origin.y + t * ray.direction.y;
    const hitZ = ray.origin.z + t * ray.direction.z;
    if (hitY < 0 || hitY > WALL_HEIGHT_M) continue;

    const hitCm = coord.worldToCm(hitX, hitZ);
    const tx = (seg.end.x - seg.start.x) / seg.length;
    const ty = (seg.end.y - seg.start.y) / seg.length;
    const offsetCm = (hitCm.x - seg.start.x) * tx + (hitCm.y - seg.start.y) * ty;
    if (offsetCm < 0 || offsetCm > seg.length) continue;

    const dx = hitX - ray.origin.x;
    const dy = hitY - ray.origin.y;
    const dz = hitZ - ray.origin.z;
    const distSq = dx * dx + dy * dy + dz * dz;

    if (!bestHit || distSq < bestHit.distSq) {
      bestHit = {
        segment: seg,
        offsetCm,
        elevationCm: hitY * CM_PER_UNIT,
        distSq,
      };
    }
  }

  return bestHit;
}

/**
 * Evaluates a snapped volumetric placement: in `'surface'` mode, first probes
 * at 5 cm precision so tabletop items align cleanly on supporting tables, and
 * falls back to the active room `gridStepCm` when off-surface.
 */
export function evaluateSnappedVolumetricPlacement(args: {
  item: Parameters<typeof evaluateVolumetricPlacement>[0]['item'];
  fineMinX: number;
  fineMinY: number;
  roomMinX: number;
  roomMinY: number;
  gridStepCm: number;
  boundary: BoundaryShape;
  otherItems: PlacedItem[];
  openings: WallOpening[];
  placementMode: 'auto' | 'surface' | 'floor';
  excludeIds?: Set<string>;
}): VolumetricPlacementEvaluation {
  const {
    item,
    fineMinX,
    fineMinY,
    roomMinX,
    roomMinY,
    gridStepCm,
    boundary,
    otherItems,
    openings,
    placementMode,
    excludeIds,
  } = args;

  if (placementMode === 'surface') {
    const surfaceEval = evaluateVolumetricPlacement({
      item,
      minXCm: fineMinX,
      minYCm: fineMinY,
      boundary,
      otherItems,
      openings,
      placementMode: 'surface',
      excludeIds,
    });
    if (surfaceEval.onSurface || gridStepCm === BASE_GRID_CM) {
      return surfaceEval;
    }
    return evaluateVolumetricPlacement({
      item,
      minXCm: roomMinX,
      minYCm: roomMinY,
      boundary,
      otherItems,
      openings,
      placementMode: 'surface',
      excludeIds,
    });
  }

  return evaluateVolumetricPlacement({
    item,
    minXCm: roomMinX,
    minYCm: roomMinY,
    boundary,
    otherItems,
    openings,
    placementMode,
    excludeIds,
  });
}

function buildWallFlushGuides(
  footprint: TileFootprint,
  wallSegments: WallSegment[]
): SnapGuideLine[] {
  const cellCm = footprint.cellCm;
  const minX = footprint.col * cellCm;
  const maxX = (footprint.col + footprint.cols) * cellCm;
  const minY = footprint.row * cellCm;
  const maxY = (footprint.row + footprint.rows) * cellCm;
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
      originElevationCm: number;
      originSupportItemId?: string;
      startedOnSurface: boolean;
      excludeChildIds: Set<string>;
      initialEvaluation: VolumetricPlacementEvaluation;
      offsetMinXCm: number;
      offsetMinYCm: number;
    }
  | {
      kind: 'wall-item';
      itemId: string;
      originWallSide: WallSide;
      originOffsetCm: number;
      originElevationCm: number;
      grabOffsetDeltaCm: number;
      grabElevationDeltaCm: number;
      initialEvaluation: WallPlacementEvaluation;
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
  cutawayFactorRef: RefObject<Record<string, number>>;
  onUpdateSnapGuides: (guides: SnapGuideLine[]) => void;
  onUpdateTilePreview: (preview: TileDragPreview | null) => void;
  onUpdateWallPreview: (preview: WallDragPreview | null) => void;
  onEndDrag: () => void;
}

export function DragController3D({
  boundary,
  items,
  openings,
  activeDrag,
  cutawayFactorRef,
  onUpdateSnapGuides,
  onUpdateTilePreview,
  onUpdateWallPreview,
  onEndDrag,
}: DragController3DProps) {
  const { camera, gl } = useThree();
  const coord = useMemo(() => createRoomCoordSystem(boundary), [boundary]);
  const wallSegments = useMemo(() => getWallSegments(boundary), [boundary]);
  const { wallXPositions, wallYPositions } = useMemo(() => {
    const xs = new Set<number>();
    const ys = new Set<number>();
    for (const seg of wallSegments) {
      if (seg.orientation === 'vertical') {
        xs.add(seg.start.x);
      } else {
        ys.add(seg.start.y);
      }
    }
    return {
      wallXPositions: Array.from(xs),
      wallYPositions: Array.from(ys),
    };
  }, [wallSegments]);

  const finishedRef = useRef(false);
  const latestEvaluationRef = useRef<VolumetricPlacementEvaluation | null>(null);
  const latestWallEvaluationRef = useRef<WallPlacementEvaluation | null>(null);
  const lastEvalKeyRef = useRef<string | null>(null);
  const lastPointerClientRef = useRef<{ x: number; y: number } | null>(null);
  const hasMovedTileRef = useRef(false);
  const raycasterRef = useRef(new THREE.Raycaster());
  const ndcRef = useRef(new THREE.Vector2());
  const hitPointRef = useRef(new THREE.Vector3());

  // Keep latest items/openings in refs so window pointermove never re-registers mid-drag
  const itemsRef = useRef(items);
  const openingsRef = useRef(openings);
  useEffect(() => {
    itemsRef.current = items;
    openingsRef.current = openings;
  }, [items, openings]);

  useEffect(() => {
    finishedRef.current = false;
    lastPointerClientRef.current = null;
    if (activeDrag?.kind === 'item') {
      latestEvaluationRef.current = activeDrag.initialEvaluation;
      latestWallEvaluationRef.current = null;
      const startMinX = activeDrag.originFootprint.col * activeDrag.originFootprint.cellCm;
      const startMinY = activeDrag.originFootprint.row * activeDrag.originFootprint.cellCm;
      lastEvalKeyRef.current = `${startMinX}:${startMinY}:init`;
      hasMovedTileRef.current = false;
    } else if (activeDrag?.kind === 'wall-item') {
      latestEvaluationRef.current = null;
      latestWallEvaluationRef.current = activeDrag.initialEvaluation;
      lastEvalKeyRef.current = `wall:${activeDrag.originWallSide}:${activeDrag.originOffsetCm}:${activeDrag.originElevationCm}:init`;
      hasMovedTileRef.current = false;
    } else {
      latestEvaluationRef.current = null;
      latestWallEvaluationRef.current = null;
      lastEvalKeyRef.current = null;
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
      } else if (activeDrag?.kind === 'wall-item') {
        const latestWallEval =
          latestWallEvaluationRef.current ?? activeDrag.initialEvaluation;
        if (latestWallEval && !latestWallEval.valid) {
          layout.cancelInteraction();
          if (hasMovedTileRef.current) {
            const tr = getTranslations(ui.locale);
            const blockedMessage = latestWallEval.blockedReasons.includes('opening-blocked')
              ? tr.tileGrid.wallBlockedOpening
              : latestWallEval.blockedReasons.includes('out-of-bounds')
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
      latestWallEvaluationRef.current = null;
      lastEvalKeyRef.current = null;
      lastPointerClientRef.current = null;
      hasMovedTileRef.current = false;
      onUpdateSnapGuides([]);
      onUpdateTilePreview(null);
      onUpdateWallPreview(null);
      ui.setIsDragging3D(false);
      onEndDrag();
    },
    [activeDrag, onUpdateSnapGuides, onUpdateTilePreview, onUpdateWallPreview, onEndDrag]
  );

  // Raycast global pointermove directly onto drag planes so meshes never block dragging
  useEffect(() => {
    if (!activeDrag) return;

    const evaluatePointerAt = (clientX: number, clientY: number, altKey: boolean) => {
      const rect = gl.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const ndc = ndcRef.current;
      ndc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );

      const raycaster = raycasterRef.current;
      raycaster.setFromCamera(ndc, camera);

      const currentItems = itemsRef.current;
      const currentOpenings = openingsRef.current;

      if (activeDrag.kind === 'item') {
        const item = currentItems.find((entry) => entry.id === activeDrag.itemId);
        if (!item) return;

        const dragPlaneY = activeDrag.originElevationCm / CM_PER_UNIT;
        const hit = intersectHorizontalPlane(raycaster.ray, dragPlaneY, hitPointRef.current);
        if (!hit) return;

        const hitCm = coord.worldToCm(hit.x, hit.z);
        const gridStepCm = useUiStore.getState().gridStepCm;
        const { effWidthCm, effDepthCm } = getItemEffectiveTileSize(item, BASE_GRID_CM);
        const rawMinX = hitCm.x + activeDrag.offsetMinXCm;
        const rawMinY = hitCm.y + activeDrag.offsetMinYCm;

        // Alt toggles surface vs floor layer for dual-zone and tabletop items
        const zone = getItemPlacementZone(item);
        let placementMode: 'auto' | 'surface' | 'floor' = 'floor';
        if (zone === 'floor-or-surface') {
          if (activeDrag.startedOnSurface) {
            placementMode = altKey ? 'floor' : 'surface';
          } else {
            placementMode = altKey ? 'surface' : 'floor';
          }
        } else if (zone === 'surface') {
          placementMode = altKey ? 'floor' : 'surface';
        }

        const fineMinX = snapCoordToGridStep(rawMinX, effWidthCm, BASE_GRID_CM, wallXPositions);
        const fineMinY = snapCoordToGridStep(rawMinY, effDepthCm, BASE_GRID_CM, wallYPositions);
        const roomMinX = snapCoordToGridStep(rawMinX, effWidthCm, gridStepCm, wallXPositions);
        const roomMinY = snapCoordToGridStep(rawMinY, effDepthCm, gridStepCm, wallYPositions);

        const evalKey = `${fineMinX}:${fineMinY}:${roomMinX}:${roomMinY}:${placementMode}:${gridStepCm}`;
        if (lastEvalKeyRef.current === evalKey) {
          return;
        }
        lastEvalKeyRef.current = evalKey;

        const excludeIds =
          activeDrag.excludeChildIds.size > 0 ? activeDrag.excludeChildIds : undefined;

        const evaluation = evaluateSnappedVolumetricPlacement({
          item,
          fineMinX,
          fineMinY,
          roomMinX,
          roomMinY,
          gridStepCm,
          boundary,
          otherItems: currentItems,
          openings: currentOpenings,
          placementMode,
          excludeIds,
        });

        const targetMinX = evaluation.footprint.col * evaluation.footprint.cellCm;
        const targetMinY = evaluation.footprint.row * evaluation.footprint.cellCm;
        const originMinXCm = activeDrag.originFootprint.col * activeDrag.originFootprint.cellCm;
        const originMinYCm = activeDrag.originFootprint.row * activeDrag.originFootprint.cellCm;
        if (
          targetMinX !== originMinXCm ||
          targetMinY !== originMinYCm ||
          evaluation.elevationCm !== activeDrag.originElevationCm ||
          evaluation.supportItemId !== activeDrag.originSupportItemId
        ) {
          hasMovedTileRef.current = true;
        }

        latestEvaluationRef.current = evaluation;

        useLayoutStore.getState().previewUpdateItem(item.id, {
          x: evaluation.itemX,
          y: evaluation.itemY,
          elevationCm: evaluation.elevationCm,
          supportItemId: evaluation.supportItemId,
        });
        onUpdateTilePreview({
          itemId: item.id,
          originFootprint: activeDrag.originFootprint,
          originElevationCm: activeDrag.originElevationCm,
          evaluation,
        });
        onUpdateSnapGuides(
          evaluation.valid && !evaluation.onSurface
            ? buildWallFlushGuides(evaluation.footprint, wallSegments)
            : []
        );
        return;
      }

      if (activeDrag.kind === 'wall-item') {
        const item = currentItems.find((entry) => entry.id === activeDrag.itemId);
        if (!item) return;

        const wallHit = raycastVisibleWall(
          raycaster.ray,
          wallSegments,
          coord,
          cutawayFactorRef.current
        );
        if (!wallHit) return;

        const itemHeightCm = getItemHeightCm(item);
        const sameWall = wallHit.segment.side === activeDrag.originWallSide;
        const targetOffsetCm = sameWall
          ? wallHit.offsetCm + activeDrag.grabOffsetDeltaCm
          : wallHit.offsetCm - item.width / 2;
        const targetElevationCm = sameWall
          ? wallHit.elevationCm + activeDrag.grabElevationDeltaCm
          : wallHit.elevationCm - itemHeightCm / 2;

        const snappedOffKey = Math.round(targetOffsetCm / BASE_GRID_CM) * BASE_GRID_CM;
        const snappedElevKey = Math.round(targetElevationCm / BASE_GRID_CM) * BASE_GRID_CM;
        const evalKey = `wall:${wallHit.segment.side}:${snappedOffKey}:${snappedElevKey}`;
        if (lastEvalKeyRef.current === evalKey) {
          return;
        }
        lastEvalKeyRef.current = evalKey;

        const evaluation = evaluateWallPlacement({
          item,
          wallSide: wallHit.segment.side,
          offsetCm: targetOffsetCm,
          elevationCm: targetElevationCm,
          boundary,
          otherItems: currentItems,
          openings: currentOpenings,
        });

        if (
          evaluation.wallSide !== activeDrag.originWallSide ||
          evaluation.offsetCm !== activeDrag.originOffsetCm ||
          evaluation.elevationCm !== activeDrag.originElevationCm
        ) {
          hasMovedTileRef.current = true;
        }

        latestWallEvaluationRef.current = evaluation;

        useLayoutStore.getState().previewUpdateItem(item.id, {
          x: evaluation.itemX,
          y: evaluation.itemY,
          rotation: evaluation.rotation,
          elevationCm: evaluation.elevationCm,
          wallSide: evaluation.wallSide,
        });
        onUpdateWallPreview({
          itemId: item.id,
          wallSide: evaluation.wallSide,
          offsetCm: evaluation.offsetCm,
          elevationCm: evaluation.elevationCm,
          widthCm: item.width,
          heightCm: itemHeightCm,
          valid: evaluation.valid,
        });
        return;
      }

      const hit = intersectFloorPlane(raycaster.ray, hitPointRef.current);
      if (!hit) return;
      const hitCm = coord.worldToCm(hit.x, hit.z);

      const opening = currentOpenings.find((entry) => entry.id === activeDrag.openingId);
      if (!opening) return;

      const segment = wallSegments.find((seg) => seg.side === opening.wall);
      if (!segment || segment.length <= 0) return;

      const tx = (segment.end.x - segment.start.x) / segment.length;
      const ty = (segment.end.y - segment.start.y) / segment.length;
      const projCm = (hitCm.x - segment.start.x) * tx + (hitCm.y - segment.start.y) * ty;
      const rawOffset = projCm + activeDrag.grabDeltaCm;
      const step = altKey ? 1 : 5;
      const snappedOffset = Math.round(rawOffset / step) * step;
      const clampedOffset = clampOpeningOffset(
        { wall: opening.wall, offset: snappedOffset, width: opening.width },
        boundary
      );

      useLayoutStore.getState().previewUpdateOpening(opening.id, {
        offset: clampedOffset,
      });
    };

    const handleGlobalMove = (event: PointerEvent) => {
      lastPointerClientRef.current = { x: event.clientX, y: event.clientY };
      evaluatePointerAt(event.clientX, event.clientY, event.altKey);
    };

    const handleGlobalUp = () => finishDrag(false);
    const handleGlobalCancel = () => finishDrag(true);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finishDrag(true);
        return;
      }
      if (event.key === 'Alt' && activeDrag.kind === 'item' && lastPointerClientRef.current) {
        evaluatePointerAt(
          lastPointerClientRef.current.x,
          lastPointerClientRef.current.y,
          true
        );
      }
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key === 'Alt' && activeDrag.kind === 'item' && lastPointerClientRef.current) {
        evaluatePointerAt(
          lastPointerClientRef.current.x,
          lastPointerClientRef.current.y,
          false
        );
      }
    };

    window.addEventListener('pointermove', handleGlobalMove);
    window.addEventListener('pointerup', handleGlobalUp);
    window.addEventListener('pointercancel', handleGlobalCancel);
    window.addEventListener('blur', handleGlobalCancel);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('pointermove', handleGlobalMove);
      window.removeEventListener('pointerup', handleGlobalUp);
      window.removeEventListener('pointercancel', handleGlobalCancel);
      window.removeEventListener('blur', handleGlobalCancel);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [
    activeDrag,
    boundary,
    camera,
    coord,
    cutawayFactorRef,
    finishDrag,
    gl,
    onUpdateSnapGuides,
    onUpdateTilePreview,
    onUpdateWallPreview,
    wallSegments,
    wallXPositions,
    wallYPositions,
  ]);

  // Safety cleanup if component unmounts mid-drag
  useEffect(() => {
    return () => {
      if (useUiStore.getState().isDragging3D) {
        useLayoutStore.getState().cancelInteraction();
        useUiStore.getState().setIsDragging3D(false);
      }
    };
  }, []);

  return null;
}
