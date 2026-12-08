'use client';

import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Edges, Line } from '@react-three/drei';
import {
  BASE_GRID_CM,
  clampOpeningOffset,
  getBoundaryPolygon,
  getBoundaryRects,
  getItemCenter,
  getItemCorners,
  getItemFootprint,
  getOpeningGeometry,
  getWallSegments,
  type EvaluatedTile,
  type GridStepCm,
  type OpeningGeometry,
  type SnapGuideLine,
  type TileFootprint,
  type VolumetricPlacementEvaluation,
  type WallSegment,
} from '@/lib/geometry';
import type {
  BoundaryShape,
  CameraPreset,
  LightingMood,
  PlacedItem,
  PointCm,
  RoomStyle,
  SpatialIssue,
  WallOpening,
  WallSide,
} from '@/lib/geometry/types';
import type { SceneTool } from '@/store/useUiStore';
import { LocalDragGrid, type GridFocusBoxCm } from './LocalDragGrid';
import {
  getAnimeInkColor,
  getFloorTexture,
  getToonGradientMap,
  getWallTexture,
  tintHex,
} from './toonMaterials';

// ---------------------------------------------------------------------------
// Shared 3D Coordinate System (1 Three.js unit = 100 cm = 1 meter)
// ---------------------------------------------------------------------------

export const CM_PER_UNIT = 100;
export const WALL_HEIGHT_M = 2.55;
export const WALL_THICKNESS_M = 0.12;
export const CUTAWAY_HEIGHT_M = 0.14;
export const PLINTH_HEIGHT_M = 0.16;

const DOOR_HEIGHT_M = 2.1;
const WINDOW_SILL_M = 0.85;
const WINDOW_TOP_M = 2.1;
const OUTLET_HEIGHT_M = 0.35;
const BASEBOARD_HEIGHT_M = 0.09;
const FLOOR_TILE_METERS = 1.6;

export interface RoomCoordSystem {
  centerXCm: number;
  centerYCm: number;
  widthM: number;
  depthM: number;
  diagonalM: number;
  cmToWorld: (xCm: number, yCm: number) => [number, number];
  worldToCm: (wx: number, wz: number) => { x: number; y: number };
  rotationDegToRad: (deg: number) => number;
}

export function createRoomCoordSystem(boundary: BoundaryShape): RoomCoordSystem {
  const centerXCm = boundary.width / 2;
  const centerYCm = boundary.height / 2;
  const widthM = Math.max(0.5, boundary.width / CM_PER_UNIT);
  const depthM = Math.max(0.5, boundary.height / CM_PER_UNIT);
  const diagonalM = Math.hypot(widthM, depthM);

  return {
    centerXCm,
    centerYCm,
    widthM,
    depthM,
    diagonalM,
    cmToWorld: (xCm: number, yCm: number): [number, number] => [
      (xCm - centerXCm) / CM_PER_UNIT,
      (yCm - centerYCm) / CM_PER_UNIT,
    ],
    worldToCm: (wx: number, wz: number): { x: number; y: number } => ({
      x: wx * CM_PER_UNIT + centerXCm,
      y: wz * CM_PER_UNIT + centerYCm,
    }),
    // 2D clockwise +deg (+x toward +y) maps to Three.js rotation-y = -(deg * PI) / 180 (+X toward +Z)
    rotationDegToRad: (deg: number): number => -(deg * Math.PI) / 180,
  };
}

// ---------------------------------------------------------------------------
// Wall Splitting Helpers (carves crisp real cutouts for doors & windows)
// ---------------------------------------------------------------------------

interface WallSpanPiece {
  key: string;
  startM: number;
  endM: number;
  yBottom: number;
  yTop: number;
  hasBaseboard: boolean;
}

interface WallSegmentPlan {
  segment: WallSegment;
  lengthM: number;
  /** World-space origin at segment start, inner wall face */
  originWorld: [number, number];
  /** World-space midpoint on inner wall face (for cutaway dot product) */
  midWorld: [number, number];
  /** Local-to-world Y rotation so local +X runs start->end and local +Z points inward */
  rotationY: number;
  /** True when local +X runs reversed (end->start) so local +Z points inward */
  flipNormal: boolean;
  /** Thickness nudge to avoid z-fighting at concave L-shape inner corners */
  thicknessM: number;
  /** Curbs visible even when cut away (y: 0 -> CUTAWAY_HEIGHT_M) */
  curbPieces: WallSpanPiece[];
  /** Upper wall slabs inside cutaway group (y relative to CUTAWAY_HEIGHT_M) */
  upperPieces: WallSpanPiece[];
  openingsOnWall: OpeningGeometry[];
}

interface CornerPillarPlan {
  key: string;
  x: number;
  z: number;
  wallSideA: WallSide;
  wallSideB: WallSide;
}

function buildWallSegmentPlan(
  segment: WallSegment,
  openings: OpeningGeometry[],
  coord: RoomCoordSystem
): WallSegmentPlan {
  const lengthM = segment.length / CM_PER_UNIT;
  const [sx, sz] = coord.cmToWorld(segment.start.x, segment.start.y);
  const [ex, ez] = coord.cmToWorld(segment.end.x, segment.end.y);
  const midWorld: [number, number] = [(sx + ex) / 2, (sz + ez) / 2];

  // Local +X is tangent along wall, local +Z is inwardNormal
  const tx = (segment.end.x - segment.start.x) / Math.max(1e-4, segment.length);
  const ty = (segment.end.y - segment.start.y) / Math.max(1e-4, segment.length);
  // In Three.js rotation-y: local +X maps to (cos a, 0, -sin a), local +Z maps to (sin a, 0, cos a)
  const rotationY = Math.atan2(-ty, tx);

  // Check if local +Z aligns with inwardNormal or -inwardNormal
  const localZWorldX = Math.sin(rotationY);
  const localZWorldZ = Math.cos(rotationY);
  const dotCheck =
    localZWorldX * segment.inwardNormal.x + localZWorldZ * segment.inwardNormal.y;
  const flipNormal = dotCheck < 0;

  // For segments where local +Z would point outward (bottom and right walls),
  // use reverse direction along wall so local +Z ALWAYS points inward into the room.
  const finalRotationY = flipNormal ? rotationY + Math.PI : rotationY;
  const originWorld: [number, number] = flipNormal ? [ex, ez] : [sx, sz];

  const mappedOpenings = openings
    .map((geom) => {
      const startM = geom.offset / CM_PER_UNIT;
      const widthM = geom.width / CM_PER_UNIT;
      const localStartM = flipNormal ? Math.max(0, lengthM - (startM + widthM)) : startM;
      const localEndM = Math.min(lengthM, localStartM + widthM);
      return { geom, localStartM, localEndM };
    })
    .filter((entry) => entry.localEndM - entry.localStartM > 0.02)
    .sort((a, b) => a.localStartM - b.localStartM);

  const structuralOpenings = mappedOpenings.filter(
    (entry) => entry.geom.opening.kind === 'door' || entry.geom.opening.kind === 'window'
  );

  const curbPieces: WallSpanPiece[] = [];
  const upperPieces: WallSpanPiece[] = [];

  let cursor = 0;
  let pieceIdx = 0;

  for (const entry of structuralOpenings) {
    const oStart = Math.max(cursor, entry.localStartM);
    const oEnd = Math.min(lengthM, entry.localEndM);
    if (oStart > cursor + 0.005) {
      curbPieces.push({
        key: `curb-solid-${pieceIdx}`,
        startM: cursor,
        endM: oStart,
        yBottom: 0,
        yTop: CUTAWAY_HEIGHT_M,
        hasBaseboard: true,
      });
      upperPieces.push({
        key: `upper-solid-${pieceIdx}`,
        startM: cursor,
        endM: oStart,
        yBottom: CUTAWAY_HEIGHT_M,
        yTop: WALL_HEIGHT_M,
        hasBaseboard: false,
      });
      pieceIdx += 1;
    }

    if (oEnd > oStart + 0.005) {
      if (entry.geom.opening.kind === 'window') {
        curbPieces.push({
          key: `curb-win-${pieceIdx}`,
          startM: oStart,
          endM: oEnd,
          yBottom: 0,
          yTop: CUTAWAY_HEIGHT_M,
          hasBaseboard: true,
        });
        upperPieces.push({
          key: `upper-win-low-${pieceIdx}`,
          startM: oStart,
          endM: oEnd,
          yBottom: CUTAWAY_HEIGHT_M,
          yTop: WINDOW_SILL_M,
          hasBaseboard: false,
        });
        upperPieces.push({
          key: `upper-win-top-${pieceIdx}`,
          startM: oStart,
          endM: oEnd,
          yBottom: WINDOW_TOP_M,
          yTop: WALL_HEIGHT_M,
          hasBaseboard: false,
        });
      } else {
        // Door: low timber threshold only, lintel above 2.10m
        upperPieces.push({
          key: `upper-door-top-${pieceIdx}`,
          startM: oStart,
          endM: oEnd,
          yBottom: DOOR_HEIGHT_M,
          yTop: WALL_HEIGHT_M,
          hasBaseboard: false,
        });
      }
      pieceIdx += 1;
    }

    cursor = Math.max(cursor, oEnd);
  }

  if (cursor < lengthM - 0.005) {
    curbPieces.push({
      key: `curb-tail-${pieceIdx}`,
      startM: cursor,
      endM: lengthM,
      yBottom: 0,
      yTop: CUTAWAY_HEIGHT_M,
      hasBaseboard: true,
    });
    upperPieces.push({
      key: `upper-tail-${pieceIdx}`,
      startM: cursor,
      endM: lengthM,
      yBottom: CUTAWAY_HEIGHT_M,
      yTop: WALL_HEIGHT_M,
      hasBaseboard: false,
    });
  }

  const thicknessM =
    segment.side === 'inner-h' ? WALL_THICKNESS_M - 0.003 : WALL_THICKNESS_M;

  return {
    segment,
    lengthM,
    originWorld,
    midWorld,
    rotationY: finalRotationY,
    flipNormal,
    thicknessM,
    curbPieces,
    upperPieces,
    openingsOnWall: openings,
  };
}

