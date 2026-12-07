'use client';

import { useMemo } from 'react';
import * as THREE from 'three';
import { getItemCenter, getOpeningGeometry } from '@/lib/geometry';
import { getPresetById } from '@/lib/catalog';
import type {
  BoundaryShape,
  LightingMood,
  PlacedItem,
  WallOpening,
} from '@/lib/geometry/types';
import {
  CM_PER_UNIT,
  createRoomCoordSystem,
} from './AnimeRoomShell';
import { getDefaultHeightCm } from './toonMaterials';

export interface AnimeLightingProps {
  lightingMood: LightingMood;
  boundary: BoundaryShape;
  openings: WallOpening[];
  items: PlacedItem[];
}

interface MoodLightPreset {
  skyColor: string;
  fogColor: string;
  ambientColor: string;
  ambientIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  rimColor: string;
  rimIntensity: number;
}

const MOOD_PRESETS: Record<LightingMood, MoodLightPreset> = {
  // Makoto Shinkai / Ghibli Golden Hour (Default)
  afternoon: {
    skyColor: '#F2E4D1',
    fogColor: '#EFE0CA',
    ambientColor: '#FFF2DF',
    ambientIntensity: 0.36,
    hemiSky: '#C9D8F4',
    hemiGround: '#DFB995',
    hemiIntensity: 0.88,
    sunColor: '#FFE2B3',
    sunIntensity: 1.85,
    rimColor: '#B8C7F0',
    rimIntensity: 0.32,
  },
  // Airy Cerulean Anime Morning
  morning: {
    skyColor: '#DCEEFB',
    fogColor: '#DCEEFB',
    ambientColor: '#FFFFFF',
    ambientIntensity: 0.42,
    hemiSky: '#C4DFF8',
    hemiGround: '#E7DFD2',
    hemiIntensity: 0.96,
    sunColor: '#FFFDF5',
    sunIntensity: 1.65,
    rimColor: '#D6EBFF',
    rimIntensity: 0.26,
  },
  // Cozy Twilight Indigo Anime Study Night
  night: {
    skyColor: '#121626',
    fogColor: '#121626',
    ambientColor: '#2E3D70',
    ambientIntensity: 0.32,
    hemiSky: '#435899',
    hemiGround: '#241F36',
    hemiIntensity: 0.56,
    sunColor: '#7C96D6',
    sunIntensity: 0.65,
    rimColor: '#6983C7',
    rimIntensity: 0.25,
  },
};

// Cached soft linear fade texture for golden-hour volumetric window sunbeams
let sunbeamTextureCache: THREE.CanvasTexture | null = null;

