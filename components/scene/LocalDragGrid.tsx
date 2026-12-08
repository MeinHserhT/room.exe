'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { BASE_GRID_CM, getBoundaryRects, type GridStepCm } from '@/lib/geometry';
import type { BoundaryShape } from '@/lib/geometry/types';
import type { RoomCoordSystem } from './AnimeRoomShell';

const CM_PER_UNIT = 100;
const GRID_ELEVATION_M = 0.0048;
const MAJOR_STEP_M = 0.5;
const LOCAL_FADE_RADIUS_M = 0.55;
const SURFACE_FADE_RADIUS_M = 0.45;

export interface GridFocusBoxCm {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface LocalDragGridProps {
  boundary: BoundaryShape;
  coord: RoomCoordSystem;
  gridStepCm: GridStepCm;
  showGrid: boolean;
  isNight: boolean;
  isDarkFloor: boolean;
  focusBoxCm: GridFocusBoxCm | null;
  elevationM?: number;
  surfaceBoundsCm?: GridFocusBoxCm | null;
}

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vWorldXZ;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldXZ = worldPos.xz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform float uGridStepM;
  uniform float uMajorStepM;
  uniform vec2 uRoomOriginWorld;
  uniform vec3 uMinorColor;
  uniform vec3 uMajorColor;
  uniform float uLocalActive;
  uniform vec2 uFocusMinXZ;
  uniform vec2 uFocusMaxXZ;
  uniform float uFadeRadiusM;
  uniform float uFullRoomOpacity;
  uniform float uFullRoomMinorAlpha;
  uniform float uFullRoomMajorAlpha;
  uniform float uLocalMinorAlpha;
  uniform float uLocalMajorAlpha;
  uniform float uDpr;

  varying vec2 vWorldXZ;

  float gridLineAlpha(vec2 posM, float stepM, float halfWidthPx, float dpr) {
    vec2 cellCoord = posM / stepM;
    vec2 deriv = max(fwidth(cellCoord), vec2(1e-5));
    vec2 gridDist = abs(fract(cellCoord - 0.5) - 0.5);
    vec2 distPx = gridDist / deriv;
    float aa = 0.55;
    vec2 axisLine = 1.0 - smoothstep(max(0.0, halfWidthPx - aa), halfWidthPx + aa, distPx);
    vec2 cellCssPx = (1.0 / deriv) / max(dpr, 1.0);
    vec2 moireFade = smoothstep(2.2, 5.5, cellCssPx);
    axisLine *= moireFade;
    return max(axisLine.x, axisLine.y);
  }

