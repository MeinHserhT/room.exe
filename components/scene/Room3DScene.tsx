'use client';

import React, {
  Component,
  type DragEvent,
  type ErrorInfo,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { AlertTriangle } from 'lucide-react';
import {
  createPlacedItemFromPreset,
  getPresetById,
} from '@/lib/catalog';
import {
  BASE_GRID_CM,
  evaluateVolumetricPlacement,
  findBestPlacementForNewItem,
  getItemCenter,
  getItemEffectiveTileSize,
  getItemFootprint,
  getItemPlacementZone,
  getItemSurfaceProfile,
  getOpeningGeometry,
  getWallSegments,
  itemToTileTopLeft,
  snapCoordToGridStep,
  type GridStepCm,
  type SnapGuideLine,
  type VolumetricPlacementEvaluation,
} from '@/lib/geometry';
import type {
  LightingMood,
  PlacedItem,
  SpatialIssue,
  WallOpening,
} from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import {
  DEFAULT_ROOM_STYLE,
  getActiveVariant,
  useLayoutStore,
} from '@/store/useLayoutStore';
import { useUiStore, type SceneTool } from '@/store/useUiStore';
import { AnimeFurnitureMesh } from './AnimeFurnitureMesh';
import { AnimeLighting } from './AnimeLighting';
import {
  AnimeRoomShell,
  CM_PER_UNIT,
  createRoomCoordSystem,
  type RoomCoordSystem,
  type TileDragPreview,
} from './AnimeRoomShell';
import { CameraRig, type CameraFocusTarget } from './CameraRig';
import {
  type ActiveDrag3D,
  DragController3D,
  intersectFloorPlane,
  intersectHorizontalPlane,
} from './DragController3D';
import type { GridFocusBoxCm } from './LocalDragGrid';
import { SceneControlsHUD } from './SceneControlsHUD';

export interface Room3DSceneHandle {
  captureCanvasDataUrl: () => string | null;
}

export interface Room3DSceneProps {
  issues: SpatialIssue[];
  sceneHandleRef?: React.RefObject<Room3DSceneHandle | null>;
  onJumpToIssue?: (issue: SpatialIssue) => void;
}

const PRESET_DRAG_MIME = 'application/x-room-preset';
const DRAG_LIFT_METERS = 0.02;
const HOP_SPRING_OMEGA = 34;
const HOP_SPRING_STIFFNESS = HOP_SPRING_OMEGA * HOP_SPRING_OMEGA;
const HOP_SPRING_DAMPING = 2 * HOP_SPRING_OMEGA;
const HOP_IMPULSE_VELOCITY = 0.045 * Math.E * HOP_SPRING_OMEGA;
const HOP_MAX_OFFSET_M = 0.06;

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (target.isContentEditable) {
    return true;
  }
  return Boolean(target.closest('[contenteditable="true"]'));
}

// ---------------------------------------------------------------------------
// Graceful WebGL Error Boundary & Capability Probe
// ---------------------------------------------------------------------------

interface WebGLErrorBoundaryProps {
  title: string;
  hint: string;
  children: ReactNode;
}

interface WebGLErrorBoundaryState {
  hasError: boolean;
}

class WebGLErrorBoundary extends Component<
  WebGLErrorBoundaryProps,
  WebGLErrorBoundaryState
> {
  constructor(props: WebGLErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): WebGLErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    void _error;
    void _info;
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <WebGLFallbackPanel title={this.props.title} hint={this.props.hint} />
      );
    }
    return this.props.children;
  }
}

function WebGLFallbackPanel({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-canvas p-6">
      <div className="hud-surface flex max-w-md flex-col items-center gap-3 rounded-[var(--radius-panel)] p-6 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-status-warning-soft text-status-warning-text">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="text-[1rem] font-semibold text-ink">{title}</h2>
        <p className="text-[0.875rem] leading-relaxed text-muted">{hint}</p>
      </div>
    </div>
  );
}

function detectWebGLSupport(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl');
    return gl !== null;
  } catch {
    return false;
  }
}