function getSunbeamTexture(): THREE.CanvasTexture | null {
  if (sunbeamTextureCache) return sunbeamTextureCache;
  if (typeof document === 'undefined') return null;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Vertical soft fade from window head down onto the floor
  const vert = ctx.createLinearGradient(0, 0, 0, 256);
  vert.addColorStop(0, 'rgba(255, 232, 184, 0.0)');
  vert.addColorStop(0.14, 'rgba(255, 224, 162, 0.52)');
  vert.addColorStop(0.68, 'rgba(255, 212, 138, 0.24)');
  vert.addColorStop(1, 'rgba(255, 204, 122, 0.0)');
  ctx.fillStyle = vert;
  ctx.fillRect(0, 0, 128, 256);

  // Soft lateral feathered edges using destination-in mask
  ctx.globalCompositeOperation = 'destination-in';
  const horiz = ctx.createLinearGradient(0, 0, 128, 0);
  horiz.addColorStop(0, 'rgba(0, 0, 0, 0)');
  horiz.addColorStop(0.2, 'rgba(0, 0, 0, 1)');
  horiz.addColorStop(0.8, 'rgba(0, 0, 0, 1)');
  horiz.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = horiz;
  ctx.fillRect(0, 0, 128, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  sunbeamTextureCache = tex;
  return tex;
}

const NIGHT_LAMP_PRIORITY_KINDS = new Set([
  'nightstand',
  'desk',
  'vanity',
  'bed',
  'tv-stand',
  'sofa',
]);

interface WindowSunbeamSpec {
  id: string;
  position: [number, number, number];
  rotationY: number;
  beamWidth: number;
  beamLength: number;
  floorPoolPos: [number, number, number];
  floorPoolSize: [number, number];
}

interface CozyNightLampSpec {
  id: string;
  position: [number, number, number];
  intensity: number;
  distance: number;
}

export function AnimeLighting({
  lightingMood,
  boundary,
  openings,
  items,
}: AnimeLightingProps) {
  const coord = useMemo(() => createRoomCoordSystem(boundary), [boundary]);
  const preset = MOOD_PRESETS[lightingMood];
  const sunbeamTex = useMemo(() => getSunbeamTexture(), []);

  const shadowSpan = Math.max(coord.widthM, coord.depthM) * 0.95 + 1.6;
  const fogNear = Math.max(12, coord.diagonalM * 2.5);
  const fogFar = Math.max(30, coord.diagonalM * 5.8);

  const sunPosition = useMemo((): [number, number, number] => {
    if (lightingMood === 'afternoon') {
      return [coord.widthM * 0.72 + 2.3, 4.3, coord.depthM * 0.48 + 1.9];
    }
    if (lightingMood === 'morning') {
      return [coord.widthM * 0.55 + 1.9, 6.2, -coord.depthM * 0.45 - 1.5];
    }
    return [-coord.widthM * 0.65 - 2.1, 5.4, -coord.depthM * 0.52 - 1.6];
  }, [lightingMood, coord.widthM, coord.depthM]);

  const rimPosition = useMemo((): [number, number, number] => {
    return [-sunPosition[0] * 0.65, 3.2, -sunPosition[2] * 0.65];
  }, [sunPosition]);

  // Slanted golden sunbeams streaming inward from window openings during afternoon (and soft daylight in morning)
  const windowSunbeams = useMemo((): WindowSunbeamSpec[] => {
    if (lightingMood === 'night') return [];

    const specs: WindowSunbeamSpec[] = [];
    for (const opening of openings) {
      if (opening.kind !== 'window') continue;
      const geom = getOpeningGeometry(opening, boundary);
      if (!geom) continue;

      const midX = (geom.start.x + geom.end.x) / 2;
      const midY = (geom.start.y + geom.end.y) / 2;
      const [wx, wz] = coord.cmToWorld(midX, midY);
      const nx = geom.inwardNormal.x;
      const nz = geom.inwardNormal.y;

      const beamWidth = Math.max(0.55, geom.width / CM_PER_UNIT);
      const beamReach = Math.min(2.1, Math.max(1.2, coord.diagonalM * 0.34));
      const beamHeight = 1.75;
      const beamLength = Math.hypot(beamReach, beamHeight);

      // Rotate local +Z along the inward normal
      const rotationY = Math.atan2(nx, nz);

      specs.push({
        id: opening.id,
        position: [wx + nx * (beamReach * 0.48), 1.05, wz + nz * (beamReach * 0.48)],
        rotationY,
        beamWidth,
        beamLength,
        floorPoolPos: [wx + nx * (beamReach * 0.62), 0.005, wz + nz * (beamReach * 0.62)],
        floorPoolSize: [beamWidth * 0.96, beamReach * 0.72],
      });
    }
    return specs;
  }, [lightingMood, openings, boundary, coord]);

  // Cozy golden point lights above desks, nightstands, and beds during night mode
  const nightLamps = useMemo((): CozyNightLampSpec[] => {
    if (lightingMood !== 'night') return [];

    const candidates: Array<{ item: PlacedItem; priority: number; heightCm: number }> = [];
    for (const item of items) {
      const cat = getPresetById(item.presetId);
      const svgKind = cat?.svgKind ?? 'custom';
      if (!NIGHT_LAMP_PRIORITY_KINDS.has(svgKind)) continue;
      const priority =
        svgKind === 'nightstand' || svgKind === 'desk'
          ? 0
          : svgKind === 'vanity' || svgKind === 'tv-stand'
            ? 1
            : 2;
      const heightCm = item.height ?? cat?.defaultHeight ?? getDefaultHeightCm(svgKind);
      candidates.push({ item, priority, heightCm });
    }

    candidates.sort((a, b) => a.priority - b.priority);

    const selected: CozyNightLampSpec[] = [];
    for (const entry of candidates) {
      if (selected.length >= 3) break;
      const center = getItemCenter(entry.item);
      const [wx, wz] = coord.cmToWorld(center.x, center.y);
      const tooClose = selected.some(
        (existing) => Math.hypot(existing.position[0] - wx, existing.position[2] - wz) < 1.15
      );
      if (tooClose) continue;

      const wy = Math.min(2.15, entry.heightCm / CM_PER_UNIT + 0.48);
      selected.push({
        id: entry.item.id,
        position: [wx, wy, wz],
        intensity: entry.priority === 0 ? 1.85 : 1.35,
        distance: 3.8,
      });
    }

    if (selected.length === 0) {
      selected.push({
        id: 'default-night-lantern',
        position: [0, 1.85, 0],
        intensity: 1.45,
        distance: Math.max(4.6, coord.diagonalM * 1.1),
      });
    }

    return selected;
  }, [lightingMood, items, coord]);

  return (
    <group name="anime-lighting">
      <color attach="background" args={[preset.skyColor]} />
      <fog attach="fog" args={[preset.fogColor, fogNear, fogFar]} />

      <ambientLight color={preset.ambientColor} intensity={preset.ambientIntensity} />
      <hemisphereLight
        color={preset.hemiSky}
        groundColor={preset.hemiGround}
        intensity={preset.hemiIntensity}
      />

      {/* Key Directional Sun / Moon with 2048px soft shadows */}
      <directionalLight
        position={sunPosition}
        color={preset.sunColor}
        intensity={preset.sunIntensity}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={0.5}
        shadow-camera-far={24}
        shadow-camera-left={-shadowSpan}
        shadow-camera-right={shadowSpan}
        shadow-camera-top={shadowSpan}
        shadow-camera-bottom={-shadowSpan}
        shadow-bias={-0.0004}
        shadow-normalBias={0.028}
      />

      {/* Subtle anime cel-shading rim fill */}
      <directionalLight
        position={rimPosition}
        color={preset.rimColor}
        intensity={preset.rimIntensity}
      />

      {/* Soft slanted volumetric window sunbeams (Golden Hour afternoon & delicate morning) */}
      {windowSunbeams.map((beam) => (
        <group key={`sunbeam-${beam.id}`}>
          <group position={beam.position} rotation={[0, beam.rotationY, 0]}>
            <mesh rotation={[-Math.PI * 0.28, 0, 0]} renderOrder={5}>
              <planeGeometry args={[beam.beamWidth, beam.beamLength]} />
              <meshBasicMaterial
                map={sunbeamTex ?? undefined}
                color={lightingMood === 'afternoon' ? '#FFD494' : '#E3F4FF'}
                transparent
                opacity={lightingMood === 'afternoon' ? 0.34 : 0.14}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          </group>

          {/* Warm sunlit pool cast onto the room floor */}
          <group position={beam.floorPoolPos} rotation={[0, beam.rotationY, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
              <planeGeometry args={beam.floorPoolSize} />
              <meshBasicMaterial
                map={sunbeamTex ?? undefined}
                color={lightingMood === 'afternoon' ? '#FFE1A8' : '#EBF7FF'}
                transparent
                opacity={lightingMood === 'afternoon' ? 0.24 : 0.1}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          </group>
        </group>
      ))}

      {/* Cozy warm golden night lamps illuminating study & bedside areas */}
      {nightLamps.map((lamp) => (
        <pointLight
          key={`night-lamp-${lamp.id}`}
          position={lamp.position}
          color="#FFB966"
          intensity={lamp.intensity}
          distance={lamp.distance}
          decay={2}
        />
      ))}
    </group>
  );
}
