'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createPlacedItemFromPreset,
  getPresetById,
} from '@/lib/catalog';
import {
  clampOpeningOffset,
  computeSnappedPosition,
  getItemCenter,
  getWallSegments,
  type PointCm,
  type SnapGuideLine,
} from '@/lib/geometry';
import type {
  BoundaryShape,
  PlacedItem,
  WallOpening,
} from '@/lib/geometry/types';
import { t } from '@/lib/i18n';
import { roundHalf } from '@/lib/units';
import {
  getActiveVariant,
  normalizeRotation,
  useLayoutStore,
} from '@/store/useLayoutStore';
import { MAX_ZOOM, MIN_ZOOM, useUiStore } from '@/store/useUiStore';

/**
 * Base viewport scale at 100% zoom (`1.5 px` per `1 cm`), chosen so typical
 * 350×450 cm rooms fit crisply on both desktop (1280×800) and mobile (390×844).
 */
export const BASE_PX_PER_CM = 1.5;

export const PRESET_DRAG_MIME = 'application/x-room-preset';

export type ResizeHandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export type CanvasInteractionKind =
  | 'idle'
  | 'pan'
  | 'pinch'
  | 'drag-item'
  | 'resize-item'
  | 'rotate-item'
  | 'drag-opening';

interface PanSession {
  kind: 'pan';
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startPanX: number;
  startPanY: number;
  clearSelectionOnClick: boolean;
  moved: boolean;
}

interface PinchSession {
  kind: 'pinch';
  startDistance: number;
  startZoom: number;
  anchorWorldX: number;
  anchorWorldY: number;
}

interface DragItemSession {
  kind: 'drag-item';
  pointerId: number;
  itemId: string;
  startWorldX: number;
  startWorldY: number;
  startItemX: number;
  startItemY: number;
}

interface ResizeItemSession {
  kind: 'resize-item';
  pointerId: number;
  itemId: string;
  handle: ResizeHandleId;
  startWorldX: number;
  startWorldY: number;
  startX: number;
  startY: number;
  startWidth: number;
  startDepth: number;
  rotation: number;
  minWidth: number;
  minDepth: number;
}

interface RotateItemSession {
  kind: 'rotate-item';
  pointerId: number;
  itemId: string;
  center: PointCm;
}

interface DragOpeningSession {
  kind: 'drag-opening';
  pointerId: number;
  openingId: string;
  wall: WallOpening['wall'];
  width: number;
  startWorldX: number;
  startWorldY: number;
  startOffset: number;
  tx: number;
  ty: number;
}

type ActiveSession =
  | PanSession
  | PinchSession
  | DragItemSession
  | ResizeItemSession
  | RotateItemSession
  | DragOpeningSession
  | null;

const MAX_ITEM_DIMENSION_CM = 1000;
const MIN_ITEM_DIMENSION_CM = 15;
const CLICK_DRAG_THRESHOLD_PX = 4;
const CARDINAL_ANGLES = [0, 90, 180, 270] as const;
const CARDINAL_DETENT_DEG = 5;