function raycastCatalogTargetCm(
  ray: THREE.Ray,
  items: PlacedItem[],
  coord: RoomCoordSystem,
  trySurface: boolean,
  scratch = new THREE.Vector3()
): { x: number; y: number } | null {
  if (trySurface) {
    let bestHit: { x: number; y: number; distSq: number } | null = null;
    for (const other of items) {
      if (other.nonBlocking) continue;
      const profile = getItemSurfaceProfile(other);
      if (profile.topSurfaceCm === undefined) continue;
      const elevM = ((other.elevationCm ?? 0) + profile.topSurfaceCm) / CM_PER_UNIT;
      const hit = intersectHorizontalPlane(ray, elevM, scratch);
      if (!hit) continue;

      const hitCm = coord.worldToCm(hit.x, hit.z);
      const fp = getItemFootprint(other, BASE_GRID_CM);
      const minX = fp.col * fp.cellCm;
      const maxX = (fp.col + fp.cols) * fp.cellCm;
      const minY = fp.row * fp.cellCm;
      const maxY = (fp.row + fp.rows) * fp.cellCm;

      if (
        hitCm.x >= minX - 2 &&
        hitCm.x <= maxX + 2 &&
        hitCm.y >= minY - 2 &&
        hitCm.y <= maxY + 2
      ) {
        const distSq = ray.origin.distanceToSquared(hit);
        if (!bestHit || distSq < bestHit.distSq) {
          bestHit = { x: hitCm.x, y: hitCm.y, distSq };
        }
      }
    }
    if (bestHit) {
      return { x: bestHit.x, y: bestHit.y };
    }
  }

  const floorHit = intersectFloorPlane(ray, scratch);
  if (!floorHit) return null;
  return coord.worldToCm(floorHit.x, floorHit.z);
}

// ---------------------------------------------------------------------------
// Individual Interactive 3D Furniture Item Wrapper (with tactile drag lift & snap-hop)
// ---------------------------------------------------------------------------

interface InteractiveFurnitureNodeProps {
  item: PlacedItem;
  svgKind: string;
  worldX: number;
  worldY: number;
  worldZ: number;
  rotationY: number;
  tileCol: number;
  tileRow: number;
  gridStepCm: GridStepCm;
  lightingMood: LightingMood;
  sceneTool: SceneTool;
  spaceHeldRef: React.RefObject<boolean>;
  isSelected: boolean;
  isDraggingThis: boolean;
  issueSeverity: 'error' | 'warning' | null;
  onPointerDown: (item: PlacedItem, e: ThreeEvent<PointerEvent>) => void;
  onSelectOnly: (itemId: string) => void;
  onHoverChange: (hoveringDraggable: boolean) => void;
}

function InteractiveFurnitureNode({
  item,
  svgKind,
  worldX,
  worldY,
  worldZ,
  rotationY,
  tileCol,
  tileRow,
  gridStepCm,
  lightingMood,
  sceneTool,
  spaceHeldRef,
  isSelected,
  isDraggingThis,
  issueSeverity,
  onPointerDown,
  onSelectOnly,
  onHoverChange,
}: InteractiveFurnitureNodeProps) {
  const liftGroupRef = useRef<THREE.Group | null>(null);
  const currentLiftRef = useRef(0);
  const hopOffsetRef = useRef(0);
  const hopVelocityRef = useRef(0);
  const prevTileRef = useRef<{ col: number; row: number } | null>(null);
  const tapStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!isDraggingThis) {
      prevTileRef.current = null;
      return;
    }
    const prev = prevTileRef.current;
    if (gridStepCm === 25 && prev && (prev.col !== tileCol || prev.row !== tileRow)) {
      hopVelocityRef.current = HOP_IMPULSE_VELOCITY;
    }
    prevTileRef.current = { col: tileCol, row: tileRow };
  }, [isDraggingThis, tileCol, tileRow, gridStepCm]);

  useFrame((_, delta) => {
    const group = liftGroupRef.current;
    if (!group) return;

    const dt = Math.min(delta, 0.05);
    const targetLift = isDraggingThis ? DRAG_LIFT_METERS : 0;
    const diff = targetLift - currentLiftRef.current;
    const liftMoving = Math.abs(diff) >= 0.0004;
    if (liftMoving) {
      const alpha = 1 - Math.exp(-dt * 16);
      currentLiftRef.current += diff * alpha;
    } else if (currentLiftRef.current !== targetLift) {
      currentLiftRef.current = targetLift;
    }

    const hopActive =
      Math.abs(hopOffsetRef.current) > 0.0002 || Math.abs(hopVelocityRef.current) > 0.002;
    if (hopActive) {
      const steps = Math.max(1, Math.ceil(dt / 0.005));
      const subDt = dt / steps;
      for (let i = 0; i < steps; i++) {
        const accel =
          -HOP_SPRING_STIFFNESS * hopOffsetRef.current -
          HOP_SPRING_DAMPING * hopVelocityRef.current;
        hopVelocityRef.current += accel * subDt;
        hopOffsetRef.current += hopVelocityRef.current * subDt;
        if (hopOffsetRef.current < 0) {
          hopOffsetRef.current = 0;
          hopVelocityRef.current = 0;
          break;
        }
        if (hopOffsetRef.current > HOP_MAX_OFFSET_M) {
          hopOffsetRef.current = HOP_MAX_OFFSET_M;
          if (hopVelocityRef.current > 0) hopVelocityRef.current = 0;
        }
      }
    } else if (hopOffsetRef.current !== 0 || hopVelocityRef.current !== 0) {
      hopOffsetRef.current = 0;
      hopVelocityRef.current = 0;
    }

    const nextY = currentLiftRef.current + hopOffsetRef.current;
    if (group.position.y !== nextY) {
      group.position.y = nextY;
    }
  });

  return (
    <group
      position={[worldX, worldY, worldZ]}
      rotation={[0, rotationY, 0]}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        if (sceneTool === 'orbit' || e.shiftKey || spaceHeldRef.current) return;
        if (item.nonBlocking && !isSelected) {
          tapStartRef.current = { x: e.clientX, y: e.clientY };
          return;
        }
        e.stopPropagation();
        onPointerDown(item, e);
      }}
      onPointerUp={(e) => {
        if (e.button !== 0 || !tapStartRef.current) return;
        const start = tapStartRef.current;
        tapStartRef.current = null;
        if (sceneTool === 'orbit' || e.shiftKey || spaceHeldRef.current) return;
        const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
        if (dist < 6) {
          e.stopPropagation();
          onSelectOnly(item.id);
        }
      }}
      onPointerOver={(e) => {
        if (sceneTool === 'orbit' || spaceHeldRef.current) return;
        if (item.nonBlocking && !isSelected) return;
        e.stopPropagation();
        onHoverChange(!item.locked);
      }}
      onPointerOut={(e) => {
        if (sceneTool === 'orbit' || spaceHeldRef.current) return;
        if (item.nonBlocking && !isSelected) return;
        e.stopPropagation();
        onHoverChange(false);
      }}
    >
      <group ref={liftGroupRef}>
        <AnimeFurnitureMesh
          item={item}
          svgKind={svgKind}
          lightingMood={lightingMood}
          isSelected={isSelected}
          issueSeverity={issueSeverity}
        />
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Main Room3DScene Component
// ---------------------------------------------------------------------------