function buildConvexCornerPillars(
  segments: WallSegment[],
  coord: RoomCoordSystem
): CornerPillarPlan[] {
  const pillars: CornerPillarPlan[] = [];
  const keySet = new Set<string>();

  for (let i = 0; i < segments.length; i++) {
    const a = segments[i];
    if (!a) continue;
    for (let j = i + 1; j < segments.length; j++) {
      const b = segments[j];
      if (!b || a.orientation === b.orientation) continue;

      const endpointsA = [a.start, a.end];
      const endpointsB = [b.start, b.end];
      let shared: PointCm | null = null;
      for (const pa of endpointsA) {
        for (const pb of endpointsB) {
          if (Math.abs(pa.x - pb.x) < 0.01 && Math.abs(pa.y - pb.y) < 0.01) {
            shared = pa;
            break;
          }
        }
        if (shared) break;
      }
      if (!shared) continue;

      // Determine whether this corner is convex (exterior 90 deg) vs concave (re-entrant 270 deg)
      // At a convex corner, the midpoint along segment A steps along B's inwardNormal.
      const midA = { x: (a.start.x + a.end.x) / 2, y: (a.start.y + a.end.y) / 2 };
      const vecFromCorner = { x: midA.x - shared.x, y: midA.y - shared.y };
      const dotInward =
        vecFromCorner.x * b.inwardNormal.x + vecFromCorner.y * b.inwardNormal.y;
      if (dotInward <= 0) continue; // Concave inner corner: wall slabs already overlap

      const outAX = -a.inwardNormal.x;
      const outAZ = -a.inwardNormal.y;
      const outBX = -b.inwardNormal.x;
      const outBZ = -b.inwardNormal.y;
      const [vx, vz] = coord.cmToWorld(shared.x, shared.y);

      const px = vx + (outAX + outBX) * (WALL_THICKNESS_M / 2);
      const pz = vz + (outAZ + outBZ) * (WALL_THICKNESS_M / 2);
      const dedupKey = `${Math.round(px * 100)}:${Math.round(pz * 100)}`;
      if (keySet.has(dedupKey)) continue;
      keySet.add(dedupKey);

      pillars.push({
        key: `corner-${a.side}-${b.side}`,
        x: px,
        z: pz,
        wallSideA: a.side,
        wallSideB: b.side,
      });
    }
  }

  return pillars;
}

// ---------------------------------------------------------------------------
// Starry Night Window Texture (cached singleton)
// ---------------------------------------------------------------------------

let nightWindowTextureCache: THREE.CanvasTexture | null = null;

function getNightWindowTexture(): THREE.CanvasTexture | null {
  if (nightWindowTextureCache) return nightWindowTextureCache;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#131C3A');
  grad.addColorStop(0.55, '#1F2F5E');
  grad.addColorStop(1, '#31447A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Delicate crescent moon glow
  ctx.fillStyle = 'rgba(255, 240, 198, 0.92)';
  ctx.beginPath();
  ctx.arc(188, 62, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#18244A';
  ctx.beginPath();
  ctx.arc(195, 57, 14, 0, Math.PI * 2);
  ctx.fill();

  // Twinkling anime night stars
  const stars = [
    [38, 42, 2.2],
    [76, 28, 1.6],
    [118, 54, 2.5],
    [150, 34, 1.4],
    [54, 96, 1.8],
    [136, 108, 1.5],
    [214, 114, 2.1],
    [88, 142, 1.4],
    [42, 168, 1.7],
    [176, 152, 1.5],
    [224, 48, 1.5],
  ];
  ctx.fillStyle = '#FFF7DD';
  for (const [sx, sy, sr] of stars) {
    if (sx === undefined || sy === undefined || sr === undefined) continue;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  nightWindowTextureCache = tex;
  return tex;
}

// ---------------------------------------------------------------------------
// Sub-Components for Openings & Spatial Overlays
// ---------------------------------------------------------------------------

interface OpeningVisualProps {
  plan: WallSegmentPlan;
  geom: OpeningGeometry;
  lightingMood: LightingMood;
  inkColor: string;
  grad3: THREE.DataTexture;
  sceneTool: SceneTool;
  spaceHeldRef: RefObject<boolean>;
  isSelected: boolean;
  isBlocked: boolean;
  onPointerDown: (opening: WallOpening, e: ThreeEvent<PointerEvent>) => void;
  onSelect: (openingId: string) => void;
}

function resolveOpeningLocalSpan(
  plan: WallSegmentPlan,
  geom: OpeningGeometry
): { centerX: number; widthM: number } {
  const widthM = geom.width / CM_PER_UNIT;
  const seg = plan.segment;

  // Directly project opening midpoint onto local +X axis from originWorld
  const midCmX = (geom.start.x + geom.end.x) / 2;
  const midCmY = (geom.start.y + geom.end.y) / 2;
  const segLen = Math.max(1e-4, seg.length);
  const segTx = (seg.end.x - seg.start.x) / segLen;
  const segTy = (seg.end.y - seg.start.y) / segLen;
  const localAxisX = Math.cos(plan.rotationY);
  const localAxisZ = -Math.sin(plan.rotationY);
  const aligned = localAxisX * segTx + localAxisZ * segTy >= 0;

  const distFromSegStart = (midCmX - seg.start.x) * segTx + (midCmY - seg.start.y) * segTy;
  const centerX = aligned
    ? distFromSegStart / CM_PER_UNIT
    : plan.lengthM - distFromSegStart / CM_PER_UNIT;

  return { centerX, widthM };
}

function OpeningCurbHandle({
  plan,
  geom,
  lightingMood,
  inkColor,
  grad3,
  sceneTool,
  spaceHeldRef,
  isSelected,
  isBlocked,
  onPointerDown,
  onSelect,
}: OpeningVisualProps) {
  const tapStartRef = useRef<{ x: number; y: number } | null>(null);
  const { centerX, widthM } = resolveOpeningLocalSpan(plan, geom);
  const isNight = lightingMood === 'night';
  const accentColor = isBlocked
    ? isNight
      ? '#FB7185'
      : '#C81E3A'
    : isSelected
      ? isNight
        ? '#FF8E63'
        : '#C2411D'
      : null;

  const handleDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    if (sceneTool === 'orbit' || e.shiftKey || spaceHeldRef.current) return;
    if (!isSelected) {
      tapStartRef.current = { x: e.clientX, y: e.clientY };
      return;
    }
    e.stopPropagation();
    onPointerDown(geom.opening, e);
  };

  const handleUp = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || !tapStartRef.current) return;
    const start = tapStartRef.current;
    tapStartRef.current = null;
    if (sceneTool === 'orbit' || e.shiftKey || spaceHeldRef.current) return;
    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    if (dist < 6) {
      e.stopPropagation();
      onSelect(geom.opening.id);
    }
  };

  if (geom.opening.kind === 'door') {
    return (
      <group
        position={[centerX, 0, -plan.thicknessM / 2]}
        onPointerDown={handleDown}
        onPointerUp={handleUp}
      >
        {/* Always-visible timber door threshold strip */}
        <mesh position={[0, 0.012, 0]} receiveShadow>
          <boxGeometry args={[widthM, 0.024, plan.thicknessM + 0.016]} />
          <meshToonMaterial color={accentColor ?? '#A67A52'} gradientMap={grad3} />
          <Edges threshold={22} color={accentColor ?? inkColor} scale={1.003} />
        </mesh>
      </group>
    );
  }

  if (geom.opening.kind === 'window') {
    return (
      <group
        position={[centerX, 0, -plan.thicknessM / 2]}
        onPointerDown={handleDown}
        onPointerUp={handleUp}
      >
        {/* Subtle cutaway sill indicator strip on top of the 14cm curb */}
        <mesh position={[0, CUTAWAY_HEIGHT_M + 0.008, 0]}>
          <boxGeometry args={[widthM, 0.016, plan.thicknessM + 0.014]} />
          <meshToonMaterial
            color={accentColor ?? (isNight ? '#6E85BD' : '#B7D9F2')}
            gradientMap={grad3}
          />
          <Edges threshold={22} color={accentColor ?? inkColor} scale={1.003} />
        </mesh>
      </group>
    );
  }

  // Outlet base click indicator on curb
  return (
    <group
      position={[centerX, 0, 0.014]}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
    >
      <mesh position={[0, 0.06, 0]}>
        <boxGeometry args={[0.14, 0.07, 0.02]} />
        <meshToonMaterial
          color={accentColor ?? '#F2EBE0'}
          gradientMap={grad3}
        />
        <Edges threshold={22} color={accentColor ?? inkColor} scale={1.004} />
      </mesh>
    </group>
  );
}

