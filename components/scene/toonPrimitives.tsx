'use client';

import * as THREE from 'three';
import { Edges } from '@react-three/drei';
import type { LightingMood } from '@/lib/geometry/types';

export interface FurnitureMeshContext {
  w: number;
  d: number;
  h: number;
  color: string;
  variant: string;
  lightingMood: LightingMood;
  inkColor: string;
  grad3: THREE.DataTexture;
  grad4: THREE.DataTexture;
  lampGlow: number;
  screenGlow: number;
}

// Warm Studio Ghibli / Shinkai wood, linen, metal, and botanical base tones
export const WOOD_HONEY = '#C99663';
export const WOOD_OAK = '#D6AB7A';
export const WOOD_WALNUT = '#7A553E';
export const WOOD_BIRCH = '#E5CFAF';
export const LINEN_CREAM = '#F7F1E5';
export const METAL_DARK = '#3B3A49';
export const METAL_BRASS = '#D5A960';
export const TERRACOTTA = '#C87552';
export const LEAF_DARK = '#3C6E47';
export const LEAF_MID = '#4E8557';
export const LEAF_LIGHT = '#69A06B';
export const BOOK_COLORS = [
  '#C25438',
  '#4F778C',
  '#D8A24A',
  '#5E8565',
  '#E8DAC2',
  '#7E648F',
] as const;

export interface ToonBoxProps {
  pos: [number, number, number];
  size: [number, number, number];
  color: string;
  grad: THREE.DataTexture;
  ink?: string;
  edges?: boolean;
  emissive?: string;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  rot?: [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
}

export function ToonBox({
  pos,
  size,
  color,
  grad,
  ink,
  edges = false,
  emissive,
  emissiveIntensity = 0,
  transparent = false,
  opacity = 1,
  rot,
  castShadow = true,
  receiveShadow = true,
}: ToonBoxProps) {
  return (
    <mesh
      position={pos}
      rotation={rot}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    >
      <boxGeometry args={size} />
      <meshToonMaterial
        color={color}
        gradientMap={grad}
        emissive={emissive ?? '#000000'}
        emissiveIntensity={emissiveIntensity}
        transparent={transparent}
        opacity={opacity}
      />
      {edges && ink && <Edges threshold={22} color={ink} scale={1.002} />}
    </mesh>
  );
}
