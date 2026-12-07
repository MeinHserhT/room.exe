'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import {
  clampOpeningOffset,
  computeSnappedPosition,
  getWallSegments,
  type SnapGuideLine,
} from '@/lib/geometry';
import type {
  BoundaryShape,
  PlacedItem,
  WallOpening,
  WallSide,
  WorkspaceMode,
} from '@/lib/geometry/types';
import { useLayoutStore } from '@/store/useLayoutStore';
import { useUiStore } from '@/store/useUiStore';
import { createRoomCoordSystem } from './AnimeRoomShell';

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

export type ActiveDrag3D =
  | {
      kind: 'item';
      itemId: string;
      offsetXCm: number;
      offsetYCm: number;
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
  mode: WorkspaceMode;
  activeDrag: ActiveDrag3D | null;
  onUpdateSnapGuides: (guides: SnapGuideLine[]) => void;
  onEndDrag: () => void;
}

export function DragController3D({
  boundary,
  items,
  openings,
  mode,
  activeDrag,
  onUpdateSnapGuides,
  onEndDrag,
}: DragController3DProps) {
  const coord = useMemo(() => createRoomCoordSystem(boundary), [boundary]);
  const wallSegments = useMemo(() => getWallSegments(boundary), [boundary]);
  const finishedRef = useRef(false);

  useEffect(() => {
    finishedRef.current = false;
  }, [activeDrag]);

  const finishDrag = useCallback(
    (cancel: boolean) => {
      if (finishedRef.current) return;
      finishedRef.current = true;

      const layout = useLayoutStore.getState();
      if (cancel) {
        layout.cancelInteraction();
      } else {
        layout.commitInteraction();
      }

      onUpdateSnapGuides([]);
      useUiStore.getState().setIsDragging3D(false);
      onEndDrag();
    },
    [onUpdateSnapGuides, onEndDrag]
  );

  // Ensure drag always finishes cleanly even if pointer releases outside the canvas
  useEffect(() => {
    if (!activeDrag) return;

    const handleGlobalUp = () => finishDrag(false);
    const handleGlobalCancel = () => finishDrag(false);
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
        useLayoutStore.getState().commitInteraction();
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

      const rawX = hitCm.x + activeDrag.offsetXCm;
      const rawY = hitCm.y + activeDrag.offsetYCm;
      const snapped = computeSnappedPosition({
        item,
        rawX,
        rawY,
        boundary,
        otherItems: items,
        mode,
        disableSnap: e.altKey,
      });

      useLayoutStore.getState().previewUpdateItem(item.id, {
        x: snapped.x,
        y: snapped.y,
      });
      onUpdateSnapGuides(snapped.guides);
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