function OpeningUpperDetail({
  plan,
  geom,
  lightingMood,
  inkColor,
  grad3,
  sceneTool,
  spaceHeldRef,
  isSelected,
  isBlocked,
  onPointerDown,
  onSelect,
}: OpeningVisualProps) {
  const tapStartRef = useRef<{ x: number; y: number } | null>(null);
  const { centerX, widthM } = resolveOpeningLocalSpan(plan, geom);
  const isNight = lightingMood === 'night';
  const outlineColor = isBlocked
    ? isNight
      ? '#FB7185'
      : '#C81E3A'
    : isSelected
      ? isNight
        ? '#FF8E63'
        : '#C2411D'
      : inkColor;

  const nightWinTex = useMemo(
    () => (lightingMood === 'night' && geom.opening.kind === 'window' ? getNightWindowTexture() : null),
    [lightingMood, geom.opening.kind]
  );

  const handleDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    if (sceneTool === 'orbit' || e.shiftKey || spaceHeldRef.current) return;
    if (!isSelected) {
      tapStartRef.current = { x: e.clientX, y: e.clientY };
      return;
    }
    e.stopPropagation();
    onPointerDown(geom.opening, e);
  };

  const handleUp = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || !tapStartRef.current) return;
    const start = tapStartRef.current;
    tapStartRef.current = null;
    if (sceneTool === 'orbit' || e.shiftKey || spaceHeldRef.current) return;
    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    if (dist < 6) {
      e.stopPropagation();
      onSelect(geom.opening.id);
    }
  };

  // Coordinates inside upper wall group are relative to y = CUTAWAY_HEIGHT_M!
  const relY = (worldY: number) => worldY - CUTAWAY_HEIGHT_M;

  if (geom.opening.kind === 'door') {
    const frameT = 0.05;
    const frameDepth = plan.thicknessM + 0.025;
    const innerW = Math.max(0.2, widthM - frameT * 2);
    const doorH = DOOR_HEIGHT_M - CUTAWAY_HEIGHT_M;
    const woodFrame = '#9F744E';
    const woodLeaf = '#C99B6D';
    const woodPanel = '#B6865A';

    // Determine hinge side and ajar angle in local wall coordinates (+Z = inward)
    const swing = geom.opening.swing ?? 'in-left';
    const isInward = swing.startsWith('in-');
    const seg = plan.segment;
    const segTx = (seg.end.x - seg.start.x) / Math.max(1e-4, seg.length);
    const segTy = (seg.end.y - seg.start.y) / Math.max(1e-4, seg.length);
    const localAxisX = Math.cos(plan.rotationY);
    const localAxisZ = -Math.sin(plan.rotationY);
    const aligned = localAxisX * segTx + localAxisZ * segTy >= 0;

    const hingeOnLeft = aligned ? swing.endsWith('-left') : !swing.endsWith('-left');
    const hingeX = hingeOnLeft ? -innerW / 2 : innerW / 2;
    const leafOffsetX = hingeOnLeft ? innerW / 2 : -innerW / 2;
    const ajarRad = (isInward ? 1 : -1) * (hingeOnLeft ? -0.26 : 0.26);

    return (
      <group
        position={[centerX, 0, -plan.thicknessM / 2]}
        onPointerDown={handleDown}
        onPointerUp={handleUp}
      >
        {/* Left & right jambs + top header */}
        <mesh position={[-widthM / 2 + frameT / 2, doorH / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[frameT, doorH, frameDepth]} />
          <meshToonMaterial color={woodFrame} gradientMap={grad3} />
          <Edges threshold={22} color={outlineColor} scale={1.003} />
        </mesh>
        <mesh position={[widthM / 2 - frameT / 2, doorH / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[frameT, doorH, frameDepth]} />
          <meshToonMaterial color={woodFrame} gradientMap={grad3} />
          <Edges threshold={22} color={outlineColor} scale={1.003} />
        </mesh>
        <mesh position={[0, doorH - frameT / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[widthM + 0.02, frameT, frameDepth]} />
          <meshToonMaterial color={woodFrame} gradientMap={grad3} />
          <Edges threshold={22} color={outlineColor} scale={1.003} />
        </mesh>

        {/* Slightly ajar cel-shaded door leaf */}
        <group position={[hingeX, 0, isInward ? plan.thicknessM / 2 - 0.02 : -plan.thicknessM / 2 + 0.02]} rotation={[0, ajarRad, 0]}>
          <group position={[leafOffsetX, (doorH - frameT) / 2, 0]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[innerW - 0.01, doorH - frameT - 0.01, 0.042]} />
              <meshToonMaterial color={woodLeaf} gradientMap={grad3} />
              <Edges threshold={22} color={outlineColor} scale={1.003} />
            </mesh>
            {/* Upper & lower anime inset door panels */}
            <mesh position={[0, doorH * 0.2, 0.023]}>
              <boxGeometry args={[innerW * 0.66, doorH * 0.34, 0.01]} />
              <meshToonMaterial color={woodPanel} gradientMap={grad3} />
            </mesh>
            <mesh position={[0, -doorH * 0.22, 0.023]}>
              <boxGeometry args={[innerW * 0.66, doorH * 0.3, 0.01]} />
              <meshToonMaterial color={woodPanel} gradientMap={grad3} />
            </mesh>
            {/* Brass doorknob on both sides */}
            <mesh position={[hingeOnLeft ? innerW * 0.38 : -innerW * 0.38, -0.04, 0.042]} castShadow>
              <sphereGeometry args={[0.028, 10, 10]} />
              <meshToonMaterial color="#D9AF5B" gradientMap={grad3} />
            </mesh>
            <mesh position={[hingeOnLeft ? innerW * 0.38 : -innerW * 0.38, -0.04, -0.042]} castShadow>
              <sphereGeometry args={[0.028, 10, 10]} />
              <meshToonMaterial color="#D9AF5B" gradientMap={grad3} />
            </mesh>
          </group>
        </group>
      </group>
    );
  }

  if (geom.opening.kind === 'window') {
    const winH = WINDOW_TOP_M - WINDOW_SILL_M;
    const winCenterY = relY((WINDOW_SILL_M + WINDOW_TOP_M) / 2);
    const frameT = 0.048;
    const frameDepth = plan.thicknessM + 0.022;
    const frameColor = '#F5EDE0';
    const sillColor = '#D2A677';
    const drapeColor = isNight ? '#5E6B94' : lightingMood === 'afternoon' ? '#F6E8D5' : '#EEF5FA';
    const drapeW = Math.min(0.22, widthM * 0.22);

    const glassProps =
      lightingMood === 'afternoon'
        ? { color: '#FFE8BF', emissive: '#FFBE76', emissiveIntensity: 0.62, opacity: 0.56 }
        : lightingMood === 'morning'
          ? { color: '#D4EEFF', emissive: '#AEDBFF', emissiveIntensity: 0.52, opacity: 0.5 }
          : { color: '#27396B', emissive: '#3D5696', emissiveIntensity: 0.45, opacity: 0.86 };

    return (
      <group
        position={[centerX, winCenterY, -plan.thicknessM / 2]}
        onPointerDown={handleDown}
        onPointerUp={handleUp}
      >
        {/* Outer window frame */}
        <mesh position={[-widthM / 2 + frameT / 2, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[frameT, winH, frameDepth]} />
          <meshToonMaterial color={frameColor} gradientMap={grad3} />
          <Edges threshold={22} color={outlineColor} scale={1.003} />
        </mesh>
        <mesh position={[widthM / 2 - frameT / 2, 0, 0]} castShadow receiveShadow>
          <boxGeometry args={[frameT, winH, frameDepth]} />
          <meshToonMaterial color={frameColor} gradientMap={grad3} />
          <Edges threshold={22} color={outlineColor} scale={1.003} />
        </mesh>
        <mesh position={[0, winH / 2 - frameT / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[widthM, frameT, frameDepth]} />
          <meshToonMaterial color={frameColor} gradientMap={grad3} />
          <Edges threshold={22} color={outlineColor} scale={1.003} />
        </mesh>
        {/* Cozy interior wooden windowsill ledge */}
        <mesh position={[0, -winH / 2 + frameT / 2, 0.025]} castShadow receiveShadow>
          <boxGeometry args={[widthM + 0.06, frameT * 1.15, frameDepth + 0.05]} />
          <meshToonMaterial color={sillColor} gradientMap={grad3} />
          <Edges threshold={22} color={outlineColor} scale={1.003} />
        </mesh>

        {/* Cross mullions (classic anime sliding window bars) */}
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[0.028, winH - frameT * 1.6, 0.032]} />
          <meshToonMaterial color={frameColor} gradientMap={grad3} />
        </mesh>
        <mesh position={[0, winH * 0.14, 0]}>
          <boxGeometry args={[widthM - frameT * 1.6, 0.024, 0.032]} />
          <meshToonMaterial color={frameColor} gradientMap={grad3} />
        </mesh>

        {/* Luminous sky / golden-hour / starry night glass pane */}
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[Math.max(0.1, widthM - frameT * 1.8), winH - frameT * 1.8, 0.014]} />
          {isNight && nightWinTex ? (
            <meshToonMaterial
              key="window-glass-night"
              map={nightWinTex}
              color="#FFFFFF"
              emissive={glassProps.emissive}
              emissiveIntensity={glassProps.emissiveIntensity}
              transparent
              opacity={glassProps.opacity}
              gradientMap={grad3}
            />
          ) : (
            <meshToonMaterial
              key={`window-glass-${lightingMood}`}
              color={glassProps.color}
              emissive={glassProps.emissive}
              emissiveIntensity={glassProps.emissiveIntensity}
              transparent
              opacity={glassProps.opacity}
              gradientMap={grad3}
            />
          )}
        </mesh>

        {/* Wooden curtain rod & soft anime side drapes on interior face (+Z) */}
        <mesh
          position={[0, winH / 2 + 0.07, plan.thicknessM / 2 + 0.045]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[0.012, 0.012, widthM + 0.24, 10]} />
          <meshToonMaterial color="#7A553E" gradientMap={grad3} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            position={[
              side * (widthM / 2 - drapeW * 0.35),
              -0.02,
              plan.thicknessM / 2 + 0.036,
            ]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[drapeW, winH + 0.14, 0.032]} />
            <meshToonMaterial color={drapeColor} gradientMap={grad3} />
            <Edges threshold={24} color={inkColor} scale={1.003} />
          </mesh>
        ))}
      </group>
    );
  }

  // Outlet socket plate at 35 cm height on inner wall face (+Z)
  return (
    <group
      position={[centerX, relY(OUTLET_HEIGHT_M), 0.012]}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
    >
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.12, 0.08, 0.016]} />
        <meshToonMaterial color="#F7F2E8" gradientMap={grad3} />
        <Edges threshold={20} color={outlineColor} scale={1.005} />
      </mesh>
      {[-0.025, 0.025].map((sx, idx) => (
        <mesh key={idx} position={[sx, 0, 0.01]}>
          <boxGeometry args={[0.018, 0.03, 0.004]} />
          <meshToonMaterial color="#363244" gradientMap={grad3} />
        </mesh>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Multi-Scale Drag Footprint Preview & Single-Draw-Call Blocked Cell Overlay
// ---------------------------------------------------------------------------

export interface TileDragPreview {
  itemId: string;
  originFootprint: TileFootprint;
  originElevationCm?: number;
  evaluation: VolumetricPlacementEvaluation;
}

export interface WallDragPreview {
  itemId: string;
  wallSide: WallSide;
  offsetCm: number;
  elevationCm: number;
  widthCm: number;
  heightCm: number;
  valid: boolean;
}

interface BoundsCm {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function overlapsAnyBounds(target: BoundsCm, list: BoundsCm[]): boolean {
  const eps = 1e-4;
  for (const box of list) {
    if (
      target.minX < box.maxX - eps &&
      target.maxX > box.minX + eps &&
      target.minY < box.maxY - eps &&
      target.maxY > box.minY + eps
    ) {
      return true;
    }
  }
  return false;
}

const NOOP_RAYCAST: THREE.Mesh['raycast'] = () => {};

interface BlockedCellsInstancedOverlayProps {
  blockedTiles: EvaluatedTile[];
  cellCm: number;
  coord: RoomCoordSystem;
  color: string;
  elevationM?: number;
}

function BlockedCellsInstancedOverlay({
  blockedTiles,
  cellCm,
  coord,
  color,
  elevationM = 0,
}: BlockedCellsInstancedOverlayProps) {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const cellM = cellCm / CM_PER_UNIT;

  const geometry = useMemo(() => {
    const geom = new THREE.PlaneGeometry(cellM, cellM);
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, [cellM]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const capacity = Math.max(256, Math.ceil(blockedTiles.length / 256) * 256);
  const cellY = elevationM > 0.01 ? elevationM + 0.008 : 0.0245;

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const count = blockedTiles.length;
    mesh.count = count;
    for (let i = 0; i < count; i++) {
      const tile = blockedTiles[i];
      if (!tile) continue;
      const [wx, wz] = coord.cmToWorld(
        (tile.col + 0.5) * cellCm,
        (tile.row + 0.5) * cellCm
      );
      dummy.position.set(wx, cellY, wz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [blockedTiles, cellCm, coord, dummy, capacity, cellY]);

  if (blockedTiles.length === 0) return null;

  return (
    <instancedMesh
      key={`blocked-cells-${capacity}`}
      ref={meshRef}
      args={[geometry, undefined, capacity]}
      renderOrder={11}
      frustumCulled={false}
      raycast={NOOP_RAYCAST}
    >
      <meshBasicMaterial
        color={color}
        transparent
        opacity={0.58}
        depthWrite={false}
      />
    </instancedMesh>
  );
}

// ---------------------------------------------------------------------------
// Main AnimeRoomShell Component
// ---------------------------------------------------------------------------

export interface AnimeRoomShellProps {
  boundary: BoundaryShape;
  openings: WallOpening[];
  items: PlacedItem[];
  roomStyle: RoomStyle;
  gridStepCm: GridStepCm;
  showGrid: boolean;
  catalogDragFocusCm?: GridFocusBoxCm | null;
  showIssues: boolean;
  showClearance: boolean;
  sceneTool: SceneTool;
  spaceHeldRef: RefObject<boolean>;
  selectedItemId: string | null;
  selectedOpeningId: string | null;
  issues: SpatialIssue[];
  snapGuides: SnapGuideLine[];
  tileDragPreview: TileDragPreview | null;
  wallDragPreview?: WallDragPreview | null;
  cutawayFactorRef?: RefObject<Record<string, number>>;
  cameraPreset: CameraPreset;
  onFloorClick: () => void;
  onOpeningPointerDown: (opening: WallOpening, e: ThreeEvent<PointerEvent>) => void;
  onOpeningSelect: (openingId: string) => void;
}

export function AnimeRoomShell({
  boundary,
  openings,
  items,
  roomStyle,
  gridStepCm,
  showGrid,
  catalogDragFocusCm = null,
  showIssues,
  showClearance,
  sceneTool,
  spaceHeldRef,
  selectedItemId,
  selectedOpeningId,
  issues,
  snapGuides,
  tileDragPreview,
  wallDragPreview = null,
  cutawayFactorRef,
  cameraPreset,
  onFloorClick,
  onOpeningPointerDown,
  onOpeningSelect,
}: AnimeRoomShellProps) {
  const coord = useMemo(() => createRoomCoordSystem(boundary), [boundary]);
  const isNight = roomStyle.lightingMood === 'night';
  const inkColor = getAnimeInkColor(roomStyle.lightingMood);
  const grad3 = useMemo(() => getToonGradientMap(3), []);
  const grad4 = useMemo(() => getToonGradientMap(4), []);
  const floorTexture = useMemo(
    () => getFloorTexture(roomStyle.floorFinish),
    [roomStyle.floorFinish]
  );
  const wallTexture = useMemo(
    () => getWallTexture(roomStyle.wallFinish),
    [roomStyle.wallFinish]
  );

  // Track pointer-down position on floor so orbiting doesn't trigger deselect
  const floorDownRef = useRef<{ x: number; y: number } | null>(null);

  // Floor geometries from getBoundaryRects(boundary) with aligned world-space UVs
  const floorGeometries = useMemo(() => {
    const rects = getBoundaryRects(boundary);
    return rects.map((rect, idx) => {
      const wM = rect.width / CM_PER_UNIT;
      const dM = rect.height / CM_PER_UNIT;
      const [cx, cz] = coord.cmToWorld(rect.x + rect.width / 2, rect.y + rect.height / 2);

      const geom = new THREE.PlaneGeometry(wM, dM);
      geom.rotateX(-Math.PI / 2);

      // Assign world-space UVs anchored to the room corner so planks / tatami / tiles align cleanly with walls
      const pos = geom.attributes.position;
      const uv = geom.attributes.uv;
      if (pos && uv) {
        for (let i = 0; i < pos.count; i++) {
          const wx = pos.getX(i) + cx + coord.widthM / 2;
          const wz = pos.getZ(i) + cz + coord.depthM / 2;
          uv.setXY(i, wx / FLOOR_TILE_METERS, wz / FLOOR_TILE_METERS);
        }
        uv.needsUpdate = true;
      }

      return { key: `floor-rect-${idx}`, geom, cx, cz };
    });
  }, [boundary, coord]);

  useEffect(() => {
    return () => {
      for (const entry of floorGeometries) {
        entry.geom.dispose();
      }
    };
  }, [floorGeometries]);

  // 16 cm architectural diorama plinth under the exact room polygon
  const plinthGeometry = useMemo(() => {
    const poly = getBoundaryPolygon(boundary);
    const shape = new THREE.Shape();
    poly.forEach((pt, idx) => {
      const [wx, wz] = coord.cmToWorld(pt.x, pt.y);
      // After rotateX(-PI/2), shape (x, y) maps to world (x, 0, -y)
      if (idx === 0) {
        shape.moveTo(wx, -wz);
      } else {
        shape.lineTo(wx, -wz);
      }
    });
    shape.closePath();

    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: PLINTH_HEIGHT_M - 0.015,
      bevelEnabled: true,
      bevelSize: 0.018,
      bevelThickness: 0.015,
      bevelSegments: 2,
    });
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, [boundary, coord]);

  useEffect(() => {
    return () => {
      plinthGeometry.dispose();
    };
  }, [plinthGeometry]);

  // Opening geometries + blocked door lookup
  const openingGeometries = useMemo(() => {
    const list: OpeningGeometry[] = [];
    for (const opening of openings) {
      const geom = getOpeningGeometry(opening, boundary);
      if (geom) list.push(geom);
    }
    return list;
  }, [openings, boundary]);

  const blockedOpeningIds = useMemo(() => {
    const set = new Set<string>();
    for (const issue of issues) {
      if (issue.openingId) set.add(issue.openingId);
    }
    return set;
  }, [issues]);

  // Wall segment plans & exterior convex corner pillars
  const wallPlans = useMemo(() => {
    const segments = getWallSegments(boundary);
    return segments.map((seg) => {
      const wallOpenings = openingGeometries.filter((g) => g.opening.wall === seg.side);
      return buildWallSegmentPlan(seg, wallOpenings, coord);
    });
  }, [boundary, openingGeometries, coord]);

  const cornerPillars = useMemo(
    () => buildConvexCornerPillars(getWallSegments(boundary), coord),
    [boundary, coord]
  );

  // Imperative refs for zero-re-render 60fps smart auto-cutaway walls
  const upperWallRefs = useRef<Record<string, THREE.Group | null>>({});
  const cornerUpperRefs = useRef<Record<string, THREE.Mesh | null>>({});
  const internalCutawayFactorRef = useRef<Record<string, number>>({});
  const activeCutawayFactorRef = cutawayFactorRef ?? internalCutawayFactorRef;

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.1);
    const alpha = 1 - Math.exp(-dt * 11);

    // Check if camera is nearly straight overhead (top-down planning view)
    const camHorizDist = Math.hypot(camera.position.x, camera.position.z);
    const isSteepOverhead =
      cameraPreset === 'top-down' && camera.position.y > 2.5 && camHorizDist < camera.position.y * 0.45;

    for (const plan of wallPlans) {
      const side = plan.segment.side;
      let target = 1;

      if (isSteepOverhead) {
        // Low crisp framing walls in top-down mode so wall-flush furniture stays 100% visible
        target = 0.2;
      } else {
        const dx = camera.position.x - plan.midWorld[0];
        const dz = camera.position.z - plan.midWorld[1];
        const len = Math.hypot(dx, dz);
        if (len > 1e-4) {
          const dot =
            (dx / len) * plan.segment.inwardNormal.x +
            (dz / len) * plan.segment.inwardNormal.y;
          target = dot >= 0.05 ? 1 : 0;
        }
      }

      const prev = activeCutawayFactorRef.current[side] ?? target;
      const next = prev + (target - prev) * alpha;
      activeCutawayFactorRef.current[side] = next;

      const group = upperWallRefs.current[side];
      if (group) {
        group.scale.y = Math.max(0.001, next);
        group.visible = next > 0.015;
      }
    }

    for (const pillar of cornerPillars) {
      const fA = activeCutawayFactorRef.current[pillar.wallSideA] ?? 1;
      const fB = activeCutawayFactorRef.current[pillar.wallSideB] ?? 1;
      const combined = Math.max(fA, fB);
      const mesh = cornerUpperRefs.current[pillar.key];
      if (mesh) {
        const upperH = WALL_HEIGHT_M - CUTAWAY_HEIGHT_M;
        mesh.scale.y = Math.max(0.001, combined);
        mesh.position.y = CUTAWAY_HEIGHT_M + (upperH * Math.max(0.001, combined)) / 2;
        mesh.visible = combined > 0.015;
      }
    }
  });

  // Floor spatial feedback calculations (selected item + issue highlights + rug elevation)
  const itemIssueSeverityMap = useMemo(() => {
    const map = new Map<string, 'error' | 'warning'>();
    if (!showIssues) return map;
    for (const issue of issues) {
      for (const itemId of issue.itemIds) {
        const existing = map.get(itemId);
        if (existing === 'error') continue;
        map.set(itemId, issue.severity);
      }
    }
    return map;
  }, [issues, showIssues]);

  const selectedItem = useMemo(
    () => items.find((item) => item.id === selectedItemId) ?? null,
    [items, selectedItemId]
  );

  const rugBounds = useMemo<BoundsCm[]>(() => {
    const list: BoundsCm[] = [];
    for (const item of items) {
      if (!item.nonBlocking) continue;
      const fp = getItemFootprint(item);
      list.push({
        minX: fp.col * fp.cellCm,
        maxX: (fp.col + fp.cols) * fp.cellCm,
        minY: fp.row * fp.cellCm,
        maxY: (fp.row + fp.rows) * fp.cellCm,
      });
    }
    return list;
  }, [items]);

  const gridFocusBoxCm = useMemo<GridFocusBoxCm | null>(() => {
    if (tileDragPreview) {
      const fp = tileDragPreview.evaluation.footprint;
      return {
        minX: fp.col * fp.cellCm,
        maxX: (fp.col + fp.cols) * fp.cellCm,
        minY: fp.row * fp.cellCm,
        maxY: (fp.row + fp.rows) * fp.cellCm,
      };
    }
    return catalogDragFocusCm ?? null;
  }, [tileDragPreview, catalogDragFocusCm]);

  const blockedDragTiles = useMemo<EvaluatedTile[]>(() => {
    if (!tileDragPreview || tileDragPreview.evaluation.valid) return [];
    return tileDragPreview.evaluation.tiles.filter((tile) => tile.status !== 'valid');
  }, [tileDragPreview]);

  const dragElevationM = (tileDragPreview?.evaluation.elevationCm ?? 0) / CM_PER_UNIT;
  const dragSurfaceBoundsCm = useMemo<GridFocusBoxCm | null>(() => {
    const supportId = tileDragPreview?.evaluation.supportItemId;
    if (!supportId) return null;
    const supportItem = items.find((entry) => entry.id === supportId);
    if (!supportItem) return null;
    const fp = getItemFootprint(supportItem, BASE_GRID_CM);
    return {
      minX: fp.col * fp.cellCm,
      maxX: (fp.col + fp.cols) * fp.cellCm,
      minY: fp.row * fp.cellCm,
      maxY: (fp.row + fp.rows) * fp.cellCm,
    };
  }, [tileDragPreview, items]);

  const isDarkFloor = roomStyle.floorFinish === 'walnut-plank';
  const plinthColor = isNight ? '#1E263D' : '#DFD3C1';
  const baseboardColor = isNight ? '#4A3932' : '#8A6345';
  const curbCapColor = isNight ? '#364161' : '#D4C7B5';
  const accentColor = isNight ? '#FF8E63' : '#C2411D';
  const errorColor = isNight ? '#FB7185' : '#C81E3A';
  const warningColor = isNight ? '#FBBF24' : '#C96A0A';

  return (
    <group name="anime-room-shell">
      {/* Grounded contact shadow disc beneath diorama plinth */}
      <mesh
        position={[0, -PLINTH_HEIGHT_M - 0.01, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <circleGeometry args={[coord.diagonalM * 0.68, 36]} />
        <meshBasicMaterial
          color={isNight ? '#070912' : '#7D6852'}
          transparent
          opacity={isNight ? 0.42 : 0.16}
          depthWrite={false}
        />
      </mesh>

      {/* Thick 16 cm architectural miniature diorama plinth (top face strictly 6 mm below y = 0 floor) */}
      <mesh
        geometry={plinthGeometry}
        position={[0, -PLINTH_HEIGHT_M - 0.006, 0]}
        receiveShadow
        castShadow
      >
        <meshToonMaterial color={plinthColor} gradientMap={grad3} />
        <Edges threshold={25} color={inkColor} scale={1.001} />
      </mesh>

      {/* Floor slabs from getBoundaryRects(boundary) */}
      {floorGeometries.map(({ key, geom, cx, cz }) => (
        <mesh
          key={key}
          geometry={geom}
          position={[cx, 0, cz]}
          receiveShadow
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            floorDownRef.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={(e) => {
            if (e.button !== 0 || !floorDownRef.current) return;
            const dist = Math.hypot(
              e.clientX - floorDownRef.current.x,
              e.clientY - floorDownRef.current.y
            );
            floorDownRef.current = null;
            if (dist < 6) {
              e.stopPropagation();
              onFloorClick();
            }
          }}
        >
          <meshToonMaterial
            key={`floor-mat-${roomStyle.floorFinish}-${roomStyle.lightingMood}`}
            map={floorTexture}
            color="#FFFFFF"
            gradientMap={grad4}
          />
        </mesh>
      ))}

      {/* Shader-based local radial-fade drag grid + optional full-room grid (zero rest GPU cost) */}
      <LocalDragGrid
        boundary={boundary}
        coord={coord}
        gridStepCm={
          tileDragPreview?.evaluation.onSurface
            ? (BASE_GRID_CM as GridStepCm)
            : gridStepCm
        }
        showGrid={showGrid}
        isNight={isNight}
        isDarkFloor={isDarkFloor}
        focusBoxCm={gridFocusBoxCm}
        elevationM={dragElevationM}
        surfaceBoundsCm={dragSurfaceBoundsCm}
      />

      {/* 3D Walls with Smart Auto-Cutaway & Real Window/Door Cutouts */}
      {wallPlans.map((plan) => (
        <group
          key={plan.segment.side}
          position={[plan.originWorld[0], 0, plan.originWorld[1]]}
          rotation={[0, plan.rotationY, 0]}
        >
          {/* Always-visible 14 cm architectural cutaway curb */}
          {plan.curbPieces.map((piece) => {
            const len = piece.endM - piece.startM;
            const cx = (piece.startM + piece.endM) / 2;
            const h = piece.yTop - piece.yBottom;
            return (
              <group key={piece.key}>
                <mesh
                  position={[cx, piece.yBottom + h / 2, -plan.thicknessM / 2]}
                  castShadow
                  receiveShadow
                >
                  <boxGeometry args={[len, h, plan.thicknessM]} />
                  <meshToonMaterial
                    key={`wall-curb-${roomStyle.wallFinish}-${roomStyle.lightingMood}`}
                    map={wallTexture}
                    color={isNight ? '#C2CCE6' : '#FFFFFF'}
                    gradientMap={grad3}
                  />
                  <Edges threshold={22} color={inkColor} scale={1.001} />
                </mesh>
                {/* Crisp architectural cutaway cap on top of 14 cm curb */}
                <mesh position={[cx, CUTAWAY_HEIGHT_M + 0.002, -plan.thicknessM / 2]}>
                  <boxGeometry args={[len, 0.005, plan.thicknessM + 0.004]} />
                  <meshToonMaterial color={curbCapColor} gradientMap={grad3} />
                </mesh>
                {/* Warm timber baseboard along interior face (+Z) */}
                {piece.hasBaseboard && (
                  <mesh position={[cx, BASEBOARD_HEIGHT_M / 2, 0.009]} receiveShadow>
                    <boxGeometry args={[len, BASEBOARD_HEIGHT_M, 0.018]} />
                    <meshToonMaterial color={baseboardColor} gradientMap={grad3} />
                    <Edges threshold={25} color={inkColor} scale={1.002} />
                  </mesh>
                )}
              </group>
            );
          })}

          {/* Always-clickable opening base thresholds / cutaway handles */}
          {plan.openingsOnWall.map((geom) => (
            <OpeningCurbHandle
              key={`curb-op-${geom.opening.id}`}
              plan={plan}
              geom={geom}
              lightingMood={roomStyle.lightingMood}
              inkColor={inkColor}
              grad3={grad3}
              sceneTool={sceneTool}
              spaceHeldRef={spaceHeldRef}
              isSelected={selectedOpeningId === geom.opening.id}
              isBlocked={blockedOpeningIds.has(geom.opening.id)}
              onPointerDown={onOpeningPointerDown}
              onSelect={onOpeningSelect}
            />
          ))}

          {/* Upper wall + 3D opening assemblies (smoothly scales down on auto-cutaway) */}
          <group
            ref={(el) => {
              upperWallRefs.current[plan.segment.side] = el;
            }}
            position={[0, CUTAWAY_HEIGHT_M, 0]}
          >
            {plan.upperPieces.map((piece) => {
              const len = piece.endM - piece.startM;
              const cx = (piece.startM + piece.endM) / 2;
              const h = piece.yTop - piece.yBottom;
              const relCenterY = piece.yBottom - CUTAWAY_HEIGHT_M + h / 2;
              return (
                <mesh
                  key={piece.key}
                  position={[cx, relCenterY, -plan.thicknessM / 2]}
                  castShadow
                  receiveShadow
                >
                  <boxGeometry args={[len, h, plan.thicknessM]} />
                  <meshToonMaterial
                    key={`wall-upper-${roomStyle.wallFinish}-${roomStyle.lightingMood}`}
                    map={wallTexture}
                    color={isNight ? '#C2CCE6' : '#FFFFFF'}
                    gradientMap={grad3}
                  />
                  <Edges threshold={22} color={inkColor} scale={1.001} />
                </mesh>
              );
            })}

            {plan.openingsOnWall.map((geom) => (
              <OpeningUpperDetail
                key={`upper-op-${geom.opening.id}`}
                plan={plan}
                geom={geom}
                lightingMood={roomStyle.lightingMood}
                inkColor={inkColor}
                grad3={grad3}
                sceneTool={sceneTool}
                spaceHeldRef={spaceHeldRef}
                isSelected={selectedOpeningId === geom.opening.id}
                isBlocked={blockedOpeningIds.has(geom.opening.id)}
                onPointerDown={onOpeningPointerDown}
                onSelect={onOpeningSelect}
              />
            ))}
          </group>

          {/* Live wall-mounted drag placement highlight flush on interior wall face */}
          {wallDragPreview && wallDragPreview.wallSide === plan.segment.side && (() => {
            const startM = wallDragPreview.offsetCm / CM_PER_UNIT;
            const widthM = Math.max(0.02, wallDragPreview.widthCm / CM_PER_UNIT);
            const heightM = Math.max(0.02, wallDragPreview.heightCm / CM_PER_UNIT);
            const localStartM = plan.flipNormal
              ? plan.lengthM - (startM + widthM)
              : startM;
            const localEndM = localStartM + widthM;
            const yBottomM = wallDragPreview.elevationCm / CM_PER_UNIT;
            const yTopM = yBottomM + heightM;
            const cx = (localStartM + localEndM) / 2;
            const cy = (yBottomM + yTopM) / 2;
            const fillColor = wallDragPreview.valid
              ? isNight
                ? '#22C55E'
                : '#16A34A'
              : isNight
                ? '#F43F5E'
                : '#DC2626';
            const borderColor = wallDragPreview.valid
              ? isNight
                ? '#4ADE80'
                : '#15803D'
              : isNight
                ? '#FB7185'
                : '#B91C1C';
            const outlinePts: [number, number, number][] = [
              [localStartM, yBottomM, 0.017],
              [localEndM, yBottomM, 0.017],
              [localEndM, yTopM, 0.017],
              [localStartM, yTopM, 0.017],
              [localStartM, yBottomM, 0.017],
            ];
            return (
              <group name="wall-drag-preview">
                <mesh
                  position={[cx, cy, 0.015]}
                  renderOrder={11}
                  raycast={NOOP_RAYCAST}
                >
                  <planeGeometry args={[widthM, heightM]} />
                  <meshBasicMaterial
                    color={fillColor}
                    transparent
                    opacity={
                      wallDragPreview.valid
                        ? isNight
                          ? 0.32
                          : 0.26
                        : isNight
                          ? 0.36
                          : 0.3
                    }
                    depthWrite={false}
                  />
                </mesh>
                <Line
                  points={outlinePts}
                  color={borderColor}
                  lineWidth={wallDragPreview.valid ? 2.2 : 2.5}
                  transparent
                  opacity={0.95}
                  depthWrite={false}
                  renderOrder={12}
                />
              </group>
            );
          })()}
        </group>
      ))}

      {/* Exterior convex corner pillars so cutaway corners are seamless */}
      {cornerPillars.map((pillar) => {
        const upperH = WALL_HEIGHT_M - CUTAWAY_HEIGHT_M;
        return (
          <group key={pillar.key}>
            <mesh
              position={[pillar.x, CUTAWAY_HEIGHT_M / 2, pillar.z]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[WALL_THICKNESS_M, CUTAWAY_HEIGHT_M, WALL_THICKNESS_M]} />
              <meshToonMaterial
                key={`wall-pillar-curb-${roomStyle.wallFinish}-${roomStyle.lightingMood}`}
                map={wallTexture}
                color={isNight ? '#C2CCE6' : '#FFFFFF'}
                gradientMap={grad3}
              />
              <Edges threshold={22} color={inkColor} scale={1.001} />
            </mesh>
            <mesh
              ref={(el) => {
                cornerUpperRefs.current[pillar.key] = el;
              }}
              position={[pillar.x, CUTAWAY_HEIGHT_M + upperH / 2, pillar.z]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[WALL_THICKNESS_M, upperH, WALL_THICKNESS_M]} />
              <meshToonMaterial
                key={`wall-pillar-upper-${roomStyle.wallFinish}-${roomStyle.lightingMood}`}
                map={wallTexture}
                color={isNight ? '#C2CCE6' : '#FFFFFF'}
                gradientMap={grad3}
              />
              <Edges threshold={22} color={inkColor} scale={1.001} />
            </mesh>
          </group>
        );
      })}

      {/* Floor Door Swing Arcs (visible when selected, blocked, showClearance, or drag hits a door) */}
      {openingGeometries.map((geom) => {
        if (geom.opening.kind !== 'door' || !geom.doorArc) return null;
        const isSelected = selectedOpeningId === geom.opening.id;
        const isDoorDragBlocked =
          tileDragPreview?.evaluation.blockedReasons.includes('door-blocked') ?? false;
        const isBlocked = blockedOpeningIds.has(geom.opening.id) || isDoorDragBlocked;
        if (!isSelected && !isBlocked && !showClearance) return null;

        const arcPoints3D = geom.doorArc.swingPolygon.map((pt) => {
          const [wx, wz] = coord.cmToWorld(pt.x, pt.y);
          return [wx, 0.014, wz] as [number, number, number];
        });
        if (arcPoints3D.length > 0 && arcPoints3D[0]) {
          arcPoints3D.push(arcPoints3D[0]);
        }

        const lineColor = isBlocked
          ? errorColor
          : isSelected
            ? accentColor
            : tintHex(accentColor, isNight ? -0.15 : 0.22);

        return (
          <group key={`door-arc-${geom.opening.id}`}>
            <Line
              points={arcPoints3D}
              color={lineColor}
              lineWidth={isBlocked || isSelected ? 2.2 : 1.3}
              dashed={!isBlocked}
              dashSize={0.08}
              gapSize={0.05}
              transparent
              opacity={isBlocked || isSelected ? 0.92 : 0.45}
            />
          </group>
        );
      })}

      {/* Spatial Issue Warning Outlines */}
      {showIssues &&
        items.map((item) => {
          const severity = itemIssueSeverityMap.get(item.id);
          if (!severity) return null;
          if (tileDragPreview && tileDragPreview.itemId === item.id) return null;
          const center = getItemCenter(item);
          const [cx, cz] = coord.cmToWorld(center.x, center.y);
          const elevM = (item.elevationCm ?? 0) / CM_PER_UNIT;
          const wM = item.width / CM_PER_UNIT + 0.05;
          const dM = item.depth / CM_PER_UNIT + 0.05;
          const rotY = coord.rotationDegToRad(item.rotation);
          const color = severity === 'error' ? errorColor : warningColor;

          const corners = getItemCorners(item).map((pt) => {
            const [wx, wz] = coord.cmToWorld(pt.x, pt.y);
            return [wx, elevM + 0.017, wz] as [number, number, number];
          });
          if (corners[0]) corners.push(corners[0]);

          return (
            <group key={`issue-pad-${item.id}`}>
              <group position={[cx, elevM + 0.004, cz]} rotation={[0, rotY, 0]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[wM, dM]} />
                  <meshBasicMaterial
                    color={color}
                    transparent
                    opacity={severity === 'error' ? 0.24 : 0.19}
                    depthWrite={false}
                  />
                </mesh>
              </group>
              <Line
                points={corners}
                color={color}
                lineWidth={2.4}
                transparent
                opacity={0.95}
              />
            </group>
          );
        })}

      {/* Selected Item Outer Selection Ring & Corner Ticks (elevates onto tabletops cleanly) */}
      {selectedItem && tileDragPreview?.itemId !== selectedItem.id && (() => {
        const footprint = getItemFootprint(selectedItem);
        const isNonBlocking = selectedItem.nonBlocking === true;
        const elevM = (selectedItem.elevationCm ?? 0) / CM_PER_UNIT;
        const sitsOverRug =
          elevM <= 0.01 &&
          !isNonBlocking &&
          overlapsAnyBounds(
            {
              minX: footprint.col * footprint.cellCm,
              maxX: (footprint.col + footprint.cols) * footprint.cellCm,
              minY: footprint.row * footprint.cellCm,
              maxY: (footprint.row + footprint.rows) * footprint.cellCm,
            },
            rugBounds
          );

        const center = getItemCenter(selectedItem);
        const [cx, cz] = coord.cmToWorld(center.x, center.y);
        const pad = elevM > 0.01 ? 0.024 : 0.045;
        const hw = selectedItem.width / (2 * CM_PER_UNIT) + pad;
        const hd = selectedItem.depth / (2 * CM_PER_UNIT) + pad;
        const tick = Math.min(elevM > 0.01 ? 0.08 : 0.16, Math.min(hw, hd) * 0.45);
        const rotY = coord.rotationDegToRad(selectedItem.rotation);
        const ringY = elevM + (elevM > 0.01 ? 0.009 : sitsOverRug ? 0.0245 : 0.018);

        const loop: [number, number, number][] = [
          [-hw, ringY, -hd],
          [hw, ringY, -hd],
          [hw, ringY, hd],
          [-hw, ringY, hd],
          [-hw, ringY, -hd],
        ];

        const cornerOffset = elevM > 0.01 ? 0.012 : 0.02;
        const cornerTicks: [number, number, number][][] = [
          [
            [-hw - cornerOffset, ringY + 0.002, -hd + tick],
            [-hw - cornerOffset, ringY + 0.002, -hd - cornerOffset],
            [-hw + tick, ringY + 0.002, -hd - cornerOffset],
          ],
          [
            [hw - tick, ringY + 0.002, -hd - cornerOffset],
            [hw + cornerOffset, ringY + 0.002, -hd - cornerOffset],
            [hw + cornerOffset, ringY + 0.002, -hd + tick],
          ],
          [
            [hw + cornerOffset, ringY + 0.002, hd - tick],
            [hw + cornerOffset, ringY + 0.002, hd + cornerOffset],
            [hw - tick, ringY + 0.002, hd + cornerOffset],
          ],
          [
            [-hw + tick, ringY + 0.002, hd + cornerOffset],
            [-hw - cornerOffset, ringY + 0.002, hd + cornerOffset],
            [-hw - cornerOffset, ringY + 0.002, hd - tick],
          ],
        ];

        return (
          <group name="selected-item-tile-occupancy">
            <group position={[cx, 0, cz]} rotation={[0, rotY, 0]}>
              <Line
                points={loop}
                color={accentColor}
                lineWidth={2}
                transparent
                opacity={0.92}
                depthWrite={false}
                renderOrder={8}
              />
              {cornerTicks.map((pts, idx) => (
                <Line
                  key={idx}
                  points={pts}
                  color={accentColor}
                  lineWidth={3}
                  transparent
                  opacity={0.96}
                  depthWrite={false}
                  renderOrder={8}
                />
              ))}
            </group>
          </group>
        );
      })()}

      {/* Active Drag Preview: Ghost Origin Frame + Target AABB Base + Instanced 5 cm Blocked Cells */}
      {tileDragPreview && (() => {
        const { originFootprint, originElevationCm, evaluation } = tileDragPreview;
        const draggedItem = items.find((entry) => entry.id === tileDragPreview.itemId);
        const draggedIsNonBlocking = draggedItem?.nonBlocking === true;

        const originElevM = (originElevationCm ?? 0) / CM_PER_UNIT;
        const targetElevM = (evaluation.elevationCm ?? 0) / CM_PER_UNIT;

        const originFillColor = isNight ? '#94A3B8' : '#4E4659';
        const originBorderColor = isNight ? '#CBD5E1' : '#5B5268';
        const originCellCm = originFootprint.cellCm;
        const oMinX = originFootprint.col * originCellCm;
        const oMaxX = (originFootprint.col + originFootprint.cols) * originCellCm;
        const oMinY = originFootprint.row * originCellCm;
        const oMaxY = (originFootprint.row + originFootprint.rows) * originCellCm;
        const originOverRug =
          originElevM <= 0.01 &&
          !draggedIsNonBlocking &&
          overlapsAnyBounds({ minX: oMinX, maxX: oMaxX, minY: oMinY, maxY: oMaxY }, rugBounds);

        const [ox0, oz0] = coord.cmToWorld(oMinX, oMinY);
        const [ox1, oz1] = coord.cmToWorld(oMaxX, oMaxY);
        const originW = Math.max(0.01, (oMaxX - oMinX) / CM_PER_UNIT);
        const originD = Math.max(0.01, (oMaxY - oMinY) / CM_PER_UNIT);
        const originFillY =
          originElevM > 0.01
            ? originElevM + 0.0055
            : originOverRug
              ? 0.021
              : 0.0055;
        const originPerimeterY =
          originElevM > 0.01
            ? originElevM + 0.0065
            : originOverRug
              ? 0.0216
              : 0.0065;
        const originPerimeter: [number, number, number][] = [
          [ox0, originPerimeterY, oz0],
          [ox1, originPerimeterY, oz0],
          [ox1, originPerimeterY, oz1],
          [ox0, originPerimeterY, oz1],
          [ox0, originPerimeterY, oz0],
        ];

        const targetCellCm = evaluation.footprint.cellCm;
        const tMinX = evaluation.footprint.col * targetCellCm;
        const tMaxX = (evaluation.footprint.col + evaluation.footprint.cols) * targetCellCm;
        const tMinY = evaluation.footprint.row * targetCellCm;
        const tMaxY = (evaluation.footprint.row + evaluation.footprint.rows) * targetCellCm;
        const [tx0, tz0] = coord.cmToWorld(tMinX, tMinY);
        const [tx1, tz1] = coord.cmToWorld(tMaxX, tMaxY);
        const targetW = Math.max(0.01, (tMaxX - tMinX) / CM_PER_UNIT);
        const targetD = Math.max(0.01, (tMaxY - tMinY) / CM_PER_UNIT);
        const targetBaseY = targetElevM > 0.01 ? targetElevM + 0.007 : 0.0235;
        const targetPerimeterY = targetElevM > 0.01 ? targetElevM + 0.009 : 0.0252;
        const targetPerimeter: [number, number, number][] = [
          [tx0, targetPerimeterY, tz0],
          [tx1, targetPerimeterY, tz0],
          [tx1, targetPerimeterY, tz1],
          [tx0, targetPerimeterY, tz1],
          [tx0, targetPerimeterY, tz0],
        ];

        const validFillColor = isNight ? '#22C55E' : '#16A34A';
        const validBorderColor = isNight ? '#4ADE80' : '#15803D';
        const blockedFillColor = isNight ? '#F43F5E' : '#DC2626';
        const blockedBorderColor = isNight ? '#FB7185' : '#B91C1C';
        const hasValidCells = blockedDragTiles.length < evaluation.tiles.length;

        return (
          <group name="tile-drag-preview">
            <mesh
              position={[(ox0 + ox1) / 2, originFillY, (oz0 + oz1) / 2]}
              rotation={[-Math.PI / 2, 0, 0]}
              renderOrder={5}
              raycast={NOOP_RAYCAST}
            >
              <planeGeometry args={[originW, originD]} />
              <meshBasicMaterial
                color={originFillColor}
                transparent
                opacity={0.14}
                depthWrite={false}
              />
            </mesh>
            <Line
              points={originPerimeter}
              color={originBorderColor}
              lineWidth={1.6}
              dashed
              dashSize={0.07}
              gapSize={0.045}
              transparent
              opacity={0.58}
              depthWrite={false}
              renderOrder={6}
            />
            {hasValidCells && (
              <mesh
                position={[(tx0 + tx1) / 2, targetBaseY, (tz0 + tz1) / 2]}
                rotation={[-Math.PI / 2, 0, 0]}
                renderOrder={10}
                raycast={NOOP_RAYCAST}
              >
                <planeGeometry args={[targetW, targetD]} />
                <meshBasicMaterial
                  color={validFillColor}
                  transparent
                  opacity={evaluation.valid ? (isNight ? 0.34 : 0.3) : isNight ? 0.16 : 0.14}
                  depthWrite={false}
                />
              </mesh>
            )}
            <BlockedCellsInstancedOverlay
              blockedTiles={blockedDragTiles}
              cellCm={targetCellCm}
              coord={coord}
              color={blockedFillColor}
              elevationM={targetElevM}
            />
            <Line
              points={targetPerimeter}
              color={evaluation.valid ? validBorderColor : blockedBorderColor}
              lineWidth={evaluation.valid ? 2.2 : 2.5}
              transparent
              opacity={0.95}
              depthWrite={false}
              renderOrder={12}
            />
          </group>
        );
      })()}

      {/* Live Dashed Snap Guide Lines While Dragging */}
      {snapGuides.map((guide, idx) => {
        const isWall = guide.kind === 'wall';
        const guideColor = isWall ? accentColor : isNight ? '#7DD3FC' : '#2563EB';
        const p1 =
          guide.orientation === 'vertical'
            ? coord.cmToWorld(guide.pos, guide.from)
            : coord.cmToWorld(guide.from, guide.pos);
        const p2 =
          guide.orientation === 'vertical'
            ? coord.cmToWorld(guide.pos, guide.to)
            : coord.cmToWorld(guide.to, guide.pos);

        return (
          <Line
            key={`snap-${idx}-${guide.orientation}-${guide.pos}`}
            points={[
              [p1[0], 0.022, p1[1]],
              [p2[0], 0.022, p2[1]],
            ]}
            color={guideColor}
            lineWidth={2}
            dashed
            dashSize={0.07}
            gapSize={0.045}
            transparent
            opacity={0.95}
          />
        );
      })}
    </group>
  );
}

// Re-export clampOpeningOffset helper convenience check if needed internally
export { clampOpeningOffset };