  void main() {
    vec2 roomPosM = vWorldXZ - uRoomOriginWorld;

    float minorHalfPx = 0.52 * uDpr;
    float majorHalfPx = 0.82 * uDpr;

    float minorLine = gridLineAlpha(roomPosM, uGridStepM, minorHalfPx, uDpr);
    float majorLine = gridLineAlpha(roomPosM, uMajorStepM, majorHalfPx, uDpr);

    vec2 boxCenter = 0.5 * (uFocusMinXZ + uFocusMaxXZ);
    vec2 boxHalf = max(0.5 * (uFocusMaxXZ - uFocusMinXZ), vec2(0.01));
    vec2 q = abs(vWorldXZ - boxCenter) - boxHalf;
    float boxDist = length(max(q, vec2(0.0)));
    float localMask = (1.0 - smoothstep(0.04, uFadeRadiusM, boxDist)) * uLocalActive;

    float minorAlpha = minorLine * max(uFullRoomMinorAlpha * uFullRoomOpacity, uLocalMinorAlpha * localMask);
    float majorAlpha = majorLine * max(uFullRoomMajorAlpha * uFullRoomOpacity, uLocalMajorAlpha * localMask);

    float finalAlpha = max(minorAlpha, majorAlpha);
    if (finalAlpha < 0.002) discard;

    float majorWeight = clamp(majorAlpha / max(finalAlpha, 1e-4), 0.0, 1.0);
    vec3 color = mix(uMinorColor, uMajorColor, majorWeight);

    gl_FragColor = vec4(color, finalAlpha);
    #include <colorspace_fragment>
  }
`;

function computeGridAlphas(gridStepCm: GridStepCm, isNight: boolean, isDarkFloor: boolean) {
  const darkBoost = !isNight && isDarkFloor ? 0.03 : 0;

  if (gridStepCm === 5) {
    return {
      fullMinor: (isNight ? 0.13 : 0.10) + darkBoost,
      fullMajor: (isNight ? 0.25 : 0.22) + darkBoost,
      localMinor: (isNight ? 0.27 : 0.23) + darkBoost,
      localMajor: (isNight ? 0.45 : 0.40) + darkBoost,
    };
  }

  if (gridStepCm === 10) {
    return {
      fullMinor: (isNight ? 0.16 : 0.13) + darkBoost,
      fullMajor: (isNight ? 0.27 : 0.24) + darkBoost,
      localMinor: (isNight ? 0.32 : 0.28) + darkBoost,
      localMajor: (isNight ? 0.48 : 0.43) + darkBoost,
    };
  }

  return {
    fullMinor: (isNight ? 0.19 : 0.15) + darkBoost,
    fullMajor: (isNight ? 0.29 : 0.25) + darkBoost,
    localMinor: (isNight ? 0.38 : 0.34) + darkBoost,
    localMajor: (isNight ? 0.52 : 0.47) + darkBoost,
  };
}

function createGridShaderMaterial(fadeRadiusM: number) {
  const uniforms = {
    uGridStepM: { value: 0.05 },
    uMajorStepM: { value: MAJOR_STEP_M },
    uRoomOriginWorld: { value: new THREE.Vector2(0, 0) },
    uMinorColor: { value: new THREE.Color('#3E3347') },
    uMajorColor: { value: new THREE.Color('#2C2638') },
    uLocalActive: { value: 0 },
    uFocusMinXZ: { value: new THREE.Vector2(0, 0) },
    uFocusMaxXZ: { value: new THREE.Vector2(0, 0) },
    uFadeRadiusM: { value: fadeRadiusM },
    uFullRoomOpacity: { value: 0 },
    uFullRoomMinorAlpha: { value: 0.1 },
    uFullRoomMajorAlpha: { value: 0.22 },
    uLocalMinorAlpha: { value: 0.23 },
    uLocalMajorAlpha: { value: 0.4 },
    uDpr: { value: 1 },
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms,
  });

  return { material, uniforms };
}

const NOOP_RAYCAST: THREE.Mesh['raycast'] = () => {};

export function LocalDragGrid({
  boundary,
  coord,
  gridStepCm,
  showGrid,
  isNight,
  isDarkFloor,
  focusBoxCm,
  elevationM = 0,
  surfaceBoundsCm = null,
}: LocalDragGridProps) {
  const gl = useThree((state) => state.gl);
  const floorGroupRef = useRef<THREE.Group | null>(null);
  const surfaceGroupRef = useRef<THREE.Group | null>(null);
  const floorLocalActiveRef = useRef(0);
  const surfaceLocalActiveRef = useRef(0);
  const fullRoomOpacityRef = useRef(showGrid ? 1 : 0);

  const isElevatedActive = focusBoxCm !== null && elevationM > 0.01;
  const effectiveElevationM = elevationM > 0.01 ? elevationM : 0;

  // Build clipped floor-matching PlaneGeometry slabs strictly inside getBoundaryRects(boundary)
  const slabGeometries = useMemo(() => {
    const rects = getBoundaryRects(boundary);
    return rects.map((rect, idx) => {
      const wM = rect.width / CM_PER_UNIT;
      const dM = rect.height / CM_PER_UNIT;
      const [cx, cz] = coord.cmToWorld(rect.x + rect.width / 2, rect.y + rect.height / 2);
      const geom = new THREE.PlaneGeometry(wM, dM);
      geom.rotateX(-Math.PI / 2);
      return { key: `drag-grid-slab-${idx}`, geom, cx, cz };
    });
  }, [boundary, coord]);

  useEffect(() => {
    return () => {
      for (const entry of slabGeometries) {
        entry.geom.dispose();
      }
    };
  }, [slabGeometries]);

  // Clipped tabletop plane geometry when dragging on a supporting surface
  const surfaceSlab = useMemo(() => {
    if (!surfaceBoundsCm) return null;
    const wCm = Math.max(5, surfaceBoundsCm.maxX - surfaceBoundsCm.minX);
    const dCm = Math.max(5, surfaceBoundsCm.maxY - surfaceBoundsCm.minY);
    const wM = wCm / CM_PER_UNIT;
    const dM = dCm / CM_PER_UNIT;
    const [cx, cz] = coord.cmToWorld(
      (surfaceBoundsCm.minX + surfaceBoundsCm.maxX) / 2,
      (surfaceBoundsCm.minY + surfaceBoundsCm.maxY) / 2
    );
    const geom = new THREE.PlaneGeometry(wM, dM);
    geom.rotateX(-Math.PI / 2);
    return { geom, cx, cz };
  }, [surfaceBoundsCm, coord]);

  useEffect(() => {
    return () => {
      surfaceSlab?.geom.dispose();
    };
  }, [surfaceSlab]);

  // Create ShaderMaterials once to avoid runtime recompilation
  const floorShader = useMemo(() => createGridShaderMaterial(LOCAL_FADE_RADIUS_M), []);
  const surfaceShader = useMemo(() => createGridShaderMaterial(SURFACE_FADE_RADIUS_M), []);

  useEffect(() => {
    return () => {
      floorShader.material.dispose();
      surfaceShader.material.dispose();
    };
  }, [floorShader, surfaceShader]);

  // Synchronize step, origin, colors, and theme-calibrated alpha uniforms
  useEffect(() => {
    const [originWorldX, originWorldZ] = coord.cmToWorld(0, 0);
    const minorHex = isNight ? '#A8C0F0' : isDarkFloor ? '#F2DFC8' : '#3E3347';
    const majorHex = isNight ? '#C6D8FC' : isDarkFloor ? '#FFF1DE' : '#2C2638';
    const floorAlphas = computeGridAlphas(gridStepCm, isNight, isDarkFloor);

    const fu = floorShader.uniforms;
    fu.uGridStepM.value = gridStepCm / CM_PER_UNIT;
    fu.uMajorStepM.value = MAJOR_STEP_M;
    fu.uRoomOriginWorld.value.set(originWorldX, originWorldZ);
    fu.uMinorColor.value.set(minorHex);
    fu.uMajorColor.value.set(majorHex);
    fu.uFullRoomMinorAlpha.value = floorAlphas.fullMinor;
    fu.uFullRoomMajorAlpha.value = floorAlphas.fullMajor;
    fu.uLocalMinorAlpha.value = floorAlphas.localMinor;
    fu.uLocalMajorAlpha.value = floorAlphas.localMajor;

    // Tabletop local grid always uses crisp 5 cm precision
    const surfaceAlphas = computeGridAlphas(BASE_GRID_CM as GridStepCm, isNight, true);
    const su = surfaceShader.uniforms;
    su.uGridStepM.value = BASE_GRID_CM / CM_PER_UNIT;
    su.uMajorStepM.value = MAJOR_STEP_M;
    su.uRoomOriginWorld.value.set(originWorldX, originWorldZ);
    su.uMinorColor.value.set(isNight ? '#B8CEFA' : '#FFF4E4');
    su.uMajorColor.value.set(isNight ? '#D4E4FF' : '#FFFFFF');
    su.uFullRoomMinorAlpha.value = 0;
    su.uFullRoomMajorAlpha.value = 0;
    su.uLocalMinorAlpha.value = surfaceAlphas.localMinor + 0.05;
    su.uLocalMajorAlpha.value = surfaceAlphas.localMajor + 0.06;
  }, [coord, gridStepCm, isNight, isDarkFloor, floorShader, surfaceShader]);

  // Keep last active focus box in uniforms so radial spotlight fades out cleanly on drop
  useLayoutEffect(() => {
    if (!focusBoxCm) return;
    const [minX, minZ] = coord.cmToWorld(focusBoxCm.minX, focusBoxCm.minY);
    const [maxX, maxZ] = coord.cmToWorld(focusBoxCm.maxX, focusBoxCm.maxY);
    const x0 = Math.min(minX, maxX);
    const z0 = Math.min(minZ, maxZ);
    const x1 = Math.max(minX, maxX);
    const z1 = Math.max(minZ, maxZ);

    floorShader.uniforms.uFocusMinXZ.value.set(x0, z0);
    floorShader.uniforms.uFocusMaxXZ.value.set(x1, z1);
    surfaceShader.uniforms.uFocusMinXZ.value.set(x0, z0);
    surfaceShader.uniforms.uFocusMaxXZ.value.set(x1, z1);
  }, [coord, focusBoxCm, floorShader, surfaceShader]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const targetFloorLocal = focusBoxCm !== null && !isElevatedActive ? 1 : 0;
    const targetSurfaceLocal = isElevatedActive ? 1 : 0;
    const targetFull = showGrid ? 1 : 0;

    const floorRate = targetFloorLocal > floorLocalActiveRef.current ? 18 : 13;
    let nextFloorLocal =
      floorLocalActiveRef.current +
      (targetFloorLocal - floorLocalActiveRef.current) * (1 - Math.exp(-dt * floorRate));
    if (Math.abs(targetFloorLocal - nextFloorLocal) < 0.003) nextFloorLocal = targetFloorLocal;
    floorLocalActiveRef.current = nextFloorLocal;

    const surfaceRate = targetSurfaceLocal > surfaceLocalActiveRef.current ? 20 : 14;
    let nextSurfaceLocal =
      surfaceLocalActiveRef.current +
      (targetSurfaceLocal - surfaceLocalActiveRef.current) * (1 - Math.exp(-dt * surfaceRate));
    if (Math.abs(targetSurfaceLocal - nextSurfaceLocal) < 0.003) {
      nextSurfaceLocal = targetSurfaceLocal;
    }
    surfaceLocalActiveRef.current = nextSurfaceLocal;

    const fullAlpha = 1 - Math.exp(-dt * 14);
    let nextFull =
      fullRoomOpacityRef.current + (targetFull - fullRoomOpacityRef.current) * fullAlpha;
    if (Math.abs(targetFull - nextFull) < 0.003) nextFull = targetFull;
    fullRoomOpacityRef.current = nextFull;

    const dpr = gl.getPixelRatio();
    floorShader.uniforms.uLocalActive.value = nextFloorLocal;
    floorShader.uniforms.uFullRoomOpacity.value = nextFull;
    floorShader.uniforms.uDpr.value = dpr;

    surfaceShader.uniforms.uLocalActive.value = nextSurfaceLocal;
    surfaceShader.uniforms.uFullRoomOpacity.value = 0;
    surfaceShader.uniforms.uDpr.value = dpr;

    if (floorGroupRef.current) {
      floorGroupRef.current.visible = nextFloorLocal > 0.004 || nextFull > 0.004;
    }
    if (surfaceGroupRef.current) {
      surfaceGroupRef.current.visible = nextSurfaceLocal > 0.004 && effectiveElevationM > 0.01;
    }
  });

  const surfaceY = effectiveElevationM + GRID_ELEVATION_M;

  return (
    <>
      {/* Full-room & floor-level local radial-fade drag grid */}
      <group ref={floorGroupRef} name="local-drag-grid" visible={false}>
        {slabGeometries.map(({ key, geom, cx, cz }) => (
          <mesh
            key={key}
            geometry={geom}
            material={floorShader.material}
            position={[cx, GRID_ELEVATION_M, cz]}
            renderOrder={3}
            raycast={NOOP_RAYCAST}
          />
        ))}
      </group>

      {/* Elevated 5 cm tabletop local drag grid clipped to supporting table or room */}
      <group ref={surfaceGroupRef} name="elevated-local-drag-grid" visible={false}>
        {surfaceSlab ? (
          <mesh
            geometry={surfaceSlab.geom}
            material={surfaceShader.material}
            position={[surfaceSlab.cx, surfaceY, surfaceSlab.cz]}
            renderOrder={9}
            raycast={NOOP_RAYCAST}
          />
        ) : (
          slabGeometries.map(({ key, geom, cx, cz }) => (
            <mesh
              key={`elev-${key}`}
              geometry={geom}
              material={surfaceShader.material}
              position={[cx, surfaceY, cz]}
              renderOrder={9}
              raycast={NOOP_RAYCAST}
            />
          ))
        )}
      </group>
    </>
  );
}