export function Room3DScene({
  issues,
  sceneHandleRef,
  onJumpToIssue,
}: Room3DSceneProps) {
  const project = useLayoutStore((s) => s.project);
  const activeVariant = useMemo(() => getActiveVariant({ project }), [project]);
  const roomStyle = activeVariant.roomStyle ?? DEFAULT_ROOM_STYLE;

  const locale = useUiStore((s) => s.locale);
  const selectedItemId = useUiStore((s) => s.selectedItemId);
  const selectedOpeningId = useUiStore((s) => s.selectedOpeningId);
  const showGrid = useUiStore((s) => s.showGrid);
  const gridStepCm = useUiStore((s) => s.gridStepCm);
  const showIssues = useUiStore((s) => s.showIssues);
  const showClearance = useUiStore((s) => s.showClearance);
  const cameraPreset = useUiStore((s) => s.cameraPreset);
  const cameraResetCount = useUiStore((s) => s.cameraResetCount);
  const cameraOrbitStep = useUiStore((s) => s.cameraOrbitStep);
  const sceneTool = useUiStore((s) => s.sceneTool);
  const isDragging3D = useUiStore((s) => s.isDragging3D);
  const draggingCatalogPresetId = useUiStore((s) => s.draggingCatalogPresetId);

  const tr = getTranslations(locale);
  const coord = useMemo(
    () => createRoomCoordSystem(activeVariant.boundary),
    [activeVariant.boundary]
  );
  const roomWallPositions = useMemo(() => {
    const wallSegs = getWallSegments(activeVariant.boundary);
    return {
      wallXs: Array.from(
        new Set(wallSegs.filter((s) => s.orientation === 'vertical').map((s) => s.start.x))
      ),
      wallYs: Array.from(
        new Set(wallSegs.filter((s) => s.orientation === 'horizontal').map((s) => s.start.y))
      ),
    };
  }, [activeVariant.boundary]);

  // Track held Spacebar for temporary camera orbit override over furniture/openings
  const spaceHeldRef = useRef(false);
  const [isSpacePanning, setIsSpacePanning] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      if (!spaceHeldRef.current) {
        spaceHeldRef.current = true;
        setIsSpacePanning(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (spaceHeldRef.current) {
        spaceHeldRef.current = false;
        setIsSpacePanning(false);
      }
    };
    const handleBlur = () => {
      if (spaceHeldRef.current) {
        spaceHeldRef.current = false;
        setIsSpacePanning(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  // Keep HUD daylight/night theme synchronized with the active room lighting mood
  useEffect(() => {
    useUiStore.getState().syncThemeFromLightingMood(roomStyle.lightingMood);
  }, [roomStyle.lightingMood]);

  // WebGL support detection (safe for SSR)
  const [webglAvailable, setWebglAvailable] = useState(true);
  useEffect(() => {
    setWebglAvailable(detectWebGLSupport());
  }, []);

  // Three.js renderer / camera / scene refs for snapshot capture & HTML5 drag-drop raycasting
  const glRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.Camera | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const catalogRaycasterRef = useRef(new THREE.Raycaster());
  const catalogNdcRef = useRef(new THREE.Vector2());
  const catalogHitRef = useRef(new THREE.Vector3());
  const lastCatalogCenterCmRef = useRef<{ x: number; y: number } | null>(null);
  const lastCatalogPreviewKeyRef = useRef<string | null>(null);

  // Expose captureCanvasDataUrl handle to parent / ExportModal
  useEffect(() => {
    if (!sceneHandleRef) return;
    sceneHandleRef.current = {
      captureCanvasDataUrl: () => {
        const gl = glRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!gl || !scene || !camera) return null;
        if (gl.domElement.width <= 0 || gl.domElement.height <= 0) return null;
        try {
          gl.render(scene, camera);
          const dataUrl = gl.domElement.toDataURL('image/png');
          return dataUrl.startsWith('data:image/') ? dataUrl : null;
        } catch {
          return null;
        }
      },
    };
    return () => {
      sceneHandleRef.current = null;
    };
  }, [sceneHandleRef]);

  // Direct 3D drag state, live snap guide lines & discrete tile drag preview
  const [activeDrag, setActiveDrag] = useState<ActiveDrag3D | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuideLine[]>([]);
  const [tileDragPreview, setTileDragPreview] = useState<TileDragPreview | null>(null);
  const [catalogTilePreview, setCatalogTilePreview] = useState<TileDragPreview | null>(null);
  const [hoverDraggable, setHoverDraggable] = useState(false);
  const [isCatalogDragOver, setIsCatalogDragOver] = useState(false);
  const [catalogDragFocusCm, setCatalogDragFocusCm] = useState<GridFocusBoxCm | null>(null);
  const [focusTarget, setFocusTarget] = useState<CameraFocusTarget | null>(null);
  const focusNonceRef = useRef(0);

  // Ensure catalog drag spotlight & preview always clear if user releases outside the canvas
  useEffect(() => {
    if (!isCatalogDragOver && !draggingCatalogPresetId) return;
    const clearCatalogDrag = () => {
      setIsCatalogDragOver(false);
      setCatalogDragFocusCm(null);
      setCatalogTilePreview(null);
      lastCatalogCenterCmRef.current = null;
      lastCatalogPreviewKeyRef.current = null;
      useUiStore.getState().setDraggingCatalogPresetId(null);
    };
    window.addEventListener('dragend', clearCatalogDrag);
    return () => {
      window.removeEventListener('dragend', clearCatalogDrag);
    };
  }, [isCatalogDragOver, draggingCatalogPresetId]);

  // Map each item to its highest-priority spatial issue severity
  const itemIssueSeverityMap = useMemo(() => {
    const map = new Map<string, 'error' | 'warning'>();
    if (!showIssues) return map;
    for (const issue of issues) {
      for (const itemId of issue.itemIds) {
        if (map.get(itemId) === 'error') continue;
        map.set(itemId, issue.severity);
      }
    }
    return map;
  }, [issues, showIssues]);

  // Render non-blocking rugs first, floor furniture next, and elevated tabletop props above
  const orderedItems = useMemo(() => {
    const rugs: PlacedItem[] = [];
    const regular: PlacedItem[] = [];
    for (const item of activeVariant.items) {
      if (item.nonBlocking) rugs.push(item);
      else regular.push(item);
    }
    regular.sort((a, b) => (a.elevationCm ?? 0) - (b.elevationCm ?? 0));
    return [...rugs, ...regular];
  }, [activeVariant.items]);

  const handleItemPointerDown = useCallback(
    (item: PlacedItem, e: ThreeEvent<PointerEvent>) => {
      const ui = useUiStore.getState();
      ui.selectItem(item.id);
      if (item.locked) return;

      const originElevationCm = item.elevationCm ?? 0;
      const hit = intersectHorizontalPlane(e.ray, originElevationCm / CM_PER_UNIT);
      if (!hit) return;

      const hitCm = coord.worldToCm(hit.x, hit.z);
      const latestLayout = useLayoutStore.getState();
      const latestVariant = getActiveVariant(latestLayout);
      const originFootprint = getItemFootprint(item, BASE_GRID_CM);
      const originMinXCm = originFootprint.col * originFootprint.cellCm;
      const originMinYCm = originFootprint.row * originFootprint.cellCm;
      const startedOnSurface = Boolean(item.supportItemId) || originElevationCm > 0;
      const excludeChildIds = new Set<string>(
        latestVariant.items
          .filter((entry) => entry.supportItemId === item.id)
          .map((entry) => entry.id)
      );

      const initialEvaluation = evaluateVolumetricPlacement({
        item,
        minXCm: originMinXCm,
        minYCm: originMinYCm,
        boundary: latestVariant.boundary,
        otherItems: latestVariant.items,
        openings: latestVariant.openings,
        placementMode: startedOnSurface ? 'surface' : 'floor',
        excludeIds: excludeChildIds.size > 0 ? excludeChildIds : undefined,
      });

      latestLayout.beginInteraction();
      ui.setIsDragging3D(true);
      setTileDragPreview({
        itemId: item.id,
        originFootprint,
        originElevationCm,
        evaluation: initialEvaluation,
      });
      setActiveDrag({
        kind: 'item',
        itemId: item.id,
        originFootprint,
        originElevationCm,
        originSupportItemId: item.supportItemId,
        startedOnSurface,
        excludeChildIds,
        initialEvaluation,
        offsetMinXCm: originMinXCm - hitCm.x,
        offsetMinYCm: originMinYCm - hitCm.y,
      });
    },
    [coord]
  );

  const handleOpeningPointerDown = useCallback(
    (opening: WallOpening, e: ThreeEvent<PointerEvent>) => {
      const ui = useUiStore.getState();
      ui.selectOpening(opening.id);

      const hit = intersectFloorPlane(e.ray);
      if (!hit) return;

      const segment = getWallSegments(activeVariant.boundary).find(
        (seg) => seg.side === opening.wall
      );
      if (!segment || segment.length <= 0) return;

      const hitCm = coord.worldToCm(hit.x, hit.z);
      const tx = (segment.end.x - segment.start.x) / segment.length;
      const ty = (segment.end.y - segment.start.y) / segment.length;
      const projCm =
        (hitCm.x - segment.start.x) * tx + (hitCm.y - segment.start.y) * ty;

      useLayoutStore.getState().beginInteraction();
      ui.setIsDragging3D(true);
      setActiveDrag({
        kind: 'opening',
        openingId: opening.id,
        wall: opening.wall,
        grabDeltaCm: opening.offset - projCm,
      });
    },
    [activeVariant.boundary, coord]
  );

  const handleItemSelectOnly = useCallback((itemId: string) => {
    useUiStore.getState().selectItem(itemId);
  }, []);

  const handleOpeningSelect = useCallback((openingId: string) => {
    useUiStore.getState().selectOpening(openingId);
  }, []);

  const handleFloorClick = useCallback(() => {
    useUiStore.getState().clearSelection();
  }, []);

  const handleEndDrag = useCallback(() => {
    setActiveDrag(null);
    setTileDragPreview(null);
    setHoverDraggable(false);
  }, []);

  const handleJumpToIssue = useCallback(
    (issue: SpatialIssue) => {
      if (onJumpToIssue) {
        onJumpToIssue(issue);
      } else {
        const ui = useUiStore.getState();
        ui.setFocusedIssueId(issue.id);
        if (issue.itemIds[0]) {
          ui.selectItem(issue.itemIds[0]);
        } else if (issue.openingId) {
          ui.selectOpening(issue.openingId);
        }
      }

      // Gently pan the 3D camera toward the offending item or opening
      if (issue.itemIds[0]) {
        const targetItem = activeVariant.items.find(
          (item) => item.id === issue.itemIds[0]
        );
        if (targetItem) {
          const center = getItemCenter(targetItem);
          focusNonceRef.current += 1;
          setFocusTarget({ xCm: center.x, yCm: center.y, nonce: focusNonceRef.current });
          return;
        }
      }

      if (issue.openingId) {
        const targetOpening = activeVariant.openings.find(
          (op) => op.id === issue.openingId
        );
        if (targetOpening) {
          const geom = getOpeningGeometry(targetOpening, activeVariant.boundary);
          if (geom) {
            focusNonceRef.current += 1;
            setFocusTarget({
              xCm: (geom.start.x + geom.end.x) / 2,
              yCm: (geom.start.y + geom.end.y) / 2,
              nonce: focusNonceRef.current,
            });
          }
        }
      }
    },
    [onJumpToIssue, activeVariant.items, activeVariant.openings, activeVariant.boundary]
  );

  // HTML5 Drag-and-Drop from CatalogDrawer onto 3D tabletops or floor plane
  const handleDragOver = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      const activePresetId = useUiStore.getState().draggingCatalogPresetId;
      if (!e.dataTransfer.types.includes(PRESET_DRAG_MIME) && !activePresetId) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      setIsCatalogDragOver(true);

      const latestUi = useUiStore.getState();
      const latestLayout = useLayoutStore.getState();
      const latestVariant = getActiveVariant(latestLayout);
      const preset = activePresetId ? getPresetById(activePresetId) : undefined;

      const draftItem = preset
        ? {
            id: '__catalog-drag-preview__',
            presetId: preset.id,
            category: preset.category,
            width: preset.defaultWidth,
            depth: preset.defaultDepth,
            height: preset.defaultHeight,
            rotation: 0,
            placementZone: preset.placementZone,
            nonBlocking: preset.nonBlocking,
          }
        : null;

      const zone = draftItem ? getItemPlacementZone(draftItem) : 'floor';
      const trySurface =
        zone === 'surface'
          ? !e.altKey
          : zone === 'floor-or-surface'
            ? e.altKey
            : false;

      let targetCm: { x: number; y: number } | null = null;
      const gl = glRef.current;
      const camera = cameraRef.current;
      if (gl && camera) {
        const rect = gl.domElement.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const ndc = catalogNdcRef.current;
          ndc.set(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
          );
          const raycaster = catalogRaycasterRef.current;
          raycaster.setFromCamera(ndc, camera);
          targetCm = raycastCatalogTargetCm(
            raycaster.ray,
            latestVariant.items,
            coord,
            trySurface,
            catalogHitRef.current
          );
        }
      }

      if (!targetCm) {
        targetCm = lastCatalogCenterCmRef.current ?? {
          x: coord.centerXCm,
          y: coord.centerYCm,
        };
      }

      if (preset && draftItem) {
        const { effWidthCm, effDepthCm } = getItemEffectiveTileSize(draftItem, BASE_GRID_CM);
        const rawMinX = targetCm.x - effWidthCm / 2;
        const rawMinY = targetCm.y - effDepthCm / 2;
        const fineMinX = snapCoordToGridStep(
          rawMinX,
          effWidthCm,
          BASE_GRID_CM,
          roomWallPositions.wallXs
        );
        const fineMinY = snapCoordToGridStep(
          rawMinY,
          effDepthCm,
          BASE_GRID_CM,
          roomWallPositions.wallYs
        );
        const roomMinX = snapCoordToGridStep(
          rawMinX,
          effWidthCm,
          latestUi.gridStepCm,
          roomWallPositions.wallXs
        );
        const roomMinY = snapCoordToGridStep(
          rawMinY,
          effDepthCm,
          latestUi.gridStepCm,
          roomWallPositions.wallYs
        );

        const placementMode = trySurface ? 'surface' : 'floor';
        const previewKey = `${preset.id}:${fineMinX}:${fineMinY}:${roomMinX}:${roomMinY}:${placementMode}:${latestUi.gridStepCm}:${latestVariant.items.length}`;
        if (lastCatalogPreviewKeyRef.current !== previewKey) {
          lastCatalogPreviewKeyRef.current = previewKey;
          lastCatalogCenterCmRef.current = targetCm;

          let evaluation: VolumetricPlacementEvaluation;
          if (placementMode === 'surface') {
            const surfaceEval = evaluateVolumetricPlacement({
              item: draftItem,
              minXCm: fineMinX,
              minYCm: fineMinY,
              boundary: latestVariant.boundary,
              otherItems: latestVariant.items,
              openings: latestVariant.openings,
              placementMode: 'surface',
            });
            if (surfaceEval.onSurface || latestUi.gridStepCm === BASE_GRID_CM) {
              evaluation = surfaceEval;
            } else {
              evaluation = evaluateVolumetricPlacement({
                item: draftItem,
                minXCm: roomMinX,
                minYCm: roomMinY,
                boundary: latestVariant.boundary,
                otherItems: latestVariant.items,
                openings: latestVariant.openings,
                placementMode: 'surface',
              });
            }
          } else {
            evaluation = evaluateVolumetricPlacement({
              item: draftItem,
              minXCm: roomMinX,
              minYCm: roomMinY,
              boundary: latestVariant.boundary,
              otherItems: latestVariant.items,
              openings: latestVariant.openings,
              placementMode: 'floor',
            });
          }

          const fp = evaluation.footprint;
          setCatalogDragFocusCm({
            minX: fp.col * fp.cellCm,
            maxX: (fp.col + fp.cols) * fp.cellCm,
            minY: fp.row * fp.cellCm,
            maxY: (fp.row + fp.rows) * fp.cellCm,
          });
          setCatalogTilePreview({
            itemId: '__catalog-drag-preview__',
            originFootprint: fp,
            originElevationCm: evaluation.elevationCm,
            evaluation,
          });
        }
        return;
      }

      // Fallback spotlight when preset ID is unavailable before drop
      const prev = lastCatalogCenterCmRef.current;
      if (!prev || Math.hypot(targetCm.x - prev.x, targetCm.y - prev.y) >= 1) {
        lastCatalogCenterCmRef.current = { x: targetCm.x, y: targetCm.y };
        setCatalogDragFocusCm({
          minX: targetCm.x - 50,
          maxX: targetCm.x + 50,
          minY: targetCm.y - 50,
          maxY: targetCm.y + 50,
        });
      }
    },
    [coord, roomWallPositions]
  );

  const handleDragLeave = useCallback((e: DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsCatalogDragOver(false);
      setCatalogDragFocusCm(null);
      setCatalogTilePreview(null);
      lastCatalogCenterCmRef.current = null;
      lastCatalogPreviewKeyRef.current = null;
      if (!e.relatedTarget) {
        useUiStore.getState().setDraggingCatalogPresetId(null);
      }
    }
  }, []);

  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      const uiAtDrop = useUiStore.getState();
      const presetId =
        e.dataTransfer.getData(PRESET_DRAG_MIME) ||
        uiAtDrop.draggingCatalogPresetId ||
        '';
      setIsCatalogDragOver(false);
      setCatalogDragFocusCm(null);
      setCatalogTilePreview(null);
      lastCatalogCenterCmRef.current = null;
      lastCatalogPreviewKeyRef.current = null;
      uiAtDrop.setDraggingCatalogPresetId(null);
      if (!presetId) return;
      e.preventDefault();

      const preset = getPresetById(presetId);
      if (!preset) return;

      const latestState = useLayoutStore.getState();
      const latestVariant = getActiveVariant(latestState);
      const latestUi = useUiStore.getState();
      const latestTr = getTranslations(latestUi.locale);

      const draft = createPlacedItemFromPreset(preset, {
        id: 'drop-draft',
        x: 0,
        y: 0,
        locale: latestUi.locale,
      });

      const zone = getItemPlacementZone(draft);
      const trySurface =
        zone === 'surface'
          ? !e.altKey
          : zone === 'floor-or-surface'
            ? e.altKey
            : false;

      // Project screen drop point onto supporting tabletop or y = 0 floor plane
      let targetXCm = coord.centerXCm;
      let targetYCm = coord.centerYCm;
      const gl = glRef.current;
      const camera = cameraRef.current;

      if (gl && camera) {
        const rect = gl.domElement.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const ndc = new THREE.Vector2(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
          );
          const raycaster = new THREE.Raycaster();
          raycaster.setFromCamera(ndc, camera);
          const hitCm = raycastCatalogTargetCm(
            raycaster.ray,
            latestVariant.items,
            coord,
            trySurface
          );
          if (hitCm) {
            targetXCm = hitCm.x;
            targetYCm = hitCm.y;
          }
        }
      }

      const { effWidthCm, effDepthCm } = getItemEffectiveTileSize(draft, BASE_GRID_CM);
      const wallSegs = getWallSegments(latestVariant.boundary);
      const wallXs = Array.from(
        new Set(wallSegs.filter((s) => s.orientation === 'vertical').map((s) => s.start.x))
      );
      const wallYs = Array.from(
        new Set(wallSegs.filter((s) => s.orientation === 'horizontal').map((s) => s.start.y))
      );
      const rawMinX = targetXCm - effWidthCm / 2;
      const rawMinY = targetYCm - effDepthCm / 2;
      const fineMinX = snapCoordToGridStep(rawMinX, effWidthCm, BASE_GRID_CM, wallXs);
      const fineMinY = snapCoordToGridStep(rawMinY, effDepthCm, BASE_GRID_CM, wallYs);
      const roomMinX = snapCoordToGridStep(rawMinX, effWidthCm, latestUi.gridStepCm, wallXs);
      const roomMinY = snapCoordToGridStep(rawMinY, effDepthCm, latestUi.gridStepCm, wallYs);

      const placementMode = trySurface ? 'surface' : 'floor';
      let directEval = evaluateVolumetricPlacement({
        item: draft,
        minXCm: placementMode === 'surface' ? fineMinX : roomMinX,
        minYCm: placementMode === 'surface' ? fineMinY : roomMinY,
        boundary: latestVariant.boundary,
        otherItems: latestVariant.items,
        openings: latestVariant.openings,
        placementMode,
      });
      if (placementMode === 'surface' && !directEval.onSurface && latestUi.gridStepCm !== BASE_GRID_CM) {
        directEval = evaluateVolumetricPlacement({
          item: draft,
          minXCm: roomMinX,
          minYCm: roomMinY,
          boundary: latestVariant.boundary,
          otherItems: latestVariant.items,
          openings: latestVariant.openings,
          placementMode: 'surface',
        });
      }

      let finalPlacement: {
        x: number;
        y: number;
        elevationCm: number;
        supportItemId?: string;
      } | null = null;

      if (directEval.valid) {
        finalPlacement = {
          x: directEval.itemX,
          y: directEval.itemY,
          elevationCm: directEval.elevationCm,
          supportItemId: directEval.supportItemId,
        };
      } else {
        finalPlacement = findBestPlacementForNewItem({
          item: draft,
          boundary: latestVariant.boundary,
          otherItems: latestVariant.items,
          openings: latestVariant.openings,
          preferredCenterCm: { x: targetXCm, y: targetYCm },
        });
      }

      if (!finalPlacement) {
        latestUi.showToast(latestTr.tileGrid.placeNoSpace, 'error');
        return;
      }

      const { id: _ignoredDraftId, ...newItemPayload } = draft;
      void _ignoredDraftId;

      const createdId = latestState.addItem({
        ...newItemPayload,
        x: finalPlacement.x,
        y: finalPlacement.y,
        elevationCm: finalPlacement.elevationCm,
        supportItemId: finalPlacement.supportItemId,
      });
      latestUi.selectItem(createdId);
      latestUi.showToast(latestTr.toasts.itemAdded, 'success');
    },
    [coord]
  );

  const stageCursorClass = isDragging3D
    ? 'cursor-grabbing'
    : sceneTool === 'orbit' || isSpacePanning
      ? 'cursor-grab'
      : hoverDraggable
        ? 'cursor-grab'
        : 'cursor-default';

  return (
    <div
      className={`relative h-full w-full select-none overflow-hidden bg-canvas ${stageCursorClass}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Subtle drop target frame when dragging furniture from catalog */}
      {isCatalogDragOver && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2 z-30 rounded-[var(--radius-panel)] border-2 border-dashed border-accent bg-accent-soft/20"
        />
      )}

      {!webglAvailable ? (
        <WebGLFallbackPanel
          title={tr.scene3d.webglUnavailableTitle}
          hint={tr.scene3d.webglUnavailableHint}
        />
      ) : (
        <WebGLErrorBoundary
          title={tr.scene3d.webglUnavailableTitle}
          hint={tr.scene3d.webglUnavailableHint}
        >
          <Canvas
            shadows
            dpr={[1, 2]}
            camera={{ fov: 38, near: 0.05, far: 120 }}
            gl={{
              preserveDrawingBuffer: true,
              antialias: true,
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.05,
            }}
            onCreated={({ gl, camera, scene }) => {
              glRef.current = gl;
              cameraRef.current = camera;
              sceneRef.current = scene;
            }}
            onPointerMissed={() => {
              if (!activeDrag) {
                useUiStore.getState().clearSelection();
              }
            }}
          >
            <AnimeLighting
              lightingMood={roomStyle.lightingMood}
              boundary={activeVariant.boundary}
              openings={activeVariant.openings}
              items={activeVariant.items}
            />

            <AnimeRoomShell
              boundary={activeVariant.boundary}
              openings={activeVariant.openings}
              items={activeVariant.items}
              roomStyle={roomStyle}
              gridStepCm={gridStepCm}
              showGrid={showGrid}
              catalogDragFocusCm={catalogDragFocusCm}
              showIssues={showIssues}
              showClearance={showClearance}
              sceneTool={sceneTool}
              spaceHeldRef={spaceHeldRef}
              selectedItemId={selectedItemId}
              selectedOpeningId={selectedOpeningId}
              issues={issues}
              snapGuides={snapGuides}
              tileDragPreview={tileDragPreview ?? catalogTilePreview}
              cameraPreset={cameraPreset}
              onFloorClick={handleFloorClick}
              onOpeningPointerDown={handleOpeningPointerDown}
              onOpeningSelect={handleOpeningSelect}
            />

            <group name="anime-furniture-layer">
              {orderedItems.map((item) => {
                const center = getItemCenter(item);
                const [wx, wz] = coord.cmToWorld(center.x, center.y);
                const worldY = (item.elevationCm ?? 0) / CM_PER_UNIT;
                const rotY = coord.rotationDegToRad(item.rotation);
                const { col: tileCol, row: tileRow } = itemToTileTopLeft(item);
                const preset = getPresetById(item.presetId);
                const svgKind = preset?.svgKind ?? 'custom';
                const isDraggingThis =
                  activeDrag?.kind === 'item' && activeDrag.itemId === item.id;

                return (
                  <InteractiveFurnitureNode
                    key={item.id}
                    item={item}
                    svgKind={svgKind}
                    worldX={wx}
                    worldY={worldY}
                    worldZ={wz}
                    rotationY={rotY}
                    tileCol={tileCol}
                    tileRow={tileRow}
                    gridStepCm={gridStepCm}
                    lightingMood={roomStyle.lightingMood}
                    sceneTool={sceneTool}
                    spaceHeldRef={spaceHeldRef}
                    isSelected={selectedItemId === item.id}
                    isDraggingThis={isDraggingThis}
                    issueSeverity={itemIssueSeverityMap.get(item.id) ?? null}
                    onPointerDown={handleItemPointerDown}
                    onSelectOnly={handleItemSelectOnly}
                    onHoverChange={setHoverDraggable}
                  />
                );
              })}
            </group>

            <DragController3D
              boundary={activeVariant.boundary}
              items={activeVariant.items}
              openings={activeVariant.openings}
              activeDrag={activeDrag}
              onUpdateSnapGuides={setSnapGuides}
              onUpdateTilePreview={setTileDragPreview}
              onEndDrag={handleEndDrag}
            />

            <CameraRig
              boundary={activeVariant.boundary}
              cameraPreset={cameraPreset}
              cameraResetCount={cameraResetCount}
              cameraOrbitStep={cameraOrbitStep}
              isDragging3D={isDragging3D}
              focusTarget={focusTarget}
            />
          </Canvas>
        </WebGLErrorBoundary>
      )}

      <SceneControlsHUD issues={issues} onJumpToIssue={handleJumpToIssue} />
    </div>
  );
}

export default Room3DScene;