function clampZoom(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

function snapDimension(value: number, step: number): number {
  if (step <= 0.5) return roundHalf(value);
  return Math.round(value / step) * step;
}

function snapRotationAngle(rawDeg: number, shiftKey: boolean, altKey: boolean): number {
  const normalized = normalizeRotation(rawDeg);
  if (shiftKey) {
    return normalizeRotation(Math.round(normalized / 15) * 15);
  }
  if (!altKey) {
    for (const cardinal of CARDINAL_ANGLES) {
      const diff = Math.abs(normalized - cardinal);
      const wrappedDiff = Math.min(diff, 360 - diff);
      if (wrappedDiff <= CARDINAL_DETENT_DEG) {
        return cardinal;
      }
    }
  }
  return normalizeRotation(Math.round(normalized));
}

function getBoundaryExtents(boundary: BoundaryShape): { width: number; height: number } {
  return {
    width: Math.max(50, boundary.width),
    height: Math.max(50, boundary.height),
  };
}

export interface UseCanvasInteractionsOptions {
  svgRef: React.RefObject<SVGSVGElement | null>;
}

export interface UseCanvasInteractionsResult {
  interactionKind: CanvasInteractionKind;
  snapGuides: SnapGuideLine[];
  isSpacePressed: boolean;
  isAltDragging: boolean;
  isDragOverPreset: boolean;
  rotatingAngle: number | null;
  fitToScreen: () => void;
  zoomByStep: (direction: 1 | -1) => void;
  resetZoomTo100: () => void;
  focusWorldPoint: (pt: PointCm) => void;
  handleCanvasPointerDown: (e: React.PointerEvent<SVGSVGElement>) => void;
  handleItemPointerDown: (e: React.PointerEvent<SVGGElement>, item: PlacedItem) => void;
  handleResizePointerDown: (
    e: React.PointerEvent<SVGElement>,
    item: PlacedItem,
    handle: ResizeHandleId,
  ) => void;
  handleRotatePointerDown: (e: React.PointerEvent<SVGElement>, item: PlacedItem) => void;
  handleOpeningPointerDown: (e: React.PointerEvent<SVGGElement>, opening: WallOpening) => void;
  handleDragOver: (e: React.DragEvent<HTMLDivElement>) => void;
  handleDragLeave: (e: React.DragEvent<HTMLDivElement>) => void;
  handleDrop: (e: React.DragEvent<HTMLDivElement>) => void;
}

export function useCanvasInteractions({
  svgRef,
}: UseCanvasInteractionsOptions): UseCanvasInteractionsResult {
  const [interactionKind, setInteractionKind] = useState<CanvasInteractionKind>('idle');
  const [snapGuides, setSnapGuides] = useState<SnapGuideLine[]>([]);
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [isAltDragging, setIsAltDragging] = useState(false);
  const [isDragOverPreset, setIsDragOverPreset] = useState(false);
  const [rotatingAngle, setRotatingAngle] = useState<number | null>(null);

  const sessionRef = useRef<ActiveSession>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const spacePressedRef = useRef(false);
  const hasInitialFitRef = useRef(false);
  const lastProjectIdRef = useRef<string | null>(null);

  const projectId = useLayoutStore((s) => s.project.id);
  const fitRequestCount = useUiStore((s) => s.fitRequestCount);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): PointCm => {
      const svg = svgRef.current;
      const { zoom, pan } = useUiStore.getState();
      const scale = zoom * BASE_PX_PER_CM;
      if (!svg || scale <= 0) {
        return { x: 0, y: 0 };
      }
      const rect = svg.getBoundingClientRect();
      return {
        x: (clientX - rect.left - pan.x) / scale,
        y: (clientY - rect.top - pan.y) / scale,
      };
    },
    [svgRef],
  );

  const fitToScreen = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;

    const activeVariant = getActiveVariant(useLayoutStore.getState());
    const { width: roomW, height: roomH } = getBoundaryExtents(activeVariant.boundary);

    const isNarrow = rect.width < 520;
    const padX = isNarrow ? 40 : 72;
    const padTop = isNarrow ? 54 : 68;
    const padBottom = isNarrow ? 104 : 112;

    const availW = Math.max(80, rect.width - padX * 2);
    const availH = Math.max(80, rect.height - padTop - padBottom);

    const targetScale = Math.min(availW / roomW, availH / roomH);
    const nextZoom = clampZoom(targetScale / BASE_PX_PER_CM);
    const actualScale = nextZoom * BASE_PX_PER_CM;

    const nextPanX = padX + (availW - roomW * actualScale) / 2;
    const nextPanY = padTop + (availH - roomH * actualScale) / 2;

    const ui = useUiStore.getState();
    ui.setZoom(nextZoom);
    ui.setPan({ x: Math.round(nextPanX), y: Math.round(nextPanY) });
  }, [svgRef]);

  const zoomAtClientPoint = useCallback(
    (nextZoomRaw: number, clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const ui = useUiStore.getState();
      const oldScale = ui.zoom * BASE_PX_PER_CM;
      const nextZoom = clampZoom(nextZoomRaw);
      const nextScale = nextZoom * BASE_PX_PER_CM;
      if (Math.abs(nextScale - oldScale) < 1e-6) return;

      const screenX = clientX - rect.left;
      const screenY = clientY - rect.top;
      const worldX = (screenX - ui.pan.x) / oldScale;
      const worldY = (screenY - ui.pan.y) / oldScale;

      ui.setZoom(nextZoom);
      ui.setPan({
        x: screenX - worldX * nextScale,
        y: screenY - worldY * nextScale,
      });
    },
    [svgRef],
  );

  const zoomByStep = useCallback(
    (direction: 1 | -1) => {
      const svg = svgRef.current;
      const ui = useUiStore.getState();
      const factor = direction > 0 ? 1.2 : 1 / 1.2;
      const targetZoom = clampZoom(Math.round(ui.zoom * factor * 100) / 100);
      if (!svg) {
        ui.setZoom(targetZoom);
        return;
      }
      const rect = svg.getBoundingClientRect();
      zoomAtClientPoint(targetZoom, rect.left + rect.width / 2, rect.top + rect.height / 2);
    },
    [svgRef, zoomAtClientPoint],
  );

  const resetZoomTo100 = useCallback(() => {
    const svg = svgRef.current;
    if (!svg) {
      useUiStore.getState().setZoom(1);
      return;
    }
    const rect = svg.getBoundingClientRect();
    zoomAtClientPoint(1, rect.left + rect.width / 2, rect.top + rect.height / 2);
  }, [svgRef, zoomAtClientPoint]);

  const focusWorldPoint = useCallback(
    (pt: PointCm) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const ui = useUiStore.getState();
      const scale = ui.zoom * BASE_PX_PER_CM;

      const screenX = ui.pan.x + pt.x * scale;
      const screenY = ui.pan.y + pt.y * scale;
      const margin = 80;
      const isVisible =
        screenX >= margin &&
        screenX <= rect.width - margin &&
        screenY >= margin &&
        screenY <= rect.height - margin - 48;

      if (isVisible) return;

      ui.setPan({
        x: Math.round(rect.width / 2 - pt.x * scale),
        y: Math.round((rect.height - 40) / 2 - pt.y * scale),
      });
    },
    [svgRef],
  );

  const endSession = useCallback((mode: 'commit' | 'cancel') => {
    const session = sessionRef.current;
    if (!session) return;

    if (
      session.kind === 'drag-item' ||
      session.kind === 'resize-item' ||
      session.kind === 'rotate-item' ||
      session.kind === 'drag-opening'
    ) {
      if (mode === 'commit') {
        useLayoutStore.getState().commitInteraction();
      } else {
        useLayoutStore.getState().cancelInteraction();
      }
    }

    sessionRef.current = null;
    setInteractionKind('idle');
    setSnapGuides([]);
    setIsAltDragging(false);
    setRotatingAngle(null);
  }, []);

  // Auto fit-to-screen on initial valid container measurement and large viewport resizes (e.g. desktop <-> mobile)
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    let lastFittedWidth = 0;
    let lastFittedHeight = 0;
    const REFIT_DELTA_PX = 180;

    const tryFitOnMeasure = () => {
      const rect = svg.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) return;

      if (!hasInitialFitRef.current) {
        hasInitialFitRef.current = true;
        lastProjectIdRef.current = useLayoutStore.getState().project.id;
        lastFittedWidth = rect.width;
        lastFittedHeight = rect.height;
        fitToScreen();
        return;
      }

      if (sessionRef.current !== null) return;

      if (
        Math.abs(rect.width - lastFittedWidth) >= REFIT_DELTA_PX ||
        Math.abs(rect.height - lastFittedHeight) >= REFIT_DELTA_PX
      ) {
        lastFittedWidth = rect.width;
        lastFittedHeight = rect.height;
        fitToScreen();
      }
    };

    tryFitOnMeasure();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      tryFitOnMeasure();
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, [svgRef, fitToScreen]);

  // Fit to screen when project changes (e.g. template loaded or shared hash hydrated)
  useEffect(() => {
    if (!hasInitialFitRef.current) return;
    if (lastProjectIdRef.current !== projectId) {
      lastProjectIdRef.current = projectId;
      fitToScreen();
    }
  }, [projectId, fitToScreen]);

  // Fit to screen whenever user or UI triggers requestFitToScreen()
  useEffect(() => {
    if (fitRequestCount === 0) return;
    fitToScreen();
  }, [fitRequestCount, fitToScreen]);

  // Native non-passive wheel zoom listener anchored around cursor
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const ui = useUiStore.getState();

      // Pinch-zoom on trackpads fires wheel with ctrlKey=true and fine deltaY
      const intensity = e.ctrlKey ? 0.008 : 0.0016;
      const clampedDelta = Math.max(-180, Math.min(180, e.deltaY));
      const factor = Math.exp(-clampedDelta * intensity);
      zoomAtClientPoint(ui.zoom * factor, e.clientX, e.clientY);
    };

    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [svgRef, zoomAtClientPoint]);

  // Spacebar pan modifier & Escape-to-cancel active drag
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isEditableTarget(e.target)) {
        if (!spacePressedRef.current) {
          spacePressedRef.current = true;
          setIsSpacePressed(true);
        }
        e.preventDefault();
      } else if (e.key === 'Escape' && sessionRef.current) {
        endSession('cancel');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && spacePressedRef.current) {
        spacePressedRef.current = false;
        setIsSpacePressed(false);
      }
    };

    const onBlur = () => {
      if (spacePressedRef.current) {
        spacePressedRef.current = false;
        setIsSpacePressed(false);
      }
      activePointersRef.current.clear();
      if (sessionRef.current) {
        endSession('commit');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [endSession]);

  // Global window pointermove / pointerup / pointercancel for 60fps direct manipulation
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      const session = sessionRef.current;
      if (!session) return;

      // Two-finger pinch zoom & midpoint pan
      if (session.kind === 'pinch') {
        if (activePointersRef.current.size < 2) return;
        const pts = Array.from(activePointersRef.current.values());
        const p1 = pts[0];
        const p2 = pts[1];
        const svg = svgRef.current;
        if (!p1 || !p2 || !svg) return;

        const rect = svg.getBoundingClientRect();
        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        if (session.startDistance <= 1) return;

        const nextZoom = clampZoom(session.startZoom * (dist / session.startDistance));
        const nextScale = nextZoom * BASE_PX_PER_CM;
        const midScreenX = (p1.x + p2.x) / 2 - rect.left;
        const midScreenY = (p1.y + p2.y) / 2 - rect.top;

        const ui = useUiStore.getState();
        ui.setZoom(nextZoom);
        ui.setPan({
          x: midScreenX - session.anchorWorldX * nextScale,
          y: midScreenY - session.anchorWorldY * nextScale,
        });
        return;
      }

      if (session.pointerId !== e.pointerId) return;

      if (session.kind === 'pan') {
        const dx = e.clientX - session.startClientX;
        const dy = e.clientY - session.startClientY;
        if (!session.moved && Math.hypot(dx, dy) >= CLICK_DRAG_THRESHOLD_PX) {
          session.moved = true;
        }
        useUiStore.getState().setPan({
          x: session.startPanX + dx,
          y: session.startPanY + dy,
        });
        return;
      }

      const worldPt = clientToWorld(e.clientX, e.clientY);

      if (session.kind === 'drag-item') {
        const layoutState = useLayoutStore.getState();
        const variant = getActiveVariant(layoutState);
        const item = variant.items.find((it) => it.id === session.itemId);
        if (!item) return;

        const rawX = session.startItemX + (worldPt.x - session.startWorldX);
        const rawY = session.startItemY + (worldPt.y - session.startWorldY);
        const disableSnap = e.altKey;
        setIsAltDragging(disableSnap);

        const snapped = computeSnappedPosition({
          item,
          rawX,
          rawY,
          boundary: variant.boundary,
          otherItems: variant.items,
          mode: layoutState.project.mode,
          disableSnap,
        });

        setSnapGuides(snapped.guides);
        layoutState.previewUpdateItem(item.id, { x: snapped.x, y: snapped.y });
        return;
      }

      if (session.kind === 'resize-item') {
        const layoutState = useLayoutStore.getState();
        const mode = layoutState.project.mode;
        const step = e.altKey ? 0.5 : mode === 'room' ? 5 : 1;
        setIsAltDragging(e.altKey);

        const dxWorld = worldPt.x - session.startWorldX;
        const dyWorld = worldPt.y - session.startWorldY;
        const rad = (session.rotation * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);

        // Project world delta into item's local rotated basis
        const localDx = dxWorld * cos + dyWorld * sin;
        const localDy = -dxWorld * sin + dyWorld * cos;

        const halfW = session.startWidth / 2;
        const halfD = session.startDepth / 2;

        let left = -halfW;
        let right = halfW;
        let top = -halfD;
        let bottom = halfD;

        const h = session.handle;
        const affectsWest = h === 'nw' || h === 'w' || h === 'sw';
        const affectsEast = h === 'ne' || h === 'e' || h === 'se';
        const affectsNorth = h === 'nw' || h === 'n' || h === 'ne';
        const affectsSouth = h === 'sw' || h === 's' || h === 'se';

        if (affectsWest) {
          const targetWidth = snapDimension(session.startWidth - localDx, step);
          const clampedW = Math.min(
            MAX_ITEM_DIMENSION_CM,
            Math.max(session.minWidth, targetWidth),
          );
          left = right - clampedW;
        } else if (affectsEast) {
          const targetWidth = snapDimension(session.startWidth + localDx, step);
          const clampedW = Math.min(
            MAX_ITEM_DIMENSION_CM,
            Math.max(session.minWidth, targetWidth),
          );
          right = left + clampedW;
        }

        if (affectsNorth) {
          const targetDepth = snapDimension(session.startDepth - localDy, step);
          const clampedD = Math.min(
            MAX_ITEM_DIMENSION_CM,
            Math.max(session.minDepth, targetDepth),
          );
          top = bottom - clampedD;
        } else if (affectsSouth) {
          const targetDepth = snapDimension(session.startDepth + localDy, step);
          const clampedD = Math.min(
            MAX_ITEM_DIMENSION_CM,
            Math.max(session.minDepth, targetDepth),
          );
          bottom = top + clampedD;
        }

        const newWidth = roundHalf(right - left);
        const newDepth = roundHalf(bottom - top);

        const localCenterShiftX = (left + right) / 2;
        const localCenterShiftY = (top + bottom) / 2;

        const startCenterX = session.startX + halfW;
        const startCenterY = session.startY + halfD;
        const newCenterX =
          startCenterX + localCenterShiftX * cos - localCenterShiftY * sin;
        const newCenterY =
          startCenterY + localCenterShiftX * sin + localCenterShiftY * cos;

        layoutState.previewUpdateItem(session.itemId, {
          x: roundHalf(newCenterX - newWidth / 2),
          y: roundHalf(newCenterY - newDepth / 2),
          width: newWidth,
          depth: newDepth,
        });
        return;
      }

      if (session.kind === 'rotate-item') {
        const dx = worldPt.x - session.center.x;
        const dy = worldPt.y - session.center.y;
        const rawDeg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        const nextRotation = snapRotationAngle(rawDeg, e.shiftKey, e.altKey);
        setRotatingAngle(nextRotation);
        useLayoutStore
          .getState()
          .previewUpdateItem(session.itemId, { rotation: nextRotation });
        return;
      }

      if (session.kind === 'drag-opening') {
        const layoutState = useLayoutStore.getState();
        const variant = getActiveVariant(layoutState);
        const deltaAlong =
          (worldPt.x - session.startWorldX) * session.tx +
          (worldPt.y - session.startWorldY) * session.ty;
        const step = e.altKey ? 0.5 : 5;
        setIsAltDragging(e.altKey);

        const candidateOffset = snapDimension(session.startOffset + deltaAlong, step);
        const clamped = clampOpeningOffset(
          {
            wall: session.wall,
            offset: candidateOffset,
            width: session.width,
          },
          variant.boundary,
        );
        layoutState.previewUpdateOpening(session.openingId, {
          offset: roundHalf(clamped),
        });
      }
    };

    const onPointerUpOrCancel = (e: PointerEvent) => {
      activePointersRef.current.delete(e.pointerId);

      const session = sessionRef.current;
      if (!session) return;

      if (session.kind === 'pinch') {
        if (activePointersRef.current.size < 2) {
          endSession('commit');
        }
        return;
      }

      if (session.pointerId !== e.pointerId) return;

      if (
        e.type === 'pointerup' &&
        session.kind === 'pan' &&
        session.clearSelectionOnClick &&
        !session.moved
      ) {
        useUiStore.getState().clearSelection();
      }

      endSession(e.type === 'pointercancel' ? 'cancel' : 'commit');
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUpOrCancel);
    window.addEventListener('pointercancel', onPointerUpOrCancel);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUpOrCancel);
      window.removeEventListener('pointercancel', onPointerUpOrCancel);
    };
  }, [clientToWorld, endSession, svgRef]);

  const registerPointerAndCheckPinch = useCallback(
    (e: React.PointerEvent<Element>): boolean => {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointersRef.current.size === 2) {
        // Cancel any single-finger drag before transitioning into two-finger pinch
        if (sessionRef.current) {
          endSession('cancel');
        }
        const pts = Array.from(activePointersRef.current.values());
        const p1 = pts[0];
        const p2 = pts[1];
        const svg = svgRef.current;
        if (!p1 || !p2 || !svg) return true;

        const rect = svg.getBoundingClientRect();
        const ui = useUiStore.getState();
        const scale = ui.zoom * BASE_PX_PER_CM;
        const midScreenX = (p1.x + p2.x) / 2 - rect.left;
        const midScreenY = (p1.y + p2.y) / 2 - rect.top;

        sessionRef.current = {
          kind: 'pinch',
          startDistance: Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
          startZoom: ui.zoom,
          anchorWorldX: (midScreenX - ui.pan.x) / scale,
          anchorWorldY: (midScreenY - ui.pan.y) / scale,
        };
        setInteractionKind('pinch');
        return true;
      }

      return false;
    },
    [endSession, svgRef],
  );

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (registerPointerAndCheckPinch(e)) return;

      const isMiddle = e.button === 1;
      const isPrimary = e.button === 0;
      if (!isMiddle && !isPrimary) return;

      if (isMiddle) {
        e.preventDefault();
      }

      const ui = useUiStore.getState();
      sessionRef.current = {
        kind: 'pan',
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: ui.pan.x,
        startPanY: ui.pan.y,
        clearSelectionOnClick: isPrimary && !spacePressedRef.current,
        moved: false,
      };
      setInteractionKind('pan');
    },
    [registerPointerAndCheckPinch],
  );

  const handleItemPointerDown = useCallback(
    (e: React.PointerEvent<SVGGElement>, item: PlacedItem) => {
      if (e.button === 1 || spacePressedRef.current) {
        // Allow middle-mouse or Space+drag pan right through items
        return;
      }
      if (e.button !== 0) return;
      e.stopPropagation();

      if (registerPointerAndCheckPinch(e)) return;

      const ui = useUiStore.getState();
      ui.selectItem(item.id);
      ui.setFocusedIssueId(null);

      if (item.locked) return;

      const worldPt = clientToWorld(e.clientX, e.clientY);
      useLayoutStore.getState().beginInteraction();

      sessionRef.current = {
        kind: 'drag-item',
        pointerId: e.pointerId,
        itemId: item.id,
        startWorldX: worldPt.x,
        startWorldY: worldPt.y,
        startItemX: item.x,
        startItemY: item.y,
      };
      setInteractionKind('drag-item');
    },
    [clientToWorld, registerPointerAndCheckPinch],
  );

  const handleResizePointerDown = useCallback(
    (
      e: React.PointerEvent<SVGElement>,
      item: PlacedItem,
      handle: ResizeHandleId,
    ) => {
      if (e.button !== 0 || spacePressedRef.current || item.locked) return;
      e.stopPropagation();

      if (registerPointerAndCheckPinch(e)) return;

      const preset = getPresetById(item.presetId);
      const minWidth = preset
        ? Math.max(MIN_ITEM_DIMENSION_CM, preset.minWidth)
        : MIN_ITEM_DIMENSION_CM;
      const minDepth = preset
        ? Math.max(MIN_ITEM_DIMENSION_CM, preset.minDepth)
        : MIN_ITEM_DIMENSION_CM;

      const worldPt = clientToWorld(e.clientX, e.clientY);
      useLayoutStore.getState().beginInteraction();

      sessionRef.current = {
        kind: 'resize-item',
        pointerId: e.pointerId,
        itemId: item.id,
        handle,
        startWorldX: worldPt.x,
        startWorldY: worldPt.y,
        startX: item.x,
        startY: item.y,
        startWidth: item.width,
        startDepth: item.depth,
        rotation: item.rotation,
        minWidth,
        minDepth,
      };
      setInteractionKind('resize-item');
    },
    [clientToWorld, registerPointerAndCheckPinch],
  );

  const handleRotatePointerDown = useCallback(
    (e: React.PointerEvent<SVGElement>, item: PlacedItem) => {
      if (e.button !== 0 || spacePressedRef.current || item.locked) return;
      e.stopPropagation();

      if (registerPointerAndCheckPinch(e)) return;

      useLayoutStore.getState().beginInteraction();
      sessionRef.current = {
        kind: 'rotate-item',
        pointerId: e.pointerId,
        itemId: item.id,
        center: getItemCenter(item),
      };
      setRotatingAngle(Math.round(item.rotation));
      setInteractionKind('rotate-item');
    },
    [registerPointerAndCheckPinch],
  );

  const handleOpeningPointerDown = useCallback(
    (e: React.PointerEvent<SVGGElement>, opening: WallOpening) => {
      if (e.button === 1 || spacePressedRef.current) return;
      if (e.button !== 0) return;
      e.stopPropagation();

      if (registerPointerAndCheckPinch(e)) return;

      const ui = useUiStore.getState();
      ui.selectOpening(opening.id);
      ui.setFocusedIssueId(null);

      const layoutState = useLayoutStore.getState();
      const variant = getActiveVariant(layoutState);
      const seg = getWallSegments(variant.boundary).find((s) => s.side === opening.wall);
      if (!seg || seg.length <= 0) return;

      const tx = (seg.end.x - seg.start.x) / seg.length;
      const ty = (seg.end.y - seg.start.y) / seg.length;
      const worldPt = clientToWorld(e.clientX, e.clientY);

      layoutState.beginInteraction();

      sessionRef.current = {
        kind: 'drag-opening',
        pointerId: e.pointerId,
        openingId: opening.id,
        wall: opening.wall,
        width: opening.width,
        startWorldX: worldPt.x,
        startWorldY: worldPt.y,
        startOffset: opening.offset,
        tx,
        ty,
      };
      setInteractionKind('drag-opening');
    },
    [clientToWorld, registerPointerAndCheckPinch],
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (!e.dataTransfer.types.includes(PRESET_DRAG_MIME)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setIsDragOverPreset(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragOverPreset(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      setIsDragOverPreset(false);
      const presetId = e.dataTransfer.getData(PRESET_DRAG_MIME);
      if (!presetId) return;
      e.preventDefault();

      const preset = getPresetById(presetId);
      if (!preset) return;

      const worldPt = clientToWorld(e.clientX, e.clientY);
      const layoutState = useLayoutStore.getState();
      const uiState = useUiStore.getState();
      const variant = getActiveVariant(layoutState);

      const rawX = worldPt.x - preset.defaultWidth / 2;
      const rawY = worldPt.y - preset.defaultDepth / 2;
      const draftItem = createPlacedItemFromPreset(preset, {
        id: 'draft-drop',
        x: rawX,
        y: rawY,
        locale: uiState.locale,
      });

      const snapped = computeSnappedPosition({
        item: draftItem,
        rawX,
        rawY,
        boundary: variant.boundary,
        otherItems: variant.items,
        mode: layoutState.project.mode,
      });

      const { id: _unusedId, ...newItemInput } = draftItem;
      void _unusedId;
      const createdId = layoutState.addItem({
        ...newItemInput,
        x: snapped.x,
        y: snapped.y,
      });

      uiState.selectItem(createdId);
      uiState.setFocusedIssueId(null);
      uiState.showToast(t(uiState.locale).toasts.itemAdded, 'info');
    },
    [clientToWorld],
  );

  return {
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
  };
}
