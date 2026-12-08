'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { getBoundaryRects, type GridStepCm } from '@/lib/geometry';
import type { BoundaryShape } from '@/lib/geometry/types';
import type { RoomCoordSystem } from './AnimeRoomShell';

const CM_PER_UNIT = 100;
const GRID_ELEVATION_M = 0.0048;
const MAJOR_STEP_M = 0.5;
const LOCAL_FADE_RADIUS_M = 0.55;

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

const NOOP_RAYCAST: THREE.Mesh['raycast'] = () => {};

export function LocalDragGrid({
  boundary,
  coord,
  gridStepCm,
  showGrid,
  isNight,
  isDarkFloor,
  focusBoxCm,
}: LocalDragGridProps) {
  const gl = useThree((state) => state.gl);
  const groupRef = useRef<THREE.Group | null>(null);
  const localActiveRef = useRef(0);
  const fullRoomOpacityRef = useRef(showGrid ? 1 : 0);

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

  // Create ShaderMaterial once with strongly typed uniforms to avoid recompilation
  const { material, uniforms } = useMemo(() => {
    const gridUniforms = {
      uGridStepM: { value: 0.05 },
      uMajorStepM: { value: MAJOR_STEP_M },
      uRoomOriginWorld: { value: new THREE.Vector2(0, 0) },
      uMinorColor: { value: new THREE.Color('#3E3347') },
      uMajorColor: { value: new THREE.Color('#2C2638') },
      uLocalActive: { value: 0 },
      uFocusMinXZ: { value: new THREE.Vector2(0, 0) },
      uFocusMaxXZ: { value: new THREE.Vector2(0, 0) },
      uFadeRadiusM: { value: LOCAL_FADE_RADIUS_M },
      uFullRoomOpacity: { value: 0 },
      uFullRoomMinorAlpha: { value: 0.1 },
      uFullRoomMajorAlpha: { value: 0.22 },
      uLocalMinorAlpha: { value: 0.23 },
      uLocalMajorAlpha: { value: 0.4 },
      uDpr: { value: 1 },
    };

    const mat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      uniforms: gridUniforms,
    });

    return { material: mat, uniforms: gridUniforms };
  }, []);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  // Synchronize step, origin, colors, and theme-calibrated alpha uniforms
  useEffect(() => {
    const [originWorldX, originWorldZ] = coord.cmToWorld(0, 0);
    const minorHex = isNight ? '#A8C0F0' : isDarkFloor ? '#F2DFC8' : '#3E3347';
    const majorHex = isNight ? '#C6D8FC' : isDarkFloor ? '#FFF1DE' : '#2C2638';
    const alphas = computeGridAlphas(gridStepCm, isNight, isDarkFloor);

    uniforms.uGridStepM.value = gridStepCm / CM_PER_UNIT;
    uniforms.uMajorStepM.value = MAJOR_STEP_M;
    uniforms.uRoomOriginWorld.value.set(originWorldX, originWorldZ);
    uniforms.uMinorColor.value.set(minorHex);
    uniforms.uMajorColor.value.set(majorHex);
    uniforms.uFullRoomMinorAlpha.value = alphas.fullMinor;
    uniforms.uFullRoomMajorAlpha.value = alphas.fullMajor;
    uniforms.uLocalMinorAlpha.value = alphas.localMinor;
    uniforms.uLocalMajorAlpha.value = alphas.localMajor;
  }, [coord, gridStepCm, isNight, isDarkFloor, uniforms]);

  // Keep last active focus box in uniforms so radial spotlight fades out in place on drop
  useLayoutEffect(() => {
    if (!focusBoxCm) return;
    const [minX, minZ] = coord.cmToWorld(focusBoxCm.minX, focusBoxCm.minY);
    const [maxX, maxZ] = coord.cmToWorld(focusBoxCm.maxX, focusBoxCm.maxY);
    uniforms.uFocusMinXZ.value.set(Math.min(minX, maxX), Math.min(minZ, maxZ));
    uniforms.uFocusMaxXZ.value.set(Math.max(minX, maxX), Math.max(minZ, maxZ));
  }, [coord, focusBoxCm, uniforms]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const targetLocal = focusBoxCm !== null ? 1 : 0;
    const targetFull = showGrid ? 1 : 0;

    const localRate = targetLocal > localActiveRef.current ? 18 : 13;
    const localAlpha = 1 - Math.exp(-dt * localRate);
    let nextLocal = localActiveRef.current + (targetLocal - localActiveRef.current) * localAlpha;
    if (Math.abs(targetLocal - nextLocal) < 0.003) nextLocal = targetLocal;
    localActiveRef.current = nextLocal;

    const fullAlpha = 1 - Math.exp(-dt * 14);
    let nextFull = fullRoomOpacityRef.current + (targetFull - fullRoomOpacityRef.current) * fullAlpha;
    if (Math.abs(targetFull - nextFull) < 0.003) nextFull = targetFull;
    fullRoomOpacityRef.current = nextFull;

    uniforms.uLocalActive.value = nextLocal;
    uniforms.uFullRoomOpacity.value = nextFull;
    uniforms.uDpr.value = gl.getPixelRatio();

    if (groupRef.current) {
      groupRef.current.visible = nextLocal > 0.004 || nextFull > 0.004;
    }
  });

  return (
    <group ref={groupRef} name="local-drag-grid" visible={false}>
      {slabGeometries.map(({ key, geom, cx, cz }) => (
        <mesh
          key={key}
          geometry={geom}
          material={material}
          position={[cx, GRID_ELEVATION_M, cz]}
          renderOrder={3}
          raycast={NOOP_RAYCAST}
        />
      ))}
    </group>
  );
}
