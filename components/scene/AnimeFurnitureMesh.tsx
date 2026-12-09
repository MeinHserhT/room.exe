'use client';

import { memo, useMemo } from 'react';
import * as THREE from 'three';
import { Edges } from '@react-three/drei';
import { getDefaultHeightForSvgKind } from '@/lib/catalog';
import type { LightingMood, PlacedItem } from '@/lib/geometry/types';
import { CustomGlbMesh } from './CustomGlbMesh';
import { renderDecorFurnitureMesh } from './DecorFurnitureMeshes';
import { renderTabletopMesh } from './TabletopMeshes';
import { renderWallMountedMesh } from './WallMountedMeshes';
import {
  getCheckeredRugTexture,
  getErgoMeshTexture,
  getToonGradientMap,
  getWovenRugTexture,
  mixHex,
  resolveOutlineColor,
  tintHex,
} from './toonMaterials';
import {
  BOOK_COLORS,
  LEAF_DARK,
  LEAF_LIGHT,
  LEAF_MID,
  LINEN_CREAM,
  METAL_BRASS,
  METAL_DARK,
  ToonBox,
  WOOD_BIRCH,
  WOOD_HONEY,
  WOOD_OAK,
  WOOD_WALNUT,
  type FurnitureMeshContext,
} from './toonPrimitives';

export interface AnimeFurnitureMeshProps {
  item: PlacedItem;
  svgKind: string;
  lightingMood: LightingMood;
  isSelected?: boolean;
  issueSeverity?: 'error' | 'warning' | null;
}

type MeshContext = FurnitureMeshContext;

// ---------------------------------------------------------------------------
// 1. BED ('japanese-low' | 'nordic-oak' | 'cozy-canopy')
// ---------------------------------------------------------------------------

function BedMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;
  const duvetColor = color;
  const duvetFold = tintHex(color, 0.28);
  const frameWood = mixHex(WOOD_HONEY, color, 0.12);
  const pillowCount = w >= 1.38 ? 2 : 1;

  if (variant === 'nordic-oak') {
    const legH = 0.16;
    const baseH = 0.1;
    const mattH = 0.2;
    const headH = Math.max(h, 0.86);
    const mattTop = legH + baseH + mattH;

    return (
      <group>
        {/* 4 tapered oak legs */}
        {(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ] as const
        ).map(([sx, sz], i) => (
          <mesh
            key={i}
            position={[sx * (w / 2 - 0.08), legH / 2, sz * (d / 2 - 0.08)]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.028, 0.02, legH, 10]} />
            <meshToonMaterial color={WOOD_OAK} gradientMap={grad3} />
          </mesh>
        ))}

        {/* Wooden bed frame */}
        <ToonBox
          pos={[0, legH + baseH / 2, 0]}
          size={[w, baseH, d]}
          color={WOOD_OAK}
          grad={grad3}
          ink={inkColor}
          edges
        />

        {/* Slatted Nordic headboard at -Z */}
        <ToonBox
          pos={[0, headH - 0.04, -d / 2 + 0.035]}
          size={[w, 0.065, 0.06]}
          color={WOOD_OAK}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {[-1, 1].map((sx) => (
          <ToonBox
            key={sx}
            pos={[sx * (w / 2 - 0.03), headH / 2, -d / 2 + 0.035]}
            size={[0.055, headH, 0.055]}
            color={WOOD_OAK}
            grad={grad3}
          />
        ))}
        {Array.from({ length: 5 }).map((_, i) => {
          const t = (i + 1) / 6 - 0.5;
          return (
            <ToonBox
              key={i}
              pos={[t * (w - 0.14), (legH + headH) / 2, -d / 2 + 0.035]}
              size={[0.04, headH - legH - 0.08, 0.03]}
              color={tintHex(WOOD_OAK, 0.08)}
              grad={grad3}
            />
          );
        })}

        {/* Plush mattress */}
        <ToonBox
          pos={[0, legH + baseH + mattH / 2, 0.03]}
          size={[w - 0.06, mattH, d - 0.1]}
          color={LINEN_CREAM}
          grad={grad4}
          ink={inkColor}
          edges
        />

        {/* Folded cozy duvet over lower 62% (+Z side) */}
        <ToonBox
          pos={[0, mattTop + 0.025, d * 0.15]}
          size={[w - 0.04, 0.07, d * 0.62]}
          color={duvetColor}
          grad={grad4}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[0, mattTop + 0.055, -d * 0.12]}
          size={[w - 0.05, 0.045, 0.18]}
          color={duvetFold}
          grad={grad4}
        />

        {/* Pillows + bolster */}
        {Array.from({ length: pillowCount }).map((_, idx) => {
          const px = pillowCount === 2 ? (idx === 0 ? -w * 0.23 : w * 0.23) : 0;
          const pw = pillowCount === 2 ? w * 0.38 : Math.min(w * 0.6, 0.62);
          return (
            <mesh
              key={idx}
              position={[px, mattTop + 0.065, -d / 2 + 0.25]}
              scale={[pw / 0.32, 0.34, 0.72]}
              castShadow
              receiveShadow
            >
              <sphereGeometry args={[0.16, 12, 10]} />
              <meshToonMaterial color="#FFFDF8" gradientMap={grad4} />
            </mesh>
          );
        })}
        <mesh
          position={[0, mattTop + 0.055, -d / 2 + 0.44]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[0.052, 0.052, Math.min(w * 0.56, 0.72), 12]} />
          <meshToonMaterial color={tintHex(duvetColor, -0.18)} gradientMap={grad4} />
        </mesh>
      </group>
    );
  }

  if (variant === 'cozy-canopy') {
    const canopyH = Math.max(h * 1.9, 1.85);
    const frameH = 0.22;
    const mattH = 0.2;
    const mattTop = frameH + mattH;
    const postT = 0.048;

    return (
      <group>
        {/* Bed base */}
        <ToonBox
          pos={[0, frameH / 2 + 0.04, 0]}
          size={[w - 0.02, frameH, d - 0.02]}
          color={WOOD_BIRCH}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Upholstered soft headboard */}
        <ToonBox
          pos={[0, 0.54, -d / 2 + 0.06]}
          size={[w - 0.1, 0.56, 0.08]}
          color={tintHex(duvetColor, -0.1)}
          grad={grad4}
          ink={inkColor}
          edges
        />
        {/* 4 canopy corner posts */}
        {(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ] as const
        ).map(([sx, sz], i) => (
          <ToonBox
            key={i}
            pos={[sx * (w / 2 - postT / 2), canopyH / 2, sz * (d / 2 - postT / 2)]}
            size={[postT, canopyH, postT]}
            color={WOOD_BIRCH}
            grad={grad3}
            ink={inkColor}
            edges
          />
        ))}
        {/* Top canopy rails */}
        <ToonBox
          pos={[0, canopyH - postT / 2, -d / 2 + postT / 2]}
          size={[w, postT, postT]}
          color={WOOD_BIRCH}
          grad={grad3}
        />
        <ToonBox
          pos={[0, canopyH - postT / 2, d / 2 - postT / 2]}
          size={[w, postT, postT]}
          color={WOOD_BIRCH}
          grad={grad3}
        />
        <ToonBox
          pos={[-w / 2 + postT / 2, canopyH - postT / 2, 0]}
          size={[postT, postT, d]}
          color={WOOD_BIRCH}
          grad={grad3}
        />
        <ToonBox
          pos={[w / 2 - postT / 2, canopyH - postT / 2, 0]}
          size={[postT, postT, d]}
          color={WOOD_BIRCH}
          grad={grad3}
        />
        {/* Soft draped sheer canopy valance */}
        <ToonBox
          pos={[0, canopyH - 0.02, -d * 0.14]}
          size={[w - 0.08, 0.025, d * 0.62]}
          color="#FFFBF2"
          grad={grad3}
          transparent
          opacity={0.72}
          castShadow={false}
        />

        {/* Mattress & layered throw */}
        <ToonBox
          pos={[0, frameH + 0.04 + mattH / 2, 0.03]}
          size={[w - 0.08, mattH, d - 0.12]}
          color={LINEN_CREAM}
          grad={grad4}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[0, mattTop + 0.06, d * 0.14]}
          size={[w - 0.06, 0.075, d * 0.62]}
          color={duvetColor}
          grad={grad4}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[0, mattTop + 0.095, d * 0.34]}
          size={[w - 0.04, 0.035, d * 0.2]}
          color={tintHex(duvetColor, -0.22)}
          grad={grad4}
        />

        {/* Plump pillows */}
        {Array.from({ length: pillowCount }).map((_, idx) => {
          const px = pillowCount === 2 ? (idx === 0 ? -w * 0.22 : w * 0.22) : 0;
          const pw = pillowCount === 2 ? w * 0.36 : Math.min(w * 0.58, 0.6);
          return (
            <mesh
              key={idx}
              position={[px, mattTop + 0.11, -d / 2 + 0.28]}
              scale={[pw / 0.32, 0.36, 0.72]}
              castShadow
              receiveShadow
            >
              <sphereGeometry args={[0.16, 12, 10]} />
              <meshToonMaterial color="#FFFDF8" gradientMap={grad4} />
            </mesh>
          );
        })}
      </group>
    );
  }

  // Default: 'japanese-low'
  const plinthH = 0.05;
  const deckH = 0.09;
  const mattH = 0.16;
  const headH = Math.min(Math.max(h * 0.72, 0.54), 0.78);
  const mattTop = plinthH + deckH + mattH;

  return (
    <group>
      {/* Recessed shadow plinth */}
      <ToonBox
        pos={[0, plinthH / 2, 0]}
        size={[w - 0.16, plinthH, d - 0.16]}
        color={WOOD_WALNUT}
        grad={grad3}
      />
      {/* Wide Japanese low wood platform */}
      <ToonBox
        pos={[0, plinthH + deckH / 2, 0]}
        size={[w, deckH, d]}
        color={frameWood}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Low horizontal ledge headboard at -Z */}
      <ToonBox
        pos={[0, headH / 2, -d / 2 + 0.045]}
        size={[w, headH, 0.08]}
        color={frameWood}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Inset plush futon mattress */}
      <ToonBox
        pos={[0, plinthH + deckH + mattH / 2, 0.03]}
        size={[w - 0.14, mattH, d - 0.18]}
        color={LINEN_CREAM}
        grad={grad4}
        ink={inkColor}
        edges
      />
      {/* Cozy folded duvet */}
      <ToonBox
        pos={[0, mattTop + 0.025, d * 0.14]}
        size={[w - 0.12, 0.07, d * 0.6]}
        color={duvetColor}
        grad={grad4}
        ink={inkColor}
        edges
      />
      <ToonBox
        pos={[0, mattTop + 0.055, -d * 0.13]}
        size={[w - 0.13, 0.04, 0.16]}
        color={duvetFold}
        grad={grad4}
      />
      {/* 1 or 2 plump pillows */}
      {Array.from({ length: pillowCount }).map((_, idx) => {
        const px = pillowCount === 2 ? (idx === 0 ? -w * 0.21 : w * 0.21) : 0;
        const pw = pillowCount === 2 ? w * 0.35 : Math.min(w * 0.54, 0.58);
        return (
          <mesh
            key={idx}
            position={[px, mattTop + 0.06, -d / 2 + 0.26]}
            scale={[pw / 0.32, 0.35, 0.7]}
            castShadow
            receiveShadow
          >
            <sphereGeometry args={[0.16, 12, 10]} />
            <meshToonMaterial color="#FFFDF8" gradientMap={grad4} />
          </mesh>
        );
      })}
    </group>
  );
}

// ---------------------------------------------------------------------------
// 2. NIGHTSTAND ('wooden-lamp' | 'minimal-drawer' | 'rattan-round')
// ---------------------------------------------------------------------------

function NightstandMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4, lampGlow } = ctx;
  const bodyWood = mixHex(WOOD_HONEY, color, 0.35);

  if (variant === 'minimal-drawer') {
    const legH = h * 0.56;
    const boxH = h * 0.42;
    const topY = legH + boxH;

    return (
      <group>
        {(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ] as const
        ).map(([sx, sz], i) => (
          <mesh
            key={i}
            position={[sx * (w / 2 - 0.045), legH / 2, sz * (d / 2 - 0.045)]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.016, 0.012, legH, 8]} />
            <meshToonMaterial color={WOOD_OAK} gradientMap={grad3} />
          </mesh>
        ))}
        <ToonBox
          pos={[0, legH + boxH / 2, 0]}
          size={[w, boxH, d]}
          color={bodyWood}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Single drawer front on +Z */}
        <ToonBox
          pos={[0, legH + boxH / 2, d / 2 + 0.008]}
          size={[w - 0.05, boxH - 0.05, 0.016]}
          color={tintHex(color, 0.1)}
          grad={grad3}
        />
        <ToonBox
          pos={[0, legH + boxH / 2, d / 2 + 0.022]}
          size={[w * 0.24, 0.018, 0.016]}
          color={WOOD_WALNUT}
          grad={grad3}
        />
        {/* Retro anime alarm clock */}
        <mesh position={[w * 0.14, topY + 0.06, -d * 0.08]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.055, 0.055, 0.04, 14]} />
          <meshToonMaterial color="#C8553D" gradientMap={grad3} />
        </mesh>
        <mesh position={[w * 0.14, topY + 0.06, -d * 0.058]}>
          <circleGeometry args={[0.042, 14]} />
          <meshToonMaterial
            color="#FFF8EC"
            gradientMap={grad3}
            emissive="#FF9E64"
            emissiveIntensity={lampGlow * 0.65}
          />
        </mesh>
        {/* Twin alarm bells */}
        {[-0.036, 0.036].map((bx, i) => (
          <mesh key={i} position={[w * 0.14 + bx, topY + 0.115, -d * 0.08]} castShadow>
            <sphereGeometry args={[0.018, 8, 8]} />
            <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
          </mesh>
        ))}
      </group>
    );
  }

  if (variant === 'rattan-round') {
    const r = Math.min(w, d) / 2;
    return (
      <group>
        {/* Cylindrical woven body */}
        <mesh position={[0, h / 2 - 0.015, 0]} scale={[w / (2 * r), 1, d / (2 * r)]} castShadow receiveShadow>
          <cylinderGeometry args={[r * 0.92, r * 0.88, h - 0.03, 18]} />
          <meshToonMaterial color={mixHex('#D9B98B', color, 0.25)} gradientMap={grad3} />
          <Edges threshold={26} color={inkColor} scale={1.003} />
        </mesh>
        {/* Woven rattan ring accents */}
        {[h * 0.28, h * 0.68].map((ry, i) => (
          <mesh key={i} position={[0, ry, 0]} scale={[w / (2 * r), 1, d / (2 * r)]}>
            <cylinderGeometry args={[r * 0.945, r * 0.945, 0.02, 18]} />
            <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
          </mesh>
        ))}
        {/* Smooth tabletop */}
        <mesh position={[0, h - 0.015, 0]} scale={[w / (2 * r), 1, d / (2 * r)]} castShadow receiveShadow>
          <cylinderGeometry args={[r, r, 0.03, 18]} />
          <meshToonMaterial color={WOOD_BIRCH} gradientMap={grad3} />
          <Edges threshold={24} color={inkColor} scale={1.003} />
        </mesh>
        {/* Cozy glowing candle / mini-lantern on top */}
        <mesh position={[0, h + 0.055, 0]} castShadow>
          <cylinderGeometry args={[0.042, 0.046, 0.11, 12]} />
          <meshToonMaterial
            color="#FFF3D9"
            gradientMap={grad4}
            emissive="#FFB24C"
            emissiveIntensity={lampGlow * 0.95}
          />
        </mesh>
        <mesh position={[0, h + 0.125, 0]}>
          <sphereGeometry args={[0.018, 8, 8]} />
          <meshToonMaterial
            color="#FFE08A"
            gradientMap={grad3}
            emissive="#FFA43B"
            emissiveIntensity={lampGlow > 0.1 ? 1.5 : 0.25}
          />
        </mesh>
      </group>
    );
  }

  // Default: 'wooden-lamp'
  const legH = 0.08;
  const cabH = Math.max(0.28, h - legH);
  const drawerH = (cabH - 0.07) / 2;
  const topY = legH + cabH;

  return (
    <group>
      {(
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const
      ).map(([sx, sz], i) => (
        <ToonBox
          key={i}
          pos={[sx * (w / 2 - 0.04), legH / 2, sz * (d / 2 - 0.04)]}
          size={[0.04, legH, 0.04]}
          color={WOOD_WALNUT}
          grad={grad3}
        />
      ))}

      {/* 2-drawer cabinet */}
      <ToonBox
        pos={[0, legH + cabH / 2, 0]}
        size={[w, cabH, d]}
        color={bodyWood}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {[0, 1].map((idx) => {
        const dy = legH + 0.03 + drawerH / 2 + idx * (drawerH + 0.015);
        return (
          <group key={idx}>
            <ToonBox
              pos={[0, dy, d / 2 + 0.008]}
              size={[w - 0.05, drawerH - 0.01, 0.016]}
              color={tintHex(bodyWood, 0.12)}
              grad={grad3}
            />
            <mesh position={[0, dy, d / 2 + 0.026]} castShadow>
              <sphereGeometry args={[0.015, 8, 8]} />
              <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
            </mesh>
          </group>
        );
      })}

      {/* Glowing anime mushroom/fabric bedside lamp */}
      <group position={[-w * 0.12, topY, -d * 0.06]}>
        <mesh position={[0, 0.055, 0]} castShadow>
          <cylinderGeometry args={[0.032, 0.05, 0.11, 12]} />
          <meshToonMaterial color="#EAE1D4" gradientMap={grad3} />
        </mesh>
        <mesh position={[0, 0.16, 0]} castShadow>
          <cylinderGeometry args={[0.065, 0.115, 0.12, 14]} />
          <meshToonMaterial
            color="#FFF2D6"
            gradientMap={grad4}
            emissive="#FFB454"
            emissiveIntensity={lampGlow * 1.25}
          />
          <Edges threshold={28} color={inkColor} scale={1.004} />
        </mesh>
      </group>

      {/* Tiny bedside book */}
      <ToonBox
        pos={[w * 0.2, topY + 0.018, d * 0.12]}
        size={[0.13, 0.032, 0.17]}
        color={BOOK_COLORS[0]}
        grad={grad3}
        rot={[0, 0.22, 0]}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 3. WARDROBE-HINGED ('oak-slatted' | 'pastel-panel' | 'glass-frame')
// ---------------------------------------------------------------------------

function WardrobeHingedMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3 } = ctx;
  const doorCount = w >= 1.45 ? 3 : 2;
  const doorW = (w - 0.04) / doorCount;
  const plinthH = 0.08;
  const doorH = h - plinthH - 0.04;
  const doorCenterY = plinthH + doorH / 2 + 0.01;

  if (variant === 'glass-frame') {
    const frameColor = tintHex(WOOD_WALNUT, 0.06);
    const shelfYs = [h * 0.28, h * 0.5, h * 0.72];

    return (
      <group>
        {/* Outer cabinet shell (back, sides, top, bottom) */}
        <ToonBox
          pos={[0, h / 2, -d / 2 + 0.02]}
          size={[w, h, 0.04]}
          color={tintHex(WOOD_OAK, 0.15)}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[-w / 2 + 0.025, h / 2, 0]}
          size={[0.05, h, d]}
          color={frameColor}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[w / 2 - 0.025, h / 2, 0]}
          size={[0.05, h, d]}
          color={frameColor}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[0, h - 0.025, 0]}
          size={[w, 0.05, d]}
          color={frameColor}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[0, plinthH / 2, 0]}
          size={[w, plinthH, d]}
          color={frameColor}
          grad={grad3}
        />

        {/* Interior shelves & folded clothes stacks */}
        {shelfYs.map((sy, idx) => (
          <group key={idx}>
            <ToonBox
              pos={[0, sy, -0.02]}
              size={[w - 0.1, 0.028, d - 0.1]}
              color={WOOD_BIRCH}
              grad={grad3}
            />
            <ToonBox
              pos={[-w * 0.22, sy + 0.075, -0.02]}
              size={[w * 0.34, 0.11, d * 0.56]}
              color={idx % 2 === 0 ? color : tintHex(color, 0.24)}
              grad={grad3}
            />
            <ToonBox
              pos={[w * 0.22, sy + 0.065, -0.02]}
              size={[w * 0.3, 0.09, d * 0.54]}
              color={BOOK_COLORS[(idx + 1) % BOOK_COLORS.length] ?? '#E8DAC2'}
              grad={grad3}
            />
          </group>
        ))}

        {/* Semi-translucent display glass doors */}
        {Array.from({ length: doorCount }).map((_, idx) => {
          const dx = -w / 2 + 0.02 + doorW * (idx + 0.5);
          return (
            <group key={idx} position={[dx, doorCenterY, d / 2 - 0.015]}>
              <ToonBox
                pos={[0, 0, 0]}
                size={[doorW - 0.03, doorH - 0.03, 0.018]}
                color="#DDF0F8"
                grad={grad3}
                transparent
                opacity={0.34}
                ink={inkColor}
                edges
                castShadow={false}
              />
              <ToonBox
                pos={[idx === 0 ? doorW * 0.38 : -doorW * 0.38, 0, 0.02]}
                size={[0.018, 0.18, 0.02]}
                color={METAL_BRASS}
                grad={grad3}
              />
            </group>
          );
        })}
      </group>
    );
  }

  if (variant === 'pastel-panel') {
    return (
      <group>
        <ToonBox
          pos={[0, plinthH / 2, -0.01]}
          size={[w - 0.04, plinthH, d - 0.04]}
          color={tintHex(color, -0.2)}
          grad={grad3}
        />
        <ToonBox
          pos={[0, plinthH + (h - plinthH) / 2, -0.01]}
          size={[w, h - plinthH, d - 0.02]}
          color={color}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Crown top trim */}
        <ToonBox
          pos={[0, h + 0.01, 0.005]}
          size={[w + 0.03, 0.035, d + 0.02]}
          color={tintHex(color, 0.15)}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Framed doors + round wooden knobs */}
        {Array.from({ length: doorCount }).map((_, idx) => {
          const dx = -w / 2 + 0.02 + doorW * (idx + 0.5);
          const knobX = idx === 0 ? doorW * 0.36 : -doorW * 0.36;
          return (
            <group key={idx} position={[dx, doorCenterY, d / 2]}>
              <ToonBox
                pos={[0, 0, 0]}
                size={[doorW - 0.016, doorH, 0.022]}
                color={tintHex(color, 0.08)}
                grad={grad3}
                ink={inkColor}
                edges
              />
              <ToonBox
                pos={[0, 0, 0.014]}
                size={[doorW - 0.1, doorH - 0.16, 0.01]}
                color={tintHex(color, 0.2)}
                grad={grad3}
              />
              <mesh position={[knobX, -0.04, 0.032]} castShadow>
                <sphereGeometry args={[0.024, 10, 10]} />
                <meshToonMaterial color={WOOD_HONEY} gradientMap={grad3} />
              </mesh>
            </group>
          );
        })}
      </group>
    );
  }

  // Default: 'oak-slatted'
  const woodBody = mixHex(WOOD_OAK, color, 0.25);
  const slatCount = Math.max(6, Math.round(w * 9));

  return (
    <group>
      <ToonBox
        pos={[0, plinthH / 2, -0.015]}
        size={[w - 0.04, plinthH, d - 0.04]}
        color={WOOD_WALNUT}
        grad={grad3}
      />
      <ToonBox
        pos={[0, plinthH + (h - plinthH) / 2, -0.01]}
        size={[w, h - plinthH, d - 0.02]}
        color={woodBody}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Vertical wooden slats across doors */}
      {Array.from({ length: slatCount }).map((_, i) => {
        const sx = -w / 2 + ((i + 0.5) / slatCount) * w;
        return (
          <ToonBox
            key={i}
            pos={[sx, doorCenterY, d / 2 + 0.008]}
            size={[w / slatCount * 0.52, doorH, 0.018]}
            color={tintHex(woodBody, i % 2 === 0 ? 0.06 : -0.06)}
            grad={grad3}
          />
        );
      })}
      {/* Door handles */}
      {Array.from({ length: doorCount }).map((_, idx) => {
        const dx = -w / 2 + 0.02 + doorW * (idx + 0.5);
        const hx = idx === 0 ? doorW * 0.36 : -doorW * 0.36;
        return (
          <ToonBox
            key={idx}
            pos={[dx + hx, doorCenterY - 0.05, d / 2 + 0.03]}
            size={[0.02, 0.22, 0.024]}
            color={METAL_DARK}
            grad={grad3}
          />
        );
      })}
      {/* Cute woven storage boxes perched on top */}
      <ToonBox
        pos={[-w * 0.24, h + 0.1, -0.02]}
        size={[Math.min(w * 0.34, 0.44), 0.2, d * 0.68]}
        color={LINEN_CREAM}
        grad={grad3}
        ink={inkColor}
        edges
      />
      <ToonBox
        pos={[w * 0.22, h + 0.085, 0.02]}
        size={[Math.min(w * 0.3, 0.38), 0.17, d * 0.64]}
        color={tintHex(color, -0.1)}
        grad={grad3}
        ink={inkColor}
        edges
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 4. WARDROBE-SLIDING ('shoji-screen' | 'oak-slatted' | 'mirror-panel')
// ---------------------------------------------------------------------------

function WardrobeSlidingMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, lightingMood } = ctx;
  const panelW = w * 0.49;
  const panelH = h - 0.1;

  if (variant === 'mirror-panel') {
    const mirrorColor = lightingMood === 'night' ? '#364566' : '#DCEEFB';
    return (
      <group>
        <ToonBox
          pos={[0, h / 2, -0.02]}
          size={[w, h, d - 0.04]}
          color={tintHex(color, -0.08)}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Left sliding door: solid tinted panel */}
        <ToonBox
          pos={[-w * 0.24, h / 2, d / 2 - 0.02]}
          size={[panelW, panelH, 0.025]}
          color={color}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Right sliding door: anime reflective mirror panel */}
        <group position={[w * 0.24, h / 2, d / 2 + 0.008]}>
          <ToonBox
            pos={[0, 0, 0]}
            size={[panelW, panelH, 0.025]}
            color={WOOD_OAK}
            grad={grad3}
            ink={inkColor}
            edges
          />
          <ToonBox
            pos={[0, 0, 0.015]}
            size={[panelW - 0.07, panelH - 0.08, 0.008]}
            color={mirrorColor}
            grad={grad3}
          />
          {/* Classic anime diagonal mirror sheen streaks */}
          <ToonBox
            pos={[-panelW * 0.12, panelH * 0.14, 0.022]}
            size={[0.045, panelH * 0.42, 0.004]}
            color="#FFFFFF"
            grad={grad3}
            rot={[0, 0, -0.45]}
            transparent
            opacity={lightingMood === 'night' ? 0.22 : 0.65}
            castShadow={false}
          />
          <ToonBox
            pos={[panelW * 0.08, -panelH * 0.1, 0.022]}
            size={[0.022, panelH * 0.28, 0.004]}
            color="#FFFFFF"
            grad={grad3}
            rot={[0, 0, -0.45]}
            transparent
            opacity={lightingMood === 'night' ? 0.18 : 0.55}
            castShadow={false}
          />
        </group>
      </group>
    );
  }

  if (variant === 'oak-slatted') {
    const woodTone = mixHex(WOOD_OAK, color, 0.2);
    return (
      <group>
        <ToonBox
          pos={[0, h / 2, -0.02]}
          size={[w, h, d - 0.04]}
          color={tintHex(woodTone, -0.14)}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Overlapping left & right oak sliding doors */}
        <ToonBox
          pos={[-w * 0.24, h / 2, d / 2 - 0.018]}
          size={[panelW, panelH, 0.026]}
          color={woodTone}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[w * 0.24, h / 2, d / 2 + 0.01]}
          size={[panelW, panelH, 0.026]}
          color={tintHex(woodTone, 0.08)}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Horizontal accent band across both sliding doors */}
        <ToonBox
          pos={[-w * 0.24, h * 0.52, d / 2 - 0.002]}
          size={[panelW - 0.04, 0.12, 0.01]}
          color={WOOD_WALNUT}
          grad={grad3}
        />
        <ToonBox
          pos={[w * 0.24, h * 0.52, d / 2 + 0.025]}
          size={[panelW - 0.04, 0.12, 0.01]}
          color={WOOD_WALNUT}
          grad={grad3}
        />
      </group>
    );
  }

  // Default: 'shoji-screen' (authentic Japanese shoji kumiko lattice!)
  const hinoki = WOOD_BIRCH;
  return (
    <group>
      <ToonBox
        pos={[0, h / 2, -0.02]}
        size={[w, h, d - 0.04]}
        color={mixHex(WOOD_OAK, color, 0.15)}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {[
        { x: -w * 0.24, z: d / 2 - 0.016 },
        { x: w * 0.24, z: d / 2 + 0.012 },
      ].map((door, idx) => (
        <group key={idx} position={[door.x, h / 2, door.z]}>
          {/* Washi paper screen backing */}
          <ToonBox
            pos={[0, 0, 0]}
            size={[panelW, panelH, 0.022]}
            color="#F8F3E6"
            grad={grad3}
            ink={inkColor}
            edges
          />
          {/* Perimeter wooden shoji frame */}
          <ToonBox pos={[0, panelH / 2 - 0.02, 0.014]} size={[panelW, 0.04, 0.012]} color={hinoki} grad={grad3} />
          <ToonBox pos={[0, -panelH / 2 + 0.02, 0.014]} size={[panelW, 0.04, 0.012]} color={hinoki} grad={grad3} />
          <ToonBox pos={[-panelW / 2 + 0.02, 0, 0.014]} size={[0.04, panelH, 0.012]} color={hinoki} grad={grad3} />
          <ToonBox pos={[panelW / 2 - 0.02, 0, 0.014]} size={[0.04, panelH, 0.012]} color={hinoki} grad={grad3} />
          {/* Kumiko lattice muntins (horizontal & vertical) */}
          {[-0.32, -0.1, 0.12, 0.34].map((ry, rIdx) => (
            <ToonBox
              key={rIdx}
              pos={[0, panelH * ry, 0.014]}
              size={[panelW - 0.06, 0.018, 0.01]}
              color={WOOD_OAK}
              grad={grad3}
            />
          ))}
          {[-0.18, 0.18].map((rx, cIdx) => (
            <ToonBox
              key={cIdx}
              pos={[panelW * rx, 0, 0.014]}
              size={[0.018, panelH - 0.06, 0.01]}
              color={WOOD_OAK}
              grad={grad3}
            />
          ))}
          {/* Recessed hikite finger pull */}
          <ToonBox
            pos={[idx === 0 ? -panelW * 0.36 : panelW * 0.36, -0.06, 0.016]}
            size={[0.032, 0.1, 0.01]}
            color={WOOD_WALNUT}
            grad={grad3}
          />
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// 5. BOOKSHELF ('open-ladder' | 'grid-cube' | 'arched-niche')
// ---------------------------------------------------------------------------

function BookshelfMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3 } = ctx;
  const wood = mixHex(WOOD_OAK, color, 0.25);

  if (variant === 'grid-cube') {
    const cols = w >= 0.7 ? 3 : 2;
    const rows = h >= 1.35 ? 4 : 3;
    const cellW = (w - 0.06) / cols;
    const cellH = (h - 0.06) / rows;

    return (
      <group>
        {/* Back panel */}
        <ToonBox
          pos={[0, h / 2, -d / 2 + 0.012]}
          size={[w - 0.02, h - 0.02, 0.02]}
          color={tintHex(wood, 0.16)}
          grad={grad3}
        />
        {/* Outer frame */}
        <ToonBox pos={[-w / 2 + 0.018, h / 2, 0]} size={[0.036, h, d]} color={wood} grad={grad3} ink={inkColor} edges />
        <ToonBox pos={[w / 2 - 0.018, h / 2, 0]} size={[0.036, h, d]} color={wood} grad={grad3} ink={inkColor} edges />
        <ToonBox pos={[0, h - 0.018, 0]} size={[w, 0.036, d]} color={wood} grad={grad3} ink={inkColor} edges />
        <ToonBox pos={[0, 0.018, 0]} size={[w, 0.036, d]} color={wood} grad={grad3} ink={inkColor} edges />

        {/* Inner grid dividers */}
        {Array.from({ length: cols - 1 }).map((_, c) => (
          <ToonBox
            key={c}
            pos={[-w / 2 + 0.03 + cellW * (c + 1), h / 2, 0]}
            size={[0.022, h - 0.04, d - 0.02]}
            color={wood}
            grad={grad3}
          />
        ))}
        {Array.from({ length: rows - 1 }).map((_, r) => (
          <ToonBox
            key={r}
            pos={[0, 0.03 + cellH * (r + 1), 0]}
            size={[w - 0.04, 0.022, d - 0.02]}
            color={wood}
            grad={grad3}
          />
        ))}

        {/* Alternating woven baskets & book clusters */}
        {Array.from({ length: rows }).map((_, r) =>
          Array.from({ length: cols }).map((__, c) => {
            const cx = -w / 2 + 0.03 + cellW * (c + 0.5);
            const cy = 0.03 + cellH * r;
            const isBasket = (r + c) % 3 === 0;
            if (isBasket) {
              return (
                <ToonBox
                  key={`${r}-${c}`}
                  pos={[cx, cy + cellH * 0.36, 0.01]}
                  size={[cellW * 0.78, cellH * 0.64, d * 0.78]}
                  color={r === 0 ? '#D8BE94' : tintHex(color, 0.14)}
                  grad={grad3}
                />
              );
            }
            return (
              <group key={`${r}-${c}`}>
                <ToonBox
                  pos={[cx - cellW * 0.16, cy + cellH * 0.35, 0.01]}
                  size={[cellW * 0.16, cellH * 0.62, d * 0.66]}
                  color={BOOK_COLORS[(r + c) % BOOK_COLORS.length] ?? '#C25438'}
                  grad={grad3}
                />
                <ToonBox
                  pos={[cx + cellW * 0.03, cy + cellH * 0.3, 0.01]}
                  size={[cellW * 0.14, cellH * 0.52, d * 0.62]}
                  color={BOOK_COLORS[(r + c + 2) % BOOK_COLORS.length] ?? '#4F778C'}
                  grad={grad3}
                />
                <ToonBox
                  pos={[cx + cellW * 0.2, cy + cellH * 0.32, 0.01]}
                  size={[cellW * 0.13, cellH * 0.56, d * 0.6]}
                  color={BOOK_COLORS[(r + c + 4) % BOOK_COLORS.length] ?? '#D8A24A'}
                  grad={grad3}
                  rot={[0, 0, -0.14]}
                />
              </group>
            );
          })
        )}
      </group>
    );
  }

  if (variant === 'arched-niche') {
    const archR = w / 2;
    const bodyH = Math.max(0.4, h - archR * 0.65);
    const shelves = [bodyH * 0.25, bodyH * 0.52, bodyH * 0.78, bodyH];

    return (
      <group>
        {/* Main curved-top bookcase body */}
        <ToonBox
          pos={[0, bodyH / 2, -d * 0.15]}
          size={[w, bodyH, d * 0.7]}
          color={color}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Rounded arch crown */}
        <mesh
          position={[0, bodyH, -d * 0.15]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[1, 1, 0.65]}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[archR, archR, d * 0.7, 18, 1, false, 0, Math.PI]} />
          <meshToonMaterial color={color} gradientMap={grad3} />
        </mesh>
        {/* Warm recessed arched interior */}
        <ToonBox
          pos={[0, bodyH / 2, d * 0.22]}
          size={[w - 0.08, bodyH - 0.08, 0.02]}
          color={tintHex(color, 0.28)}
          grad={grad3}
        />
        {/* Protruding shelves & cozy books/trinkets */}
        {shelves.map((sy, idx) => (
          <group key={idx}>
            <ToonBox
              pos={[0, sy, 0.04]}
              size={[w - 0.06, 0.028, d * 0.85]}
              color={WOOD_BIRCH}
              grad={grad3}
              ink={inkColor}
              edges
            />
            {idx < 3 && (
              <>
                <ToonBox
                  pos={[-w * 0.22, sy + 0.1, 0.05]}
                  size={[0.05, 0.18, d * 0.55]}
                  color={BOOK_COLORS[idx % BOOK_COLORS.length] ?? '#C25438'}
                  grad={grad3}
                />
                <ToonBox
                  pos={[-w * 0.14, sy + 0.085, 0.05]}
                  size={[0.045, 0.15, d * 0.52]}
                  color={BOOK_COLORS[(idx + 2) % BOOK_COLORS.length] ?? '#5E8565'}
                  grad={grad3}
                />
                <mesh position={[w * 0.2, sy + 0.07, 0.06]} castShadow>
                  <sphereGeometry args={[0.055, 10, 10]} />
                  <meshToonMaterial color="#D98B62" gradientMap={grad3} />
                </mesh>
              </>
            )}
          </group>
        ))}
      </group>
    );
  }

  // Default: 'open-ladder'
  const tiers = [h * 0.14, h * 0.38, h * 0.62, h * 0.86];
  return (
    <group>
      {/* Left & right open ladder uprights */}
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <ToonBox
            pos={[sx * (w / 2 - 0.025), h / 2, -d / 2 + 0.03]}
            size={[0.038, h, 0.04]}
            color={wood}
            grad={grad3}
            ink={inkColor}
            edges
          />
          <ToonBox
            pos={[sx * (w / 2 - 0.025), h / 2, d / 2 - 0.03]}
            size={[0.038, h, 0.04]}
            color={wood}
            grad={grad3}
            ink={inkColor}
            edges
          />
        </group>
      ))}
      {/* Open shelves with colorful tilted & stacked anime books + small plant */}
      {tiers.map((ty, idx) => (
        <group key={idx}>
          <ToonBox
            pos={[0, ty, 0]}
            size={[w - 0.04, 0.03, d - 0.02]}
            color={tintHex(wood, 0.08)}
            grad={grad3}
            ink={inkColor}
            edges
          />
          {/* Colorful upright + leaning books */}
          <ToonBox
            pos={[-w * 0.28, ty + 0.11, 0]}
            size={[0.048, 0.19, d * 0.68]}
            color={BOOK_COLORS[(idx * 2) % BOOK_COLORS.length] ?? '#C25438'}
            grad={grad3}
          />
          <ToonBox
            pos={[-w * 0.21, ty + 0.095, 0]}
            size={[0.042, 0.16, d * 0.65]}
            color={BOOK_COLORS[(idx * 2 + 1) % BOOK_COLORS.length] ?? '#4F778C'}
            grad={grad3}
          />
          <ToonBox
            pos={[-w * 0.13, ty + 0.1, 0]}
            size={[0.04, 0.17, d * 0.64]}
            color={BOOK_COLORS[(idx * 2 + 3) % BOOK_COLORS.length] ?? '#D8A24A'}
            grad={grad3}
            rot={[0, 0, -0.18]}
          />
          {/* Right side: stacked books or small potted decor */}
          {idx === 2 ? (
            <group position={[w * 0.22, ty + 0.015, 0.01]}>
              <mesh position={[0, 0.045, 0]} castShadow>
                <cylinderGeometry args={[0.052, 0.038, 0.09, 10]} />
                <meshToonMaterial color="#C9734B" gradientMap={grad3} />
              </mesh>
              <mesh position={[0, 0.115, 0]} castShadow>
                <dodecahedronGeometry args={[0.06, 0]} />
                <meshToonMaterial color={LEAF_MID} gradientMap={grad3} />
              </mesh>
            </group>
          ) : (
            <ToonBox
              pos={[w * 0.2, ty + 0.045, 0]}
              size={[w * 0.28, 0.06, d * 0.62]}
              color={BOOK_COLORS[(idx + 4) % BOOK_COLORS.length] ?? '#E8DAC2'}
              grad={grad3}
            />
          )}
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// 6. SHOE-CABINET ('slatted-bench' | 'pastel-panel')
// ---------------------------------------------------------------------------

function ShoeCabinetMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;

  if (variant === 'pastel-panel') {
    const legH = 0.14;
    const bodyH = Math.max(0.32, h - legH);
    const topY = legH + bodyH;
    return (
      <group>
        {(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ] as const
        ).map(([sx, sz], i) => (
          <mesh
            key={i}
            position={[sx * (w / 2 - 0.06), legH / 2, sz * (d / 2 - 0.05)]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.02, 0.014, legH, 8]} />
            <meshToonMaterial color={WOOD_OAK} gradientMap={grad3} />
          </mesh>
        ))}
        <ToonBox
          pos={[0, legH + bodyH / 2, 0]}
          size={[w, bodyH, d]}
          color={color}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Warm wood console top */}
        <ToonBox
          pos={[0, topY + 0.015, 0]}
          size={[w + 0.02, 0.03, d + 0.02]}
          color={WOOD_OAK}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Twin framed doors */}
        {[-1, 1].map((sx) => (
          <group key={sx} position={[sx * (w * 0.24), legH + bodyH / 2, d / 2 + 0.01]}>
            <ToonBox
              pos={[0, 0, 0]}
              size={[w * 0.45, bodyH - 0.08, 0.016]}
              color={tintHex(color, 0.14)}
              grad={grad3}
            />
            <ToonBox
              pos={[0, bodyH * 0.26, 0.018]}
              size={[0.09, 0.016, 0.014]}
              color={METAL_BRASS}
              grad={grad3}
            />
          </group>
        ))}
        {/* Entryway ceramic key dish */}
        <mesh position={[w * 0.26, topY + 0.042, 0]} castShadow>
          <cylinderGeometry args={[0.075, 0.055, 0.024, 14]} />
          <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
        </mesh>
      </group>
    );
  }

  // Default: 'slatted-bench'
  const benchH = Math.min(h, 0.56);
  const cushionH = 0.075;
  const bodyH = benchH - cushionH - 0.06;

  return (
    <group>
      {/* Plinth legs */}
      {[-1, 1].map((sx) => (
        <ToonBox
          key={sx}
          pos={[sx * (w / 2 - 0.06), 0.03, 0]}
          size={[0.05, 0.06, d - 0.04]}
          color={WOOD_WALNUT}
          grad={grad3}
        />
      ))}
      <ToonBox
        pos={[0, 0.06 + bodyH / 2, 0]}
        size={[w, bodyH, d]}
        color={WOOD_HONEY}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Horizontal shoe louver slats on +Z */}
      {[0.25, 0.5, 0.75].map((t, i) => (
        <ToonBox
          key={i}
          pos={[0, 0.06 + bodyH * t, d / 2 + 0.008]}
          size={[w - 0.08, 0.025, 0.016]}
          color={WOOD_WALNUT}
          grad={grad3}
        />
      ))}
      {/* Cushioned entryway seat pad */}
      <ToonBox
        pos={[-w * 0.1, 0.06 + bodyH + cushionH / 2, 0]}
        size={[w * 0.74, cushionH, d - 0.02]}
        color={color}
        grad={grad4}
        ink={inkColor}
        edges
      />
      {/* Wooden side catch-all tray */}
      <ToonBox
        pos={[w * 0.36, 0.06 + bodyH + 0.02, 0]}
        size={[w * 0.2, 0.03, d * 0.76]}
        color={WOOD_BIRCH}
        grad={grad3}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 7. DESK ('wood-study' | 'lofi-gaming' | 'floating-shelf' | 'standing-desk')
// ---------------------------------------------------------------------------

function DeskMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, lampGlow } = ctx;
  const deskTopY = Math.min(Math.max(h, 0.65), 0.82);
  const topT = 0.042;
  const legH = deskTopY - topT;
  const isWide = w >= 1.6;

  if (variant === 'standing-desk') {
    const topColor = mixHex(WOOD_OAK, color, 0.36);
    const frameMetal = '#323544';
    const footMetal = '#262835';
    const colX = Math.max(0.28, w / 2 - (isWide ? 0.18 : 0.13));
    const keypadGlow = Math.max(0.35, lampGlow * 1.15);

    return (
      <group>
        {/* Twin motorized dual-stage T-columns + flat steel sled feet */}
        {[-1, 1].map((sx) => (
          <group key={sx} position={[sx * colX, 0, 0]}>
            {/* Low wide steel foot */}
            <ToonBox
              pos={[0, 0.015, 0]}
              size={[0.072, 0.024, d * 0.78]}
              color={footMetal}
              grad={grad3}
              ink={inkColor}
              edges
            />
            {/* Front & rear rubber leveling glides */}
            {[-1, 1].map((sz) => (
              <mesh key={sz} position={[0, 0.004, sz * (d * 0.34)]}>
                <cylinderGeometry args={[0.022, 0.024, 0.008, 10]} />
                <meshToonMaterial color="#1C1D26" gradientMap={grad3} />
              </mesh>
            ))}
            {/* Outer lower telescopic column */}
            <ToonBox
              pos={[0, 0.024 + legH * 0.28, -0.02]}
              size={[0.068, legH * 0.56, 0.068]}
              color={frameMetal}
              grad={grad3}
              ink={inkColor}
              edges
            />
            {/* Inner upper lift stage */}
            <ToonBox
              pos={[0, legH * 0.74, -0.02]}
              size={[0.052, legH * 0.48, 0.052]}
              color={tintHex(frameMetal, 0.14)}
              grad={grad3}
            />
            {/* Under-top steel wing bracket */}
            <ToonBox
              pos={[0, legH - 0.016, 0]}
              size={[0.062, 0.028, d * 0.72]}
              color={frameMetal}
              grad={grad3}
            />
          </group>
        ))}

        {/* Under-top structural crossbar & rear cable trough */}
        <ToonBox
          pos={[0, legH - 0.022, -0.02]}
          size={[colX * 2 - 0.06, 0.036, 0.095]}
          color={frameMetal}
          grad={grad3}
        />
        <ToonBox
          pos={[0, legH - 0.048, -d / 2 + 0.1]}
          size={[Math.min(w - 0.22, 1.25), 0.055, 0.09]}
          color={footMetal}
          grad={grad3}
        />

        {/* Thick solid ergonomic desktop */}
        <ToonBox
          pos={[0, deskTopY - topT / 2, 0]}
          size={[w, topT, d]}
          color={topColor}
          grad={grad3}
          ink={inkColor}
          edges
        />

        {/* Dual rear cable grommets */}
        {[-1, 1].map((sx) => (
          <mesh
            key={sx}
            position={[sx * (w * 0.34), deskTopY + 0.001, -d / 2 + 0.085]}
          >
            <cylinderGeometry args={[0.028, 0.028, 0.004, 14]} />
            <meshToonMaterial color={frameMetal} gradientMap={grad3} />
          </mesh>
        ))}

        {/* Front-right digital height memory controller keypad */}
        <ToonBox
          pos={[w * 0.36, deskTopY - topT - 0.012, d / 2 - 0.028]}
          size={[0.11, 0.022, 0.05]}
          color={footMetal}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[w * 0.36, deskTopY - topT - 0.012, d / 2 - 0.001]}
          size={[0.046, 0.01, 0.004]}
          color="#FFD89B"
          grad={grad3}
          emissive="#FFA64D"
          emissiveIntensity={keypadGlow}
          castShadow={false}
        />
      </group>
    );
  }

  if (variant === 'lofi-gaming') {
    const deskColor = mixHex(WOOD_WALNUT, color, 0.3);
    const ledGlow = Math.max(0.28, lampGlow * 1.15);

    return (
      <group>
        {/* Sleek metal trestle legs */}
        {[-1, 1].map((sx) => (
          <group key={sx} position={[sx * (w / 2 - 0.06), 0, 0]}>
            <ToonBox pos={[0, legH / 2, -d / 2 + 0.06]} size={[0.04, legH, 0.04]} color={METAL_DARK} grad={grad3} />
            <ToonBox pos={[0, legH / 2, d / 2 - 0.06]} size={[0.04, legH, 0.04]} color={METAL_DARK} grad={grad3} />
            <ToonBox pos={[0, 0.03, 0]} size={[0.045, 0.04, d - 0.08]} color={METAL_DARK} grad={grad3} />
            <ToonBox pos={[0, legH - 0.03, 0]} size={[0.036, 0.035, d - 0.1]} color={METAL_DARK} grad={grad3} />
          </group>
        ))}

        {/* Under-top center reinforcement rail for wide 1.75m spans */}
        {isWide && (
          <ToonBox
            pos={[0, deskTopY - topT - 0.022, 0]}
            size={[w - 0.16, 0.032, 0.048]}
            color={METAL_DARK}
            grad={grad3}
          />
        )}

        {/* Under-rear cable management tray & cross brace */}
        <ToonBox
          pos={[0, deskTopY - topT - 0.055, -d / 2 + 0.09]}
          size={[w - 0.16, 0.07, 0.1]}
          color="#2E2F3D"
          grad={grad3}
        />

        {/* Clean flat tabletop */}
        <ToonBox
          pos={[0, deskTopY - topT / 2, 0]}
          size={[w, topT, d]}
          color={deskColor}
          grad={grad3}
          ink={inkColor}
          edges
        />

        {/* Subtle warm ambient LED strip along rear edge */}
        <ToonBox
          pos={[0, deskTopY - topT * 0.5, -d / 2 - 0.005]}
          size={[w - 0.06, 0.012, 0.008]}
          color="#FFD69A"
          grad={grad3}
          emissive="#FF9E54"
          emissiveIntensity={ledGlow}
          castShadow={false}
        />
      </group>
    );
  }

  if (variant === 'floating-shelf') {
    const wood = mixHex(WOOD_OAK, color, 0.22);
    const hutchH = 0.62;
    const hutchD = Math.min(d * 0.34, 0.22);

    return (
      <group>
        {/* Desk legs */}
        {(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ] as const
        ).map(([sx, sz], i) => (
          <ToonBox
            key={i}
            pos={[sx * (w / 2 - 0.05), legH / 2, sz * (d / 2 - 0.05)]}
            size={[0.042, legH, 0.042]}
            color={wood}
            grad={grad3}
          />
        ))}
        {/* Clean flat tabletop */}
        <ToonBox
          pos={[0, deskTopY - topT / 2, 0]}
          size={[w, topT, d]}
          color={wood}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* High upper hutch bookshelf tucked at rear edge (-Z) */}
        <ToonBox
          pos={[-w / 2 + 0.025, deskTopY + hutchH / 2, -d / 2 + hutchD / 2]}
          size={[0.036, hutchH, hutchD]}
          color={wood}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[w / 2 - 0.025, deskTopY + hutchH / 2, -d / 2 + hutchD / 2]}
          size={[0.036, hutchH, hutchD]}
          color={wood}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {isWide && (
          <ToonBox
            pos={[0, deskTopY + hutchH * 0.79, -d / 2 + hutchD / 2]}
            size={[0.03, hutchH * 0.42, hutchD - 0.01]}
            color={wood}
            grad={grad3}
            ink={inkColor}
            edges
          />
        )}
        <ToonBox
          pos={[0, deskTopY + hutchH * 0.58, -d / 2 + hutchD / 2]}
          size={[w - 0.04, 0.03, hutchD]}
          color={tintHex(wood, 0.1)}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[0, deskTopY + hutchH, -d / 2 + hutchD / 2]}
          size={[w, 0.032, hutchD]}
          color={tintHex(wood, 0.1)}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Books & tiny succulent on high hutch shelf */}
        {[0, 1, 2].map((b) => (
          <ToonBox
            key={b}
            pos={[-w * 0.34 + b * 0.055, deskTopY + hutchH * 0.58 + 0.1, -d / 2 + hutchD / 2]}
            size={[0.044, 0.17 - b * 0.015, hutchD * 0.72]}
            color={BOOK_COLORS[b % BOOK_COLORS.length] ?? '#C25438'}
            grad={grad3}
          />
        ))}
        <group position={[w * 0.28, deskTopY + hutchH * 0.58 + 0.015, -d / 2 + hutchD / 2]}>
          <mesh position={[0, 0.035, 0]} castShadow>
            <cylinderGeometry args={[0.04, 0.03, 0.07, 10]} />
            <meshToonMaterial color="#D5865E" gradientMap={grad3} />
          </mesh>
          <mesh position={[0, 0.09, 0]} castShadow>
            <dodecahedronGeometry args={[0.048, 0]} />
            <meshToonMaterial color={LEAF_LIGHT} gradientMap={grad3} />
          </mesh>
        </group>
      </group>
    );
  }

  // Default: 'wood-study'
  const timber = mixHex(WOOD_HONEY, color, 0.22);
  const drawerOffsets = isWide ? [-w * 0.24, w * 0.24] : [0];
  const drawerW = isWide ? Math.min(w * 0.34, 0.52) : Math.min(w * 0.44, 0.48);

  return (
    <group>
      {/* Tapered timber legs */}
      {(
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const
      ).map(([sx, sz], i) => (
        <mesh
          key={i}
          position={[sx * (w / 2 - 0.06), legH / 2, sz * (d / 2 - 0.06)]}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[0.024, 0.017, legH, 10]} />
          <meshToonMaterial color={timber} gradientMap={grad3} />
        </mesh>
      ))}
      {/* Rear stretcher bar for wide 1.75m spans */}
      {isWide && (
        <ToonBox
          pos={[0, 0.22, -d / 2 + 0.06]}
          size={[w - 0.14, 0.028, 0.028]}
          color={tintHex(timber, -0.08)}
          grad={grad3}
        />
      )}
      {/* Apron & slim front pencil drawer(s) */}
      <ToonBox
        pos={[0, deskTopY - topT - 0.04, 0]}
        size={[w - 0.12, 0.075, d - 0.12]}
        color={tintHex(timber, -0.1)}
        grad={grad3}
      />
      {drawerOffsets.map((dx, idx) => (
        <group key={idx} position={[dx, deskTopY - topT - 0.04, (d - 0.12) / 2]}>
          <ToonBox
            pos={[0, 0, 0.008]}
            size={[drawerW, 0.052, 0.012]}
            color={tintHex(timber, 0.06)}
            grad={grad3}
          />
          <ToonBox
            pos={[0, 0, 0.02]}
            size={[0.1, 0.012, 0.012]}
            color={WOOD_WALNUT}
            grad={grad3}
          />
        </group>
      ))}
      {/* Clean warm solid timber tabletop */}
      <ToonBox
        pos={[0, deskTopY - topT / 2, 0]}
        size={[w, topT, d]}
        color={timber}
        grad={grad3}
        ink={inkColor}
        edges
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 7B. DESK-SIDE-DRAWER ('alex-minimal' | 'warm-oak-brass' | 'filing-combo')
// Flush desk-height side drawer cabinet supporting PC towers and tabletop props at y = h.
// ---------------------------------------------------------------------------

function DeskSideDrawerMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3 } = ctx;

  if (variant === 'warm-oak-brass') {
    const wood = mixHex(WOOD_OAK, color, 0.25);
    const faceWood = tintHex(wood, 0.09);
    const legH = 0.08;
    const topT = 0.026;
    const bodyH = Math.max(0.36, h - legH - topT);
    const bodyBot = legH;
    const cubbyH = bodyH * 0.25;
    const shelfT = 0.02;
    const drawersZoneH = bodyH - cubbyH - shelfT;
    const drawerGap = 0.008;
    const singleDrawerH = (drawersZoneH - drawerGap * 4) / 3;
    const sideT = 0.024;
    const bodyD = d - 0.016;
    const cubbyBaseY = bodyBot + drawersZoneH + shelfT;

    return (
      <group>
        {/* 4 short tapered oak legs */}
        {(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ] as const
        ).map(([sx, sz], i) => (
          <mesh
            key={i}
            position={[sx * (w / 2 - 0.045), legH / 2, sz * (d / 2 - 0.05)]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.02, 0.014, legH, 10]} />
            <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
          </mesh>
        ))}

        {/* Lower drawer carcass */}
        <ToonBox
          pos={[0, bodyBot + drawersZoneH / 2, -0.008]}
          size={[w, drawersZoneH, bodyD]}
          color={wood}
          grad={grad3}
          ink={inkColor}
          edges
        />

        {/* Open cubby framing walls (left, right, back, divider shelf) */}
        <ToonBox
          pos={[0, bodyBot + drawersZoneH + shelfT / 2, -0.004]}
          size={[w, shelfT, d - 0.008]}
          color={tintHex(wood, -0.04)}
          grad={grad3}
        />
        {[-1, 1].map((sx) => (
          <ToonBox
            key={sx}
            pos={[sx * (w / 2 - sideT / 2), cubbyBaseY + cubbyH / 2, -0.004]}
            size={[sideT, cubbyH, d - 0.008]}
            color={wood}
            grad={grad3}
            ink={inkColor}
            edges
          />
        ))}
        <ToonBox
          pos={[0, cubbyBaseY + cubbyH / 2, -d / 2 + 0.014]}
          size={[w - sideT * 2, cubbyH, 0.02]}
          color={tintHex(wood, -0.14)}
          grad={grad3}
        />

        {/* Cozy notebooks & ceramic pen cup tucked inside the open cubby */}
        <ToonBox
          pos={[-w * 0.14, cubbyBaseY + 0.016, 0.02]}
          size={[w * 0.44, 0.028, d * 0.56]}
          color={BOOK_COLORS[1]}
          grad={grad3}
        />
        <ToonBox
          pos={[-w * 0.16, cubbyBaseY + 0.042, 0.03]}
          size={[w * 0.38, 0.024, d * 0.5]}
          color={LINEN_CREAM}
          grad={grad3}
          rot={[0, 0.08, 0]}
        />
        <mesh position={[w * 0.25, cubbyBaseY + 0.044, 0.04]} castShadow>
          <cylinderGeometry args={[0.032, 0.028, 0.084, 12]} />
          <meshToonMaterial color={BOOK_COLORS[0]} gradientMap={grad3} />
        </mesh>

        {/* Flush solid oak top slab ending strictly at y = h */}
        <ToonBox
          pos={[0, h - topT / 2, 0]}
          size={[w, topT, d]}
          color={tintHex(wood, 0.08)}
          grad={grad3}
          ink={inkColor}
          edges
        />

        {/* 3 framed drawers with brushed brass bar pulls */}
        {[0, 1, 2].map((idx) => {
          const cy = bodyBot + drawerGap + singleDrawerH / 2 + idx * (singleDrawerH + drawerGap);
          const pullW = Math.min(w * 0.34, 0.16);
          return (
            <group key={idx} position={[0, cy, d / 2 - 0.008]}>
              <ToonBox
                pos={[0, 0, 0]}
                size={[w - 0.032, singleDrawerH, 0.016]}
                color={faceWood}
                grad={grad3}
                ink={inkColor}
                edges
              />
              <ToonBox
                pos={[0, 0, 0.018]}
                size={[pullW, 0.012, 0.01]}
                color={METAL_BRASS}
                grad={grad3}
              />
              {[-1, 1].map((sx) => (
                <ToonBox
                  key={sx}
                  pos={[sx * (pullW * 0.38), 0, 0.011]}
                  size={[0.01, 0.01, 0.012]}
                  color={METAL_BRASS}
                  grad={grad3}
                />
              ))}
            </group>
          );
        })}
      </group>
    );
  }

  if (variant === 'filing-combo') {
    const steelFrame = '#2E3140';
    const topWood = mixHex(WOOD_WALNUT, color, 0.32);
    const faceColor = color;
    const footH = 0.03;
    const topT = 0.026;
    const bodyH = Math.max(0.36, h - footH - topT);
    const gap = 0.008;
    const usableH = bodyH - gap * 4;
    // Bottom tall A4 file drawer + 2 upper utility drawers
    const drawerHeights = [usableH * 0.44, usableH * 0.28, usableH * 0.28];
    let cursorY = footH + gap;

    return (
      <group>
        {/* 4 compact steel leveling glides */}
        {(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ] as const
        ).map(([sx, sz], i) => (
          <mesh
            key={i}
            position={[sx * (w / 2 - 0.045), footH / 2, sz * (d / 2 - 0.05)]}
            castShadow
          >
            <cylinderGeometry args={[0.018, 0.022, footH, 10]} />
            <meshToonMaterial color={METAL_DARK} gradientMap={grad3} />
          </mesh>
        ))}

        {/* Matte steel outer carcass */}
        <ToonBox
          pos={[0, footH + bodyH / 2, -0.009]}
          size={[w, bodyH, d - 0.018]}
          color={steelFrame}
          grad={grad3}
          ink={inkColor}
          edges
        />

        {/* Warm wood top slab flush at y = h */}
        <ToonBox
          pos={[0, h - topT / 2, 0]}
          size={[w, topT, d]}
          color={topWood}
          grad={grad3}
          ink={inkColor}
          edges
        />

        {/* 3 studio drawers (bottom A4 file drawer with brass label holder + 2 upper drawers) */}
        {drawerHeights.map((dh, idx) => {
          const cy = cursorY + dh / 2;
          cursorY += dh + gap;
          return (
            <group key={idx} position={[0, cy, d / 2 - 0.009]}>
              <ToonBox
                pos={[0, 0, 0]}
                size={[w - 0.036, dh, 0.018]}
                color={idx === 0 ? tintHex(faceColor, -0.04) : faceColor}
                grad={grad3}
                ink={inkColor}
                edges
              />
              {/* Sleek brushed aluminum top-edge finger pull bar */}
              <ToonBox
                pos={[0, dh / 2 - 0.018, 0.014]}
                size={[w * 0.56, 0.014, 0.012]}
                color="#CFD6E2"
                grad={grad3}
              />
              {/* Brass index card label frame on bottom file drawer */}
              {idx === 0 && (
                <group position={[0, 0.01, 0.012]}>
                  <ToonBox
                    pos={[0, 0, 0]}
                    size={[Math.min(w * 0.3, 0.11), 0.048, 0.006]}
                    color={METAL_BRASS}
                    grad={grad3}
                  />
                  <ToonBox
                    pos={[0, 0, 0.003]}
                    size={[Math.min(w * 0.24, 0.086), 0.03, 0.003]}
                    color={LINEN_CREAM}
                    grad={grad3}
                    castShadow={false}
                  />
                </group>
              )}
            </group>
          );
        })}
      </group>
    );
  }

  // Default: 'alex-minimal' (Iconic 5-drawer flush desk-height side cabinet with recessed scoop finger pulls)
  const plinthH = 0.028;
  const topT = 0.024;
  const bodyH = Math.max(0.38, h - plinthH - topT);
  const gap = 0.007;
  const usableH = bodyH - gap * 6;
  // 3 deeper lower drawers + 2 slimmer top stationery drawers (bottom-to-top)
  const drawerRatios = [0.23, 0.23, 0.22, 0.16, 0.16];
  const bodyColor = tintHex(color, -0.05);
  const faceColor = tintHex(color, 0.04);
  const scoopColor = tintHex(color, -0.44);
  let cursorY = plinthH + gap;

  return (
    <group>
      {/* Recessed shadow toe-kick plinth */}
      <ToonBox
        pos={[0, plinthH / 2, -0.008]}
        size={[w - 0.04, plinthH, d - 0.04]}
        color={tintHex(color, -0.28)}
        grad={grad3}
      />

      {/* Main crisp cabinet carcass */}
      <ToonBox
        pos={[0, plinthH + bodyH / 2, -0.009]}
        size={[w, bodyH, d - 0.018]}
        color={bodyColor}
        grad={grad3}
        ink={inkColor}
        edges
      />

      {/* Flush top work surface ending strictly at y = h */}
      <ToonBox
        pos={[0, h - topT / 2, 0]}
        size={[w, topT, d]}
        color={tintHex(color, 0.08)}
        grad={grad3}
        ink={inkColor}
        edges
      />

      {/* 5 graduated drawers with iconic curved scoop finger cutouts */}
      {drawerRatios.map((ratio, idx) => {
        const dh = usableH * ratio;
        const cy = cursorY + dh / 2;
        cursorY += dh + gap;
        const scoopW = Math.min(w * 0.34, 0.14);
        const scoopY = dh / 2 - 0.017;

        return (
          <group key={idx} position={[0, cy, d / 2 - 0.009]}>
            <ToonBox
              pos={[0, 0, 0]}
              size={[w - 0.024, dh, 0.018]}
              color={faceColor}
              grad={grad3}
              ink={inkColor}
              edges
            />
            {/* Recessed finger-pull scoop slot near upper center edge */}
            <ToonBox
              pos={[0, scoopY, 0.009]}
              size={[scoopW, 0.015, 0.005]}
              color={scoopColor}
              grad={grad3}
              castShadow={false}
            />
            {[-1, 1].map((sx) => (
              <mesh
                key={sx}
                position={[sx * (scoopW / 2), scoopY, 0.0095]}
                rotation={[Math.PI / 2, 0, 0]}
              >
                <cylinderGeometry args={[0.0075, 0.0075, 0.005, 8]} />
                <meshToonMaterial color={scoopColor} gradientMap={grad3} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

// ---------------------------------------------------------------------------
// 8. CHAIR ('ergo-mesh' | 'ergo-white' | 'cozy-cushion' | 'wood-cafe')
// ---------------------------------------------------------------------------

/** Curved horizontal ergonomic frame rail matching a concave cylinder of radius `curveR`. */
function ErgoCurvedRail({
  y,
  curveR,
  halfArc,
  tubeR,
  zOffset = 0,
  color,
  grad,
}: {
  y: number;
  curveR: number;
  halfArc: number;
  tubeR: number;
  zOffset?: number;
  color: string;
  grad: THREE.DataTexture;
}) {
  return (
    <group position={[0, y, curveR + zOffset]} rotation={[Math.PI / 2, 0, 0]}>
      <mesh rotation={[0, 0, Math.PI * 1.5 - halfArc]} castShadow receiveShadow>
        <torusGeometry args={[curveR, tubeR, 8, 18, halfArc * 2]} />
        <meshToonMaterial color={color} gradientMap={grad} />
      </mesh>
    </group>
  );
}

/** Exact 3D cylindrical/capsule structural strut connecting two local 3D points cleanly. */
function ErgoStrut({
  start,
  end,
  radiusTop,
  radiusBottom = radiusTop,
  color,
  grad,
}: {
  start: [number, number, number];
  end: [number, number, number];
  radiusTop: number;
  radiusBottom?: number;
  color: string;
  grad: THREE.DataTexture;
}) {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const dz = end[2] - start[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return null;

  const mid: [number, number, number] = [
    (start[0] + end[0]) / 2,
    (start[1] + end[1]) / 2,
    (start[2] + end[2]) / 2,
  ];
  const dir = new THREE.Vector3(dx, dy, dz).normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const euler = new THREE.Euler().setFromQuaternion(quat);

  return (
    <mesh position={mid} rotation={[euler.x, euler.y, euler.z]} castShadow receiveShadow>
      <cylinderGeometry args={[radiusTop, radiusBottom, len, 10]} />
      <meshToonMaterial color={color} gradientMap={grad} />
    </mesh>
  );
}

/** Shared sculpted 5-star alloy caster wheelbase, telescoping gas lift, tilt box, and waterfall seat. */
function ErgoBaseAndSeat({
  seatW,
  seatD,
  seatY,
  seatZ,
  baseR,
  baseColor,
  pistonColor,
  frameColor,
  seatColor,
  seatMeshTex,
  inkColor,
  grad3,
  grad4,
}: {
  seatW: number;
  seatD: number;
  seatY: number;
  seatZ: number;
  baseR: number;
  baseColor: string;
  pistonColor: string;
  frameColor: string;
  seatColor: string;
  seatMeshTex: THREE.CanvasTexture | null;
  inkColor: string;
  grad3: THREE.DataTexture;
  grad4: THREE.DataTexture;
}) {
  const casterR = baseR * 0.92;
  const wheelR = 0.024;
  const hubY = 0.114;
  const tipY = 0.068;
  const run = Math.max(0.14, casterR - 0.025);
  const drop = hubY - tipY;
  const armLen = Math.hypot(run, drop);
  const armPitch = Math.atan2(drop, run);
  const pistonBot = 0.24;
  const pistonTop = Math.max(pistonBot + 0.06, seatY - 0.045);

  return (
    <group>
      {/* Sculpted 5-star sloped wheelbase with twin-wheel swivel casters touching y = 0 */}
      {[0, 1, 2, 3, 4].map((idx) => {
        const angle = (idx / 5) * Math.PI * 2 + Math.PI / 5;
        return (
          <group key={idx} rotation={[0, angle, 0]}>
            {/* Sloped contoured star arm */}
            <ToonBox
              pos={[0, (hubY + tipY) / 2, 0.025 + run / 2]}
              size={[0.032, 0.024, armLen]}
              rot={[armPitch, 0, 0]}
              color={baseColor}
              grad={grad3}
              ink={inkColor}
              edges
            />
            {/* Caster socket cap */}
            <mesh position={[0, tipY, casterR]} castShadow>
              <cylinderGeometry args={[0.021, 0.019, 0.024, 10]} />
              <meshToonMaterial color={baseColor} gradientMap={grad3} />
            </mesh>
            {/* Swivel pin & caster hood */}
            <mesh position={[0, 0.052, casterR]} castShadow>
              <cylinderGeometry args={[0.009, 0.009, 0.022, 8]} />
              <meshToonMaterial color={pistonColor} gradientMap={grad3} />
            </mesh>
            <mesh position={[0, 0.038, casterR]} castShadow>
              <cylinderGeometry args={[0.016, 0.02, 0.016, 10]} />
              <meshToonMaterial color={frameColor} gradientMap={grad3} />
            </mesh>
            {/* Dual caster wheels resting flush on floor (y = 0) */}
            {[-0.013, 0.013].map((wx, wi) => (
              <mesh
                key={wi}
                position={[wx, wheelR, casterR]}
                rotation={[0, 0, Math.PI / 2]}
                castShadow
              >
                <cylinderGeometry args={[wheelR, wheelR, 0.011, 12]} />
                <meshToonMaterial color="#232430" gradientMap={grad3} />
              </mesh>
            ))}
          </group>
        );
      })}

      {/* Center hub collar */}
      <mesh position={[0, 0.112, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.044, 0.055, 0.062, 16]} />
        <meshToonMaterial color={baseColor} gradientMap={grad3} />
        <Edges threshold={28} color={inkColor} scale={1.003} />
      </mesh>

      {/* Telescoping pneumatic cylinder (outer sleeve + polished hydraulic piston) */}
      <mesh position={[0, 0.185, 0]} castShadow>
        <cylinderGeometry args={[0.026, 0.03, 0.13, 12]} />
        <meshToonMaterial color={METAL_DARK} gradientMap={grad3} />
      </mesh>
      <mesh position={[0, (pistonBot + pistonTop) / 2, 0]} castShadow>
        <cylinderGeometry args={[0.017, 0.018, pistonTop - pistonBot, 12]} />
        <meshToonMaterial color={pistonColor} gradientMap={grad3} />
      </mesh>

      {/* Under-seat synchronous tilt-control chassis + tension knob + height paddle */}
      <ToonBox
        pos={[0, seatY - 0.042, -0.01]}
        size={[0.16, 0.052, 0.21]}
        color={frameColor}
        grad={grad3}
        ink={inkColor}
        edges
      />
      <mesh position={[0, seatY - 0.078, 0.052]} rotation={[0.24, 0, 0]} castShadow>
        <cylinderGeometry args={[0.022, 0.026, 0.048, 12]} />
        <meshToonMaterial color={METAL_DARK} gradientMap={grad3} />
      </mesh>
      {/* Right-side pneumatic height lever */}
      <mesh
        position={[seatW * 0.28, seatY - 0.048, 0.018]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
      >
        <cylinderGeometry args={[0.0055, 0.0055, seatW * 0.34, 8]} />
        <meshToonMaterial color={pistonColor} gradientMap={grad3} />
      </mesh>
      <ToonBox
        pos={[seatW * 0.44, seatY - 0.048, 0.018]}
        size={[0.055, 0.012, 0.028]}
        color={METAL_DARK}
        grad={grad3}
      />

      {/* Molded seat pan outer shell */}
      <ToonBox
        pos={[0, seatY - 0.01, seatZ - 0.01]}
        size={[seatW * 0.96, 0.024, seatD * 0.88]}
        color={frameColor}
        grad={grad3}
        ink={inkColor}
        edges
      />

      {/* Contoured ergonomic seat cushion with curved waterfall front edge & side bolsters */}
      <mesh position={[0, seatY + 0.022, seatZ - 0.01]} castShadow receiveShadow>
        <boxGeometry args={[seatW * 0.92, 0.048, seatD * 0.8]} />
        <meshToonMaterial
          color={seatMeshTex ? '#FFFFFF' : seatColor}
          map={seatMeshTex ?? undefined}
          gradientMap={grad4}
        />
        <Edges threshold={26} color={inkColor} scale={1.003} />
      </mesh>
      {/* Waterfall knee-relief front lip */}
      <mesh
        position={[0, seatY + 0.02, seatZ - 0.01 + seatD * 0.4]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[0.025, 0.025, seatW * 0.92, 14]} />
        <meshToonMaterial color={seatColor} gradientMap={grad4} />
      </mesh>
      {/* Rear rounded seat tail */}
      <mesh
        position={[0, seatY + 0.02, seatZ - 0.01 - seatD * 0.4]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[0.023, 0.023, seatW * 0.88, 12]} />
        <meshToonMaterial color={tintHex(seatColor, -0.05)} gradientMap={grad4} />
      </mesh>
      {/* Soft raised thigh bolsters along left & right edges */}
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <mesh
            position={[sx * (seatW * 0.45), seatY + 0.03, seatZ - 0.01]}
            rotation={[Math.PI / 2, 0, 0]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.022, 0.022, seatD * 0.78, 10]} />
            <meshToonMaterial color={tintHex(seatColor, 0.05)} gradientMap={grad4} />
          </mesh>
          <mesh
            position={[sx * (seatW * 0.45), seatY + 0.026, seatZ - 0.01 + seatD * 0.39]}
            castShadow
          >
            <sphereGeometry args={[0.022, 10, 8]} />
            <meshToonMaterial color={tintHex(seatColor, 0.05)} gradientMap={grad4} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Shared sculpted 3D armrests curving smoothly out from under the seat pan. */
function ErgoArmrests({
  seatW,
  seatD,
  seatY,
  frameColor,
  padColor,
  accentColor,
  inkColor,
  grad3,
}: {
  seatW: number;
  seatD: number;
  seatY: number;
  frameColor: string;
  padColor: string;
  accentColor: string;
  inkColor: string;
  grad3: THREE.DataTexture;
}) {
  const armX = seatW * 0.49 + 0.022;
  const barInnerX = seatW * 0.16;
  const barLen = armX - barInnerX;
  const armTopY = seatY + 0.205;
  const stemBotY = seatY - 0.034;
  const stemH = armTopY - stemBotY - 0.014;
  const padL = Math.min(seatD * 0.5, 0.25);
  const padW = 0.062;

  return (
    <group>
      {[-1, 1].map((sx) => (
        <group key={sx}>
          {/* Horizontal under-seat die-cast arm bracket */}
          <ToonBox
            pos={[sx * (barInnerX + barLen / 2), stemBotY, -0.02]}
            size={[barLen, 0.022, 0.034]}
            color={frameColor}
            grad={grad3}
          />
          {/* Curved elbow knuckle */}
          <mesh position={[sx * armX, stemBotY, -0.02]} castShadow>
            <sphereGeometry args={[0.018, 10, 8]} />
            <meshToonMaterial color={frameColor} gradientMap={grad3} />
          </mesh>
          {/* Tapered vertical support stem */}
          <ToonBox
            pos={[sx * armX, stemBotY + stemH / 2, -0.02]}
            size={[0.03, stemH, 0.036]}
            color={frameColor}
            grad={grad3}
            ink={inkColor}
            edges
          />
          {/* Outer height-release trigger tab */}
          <ToonBox
            pos={[sx * (armX + 0.018), armTopY - 0.044, -0.01]}
            size={[0.008, 0.03, 0.02]}
            color={accentColor}
            grad={grad3}
          />
          {/* Beveled soft-touch PU armrest pad with rounded front/rear tips */}
          <group position={[sx * armX, armTopY, 0.016]}>
            <ToonBox
              pos={[0, 0, 0]}
              size={[padW, 0.022, padL - 0.038]}
              color={padColor}
              grad={grad3}
              ink={inkColor}
              edges
            />
            {[-1, 1].map((sz) => (
              <mesh
                key={sz}
                position={[0, 0, sz * ((padL - 0.038) / 2)]}
                rotation={[0, 0, Math.PI / 2]}
                castShadow
                receiveShadow
              >
                <cylinderGeometry args={[0.011, 0.011, padW, 10]} />
                <meshToonMaterial color={padColor} gradientMap={grad3} />
              </mesh>
            ))}
          </group>
        </group>
      ))}
    </group>
  );
}

/** Shared curved ergonomic headrest mounted cleanly via an exact neck stalk above the backrest top rail. */
function ErgoHeadrest({
  backH,
  totalRise,
  seatW,
  frameColor,
  padColor,
  meshTex,
  grad3,
  grad4,
}: {
  backH: number;
  totalRise: number;
  seatW: number;
  frameColor: string;
  padColor: string;
  meshTex: THREE.CanvasTexture | null;
  grad3: THREE.DataTexture;
  grad4: THREE.DataTexture;
}) {
  const headRoom = totalRise - backH;
  if (headRoom < 0.075) return null;

  const headH = Math.min(0.1, Math.max(0.068, headRoom * 0.66));
  const headY = totalRise - headH * 0.5;
  const headW = Math.min(seatW * 0.6, 0.31);
  const headHalfW = headW / 2;
  const headBow = 0.028;
  const headR = (headHalfW * headHalfW + headBow * headBow) / (2 * headBow);
  const headHalfArc = Math.asin(headHalfW / headR);
  const pivotZ = 0.016;

  return (
    <group>
      {/* Sleek curved gooseneck stalk anchored directly inside top backrest frame */}
      <ErgoStrut
        start={[0, backH - 0.022, -0.008]}
        end={[0, headY, pivotZ - 0.004]}
        radiusTop={0.013}
        radiusBottom={0.017}
        color={frameColor}
        grad={grad3}
      />
      {/* Headrest pivot knuckle */}
      <mesh position={[0, headY, pivotZ]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.014, 0.014, 0.064, 10]} />
        <meshToonMaterial color={frameColor} gradientMap={grad3} />
      </mesh>
      {/* Curved breathable headrest pillow & perimeter rim */}
      <group position={[0, headY, pivotZ + 0.01]} rotation={[0.14, 0, 0]}>
        <mesh position={[0, 0, headR]} castShadow receiveShadow>
          <cylinderGeometry
            args={[headR, headR, headH - 0.018, 14, 1, true, Math.PI - headHalfArc, headHalfArc * 2]}
          />
          <meshToonMaterial
            color={meshTex ? '#FFFFFF' : padColor}
            map={meshTex ?? undefined}
            gradientMap={grad4}
            side={THREE.DoubleSide}
          />
        </mesh>
        <ErgoCurvedRail
          y={headH / 2 - 0.009}
          curveR={headR}
          halfArc={headHalfArc}
          tubeR={0.011}
          color={frameColor}
          grad={grad3}
        />
        <ErgoCurvedRail
          y={-headH / 2 + 0.009}
          curveR={headR}
          halfArc={headHalfArc}
          tubeR={0.011}
          color={frameColor}
          grad={grad3}
        />
        {[-1, 1].map((sx) => (
          <group key={sx}>
            <mesh position={[sx * headHalfW, 0, headBow]} castShadow>
              <cylinderGeometry args={[0.011, 0.011, headH - 0.018, 10]} />
              <meshToonMaterial color={frameColor} gradientMap={grad3} />
            </mesh>
            {[-1, 1].map((sy) => (
              <mesh key={sy} position={[sx * headHalfW, sy * (headH / 2 - 0.009), headBow]} castShadow>
                <sphereGeometry args={[0.0115, 8, 8]} />
                <meshToonMaterial color={frameColor} gradientMap={grad3} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    </group>
  );
}

function ChairMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;
  const isErgoVariant = variant !== 'cozy-cushion' && variant !== 'wood-cafe';
  const meshBaseHex = useMemo(() => tintHex(color, -0.06), [color]);
  const ergoMeshTex = useMemo(
    () => (isErgoVariant ? getErgoMeshTexture(meshBaseHex) : null),
    [isErgoVariant, meshBaseHex],
  );

  if (variant === 'cozy-cushion') {
    const chairH = Math.min(h, 0.94);
    const seatY = Math.min(chairH * 0.48, 0.46);
    const r = Math.min(w, d) * 0.46;
    const backSpanH = Math.max(0.28, chairH - seatY);
    const bolsterCount = 9;
    const bolsterR = Math.max(0.052, Math.min(w, d) * 0.115);
    const arcRx = Math.max(0.12, w * 0.38);
    const arcRz = Math.max(0.12, d * 0.37);
    const backColor = tintHex(color, -0.05);
    const rimColor = tintHex(color, 0.04);

    return (
      <group>
        {/* Swivel pedestal base & warm oak collar */}
        <mesh position={[0, 0.025, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[r * 0.62, r * 0.72, 0.045, 18]} />
          <meshToonMaterial color={WOOD_OAK} gradientMap={grad3} />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        <mesh position={[0, seatY / 2, 0]} castShadow>
          <cylinderGeometry args={[0.036, 0.042, seatY, 12]} />
          <meshToonMaterial color={METAL_DARK} gradientMap={grad3} />
        </mesh>
        <mesh position={[0, seatY - 0.015, 0.02]} scale={[w / (2 * r), 1, d / (2 * r)]} castShadow>
          <cylinderGeometry args={[r * 0.86, r * 0.78, 0.036, 18]} />
          <meshToonMaterial color={WOOD_OAK} gradientMap={grad3} />
        </mesh>
        {/* Plush round seat cushion with softly domed top */}
        <mesh position={[0, seatY + 0.055, 0.03]} scale={[w / (2 * r), 1, d / (2 * r)]} castShadow receiveShadow>
          <cylinderGeometry args={[r * 0.88, r * 0.84, 0.11, 20]} />
          <meshToonMaterial color={color} gradientMap={grad4} />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        <mesh position={[0, seatY + 0.11, 0.03]} scale={[w * 0.38 / r, 0.18, d * 0.38 / r]} castShadow receiveShadow>
          <sphereGeometry args={[r, 16, 10]} />
          <meshToonMaterial color={tintHex(color, 0.08)} gradientMap={grad4} />
        </mesh>
        {/* Sculpted curved barrel backrest built from 9 overlapping plush channel bolsters wrapping -Z and sides */}
        {Array.from({ length: bolsterCount }).map((_, idx) => {
          const u = (idx / (bolsterCount - 1)) * 2 - 1;
          const theta = u * (Math.PI * 0.6);
          const bx = Math.sin(theta) * arcRx;
          const bz = -Math.cos(theta) * arcRz + d * 0.02;
          const heightFactor = 0.56 + 0.44 * Math.cos(u * Math.PI * 0.48);
          const bolsterH = Math.max(0.18, backSpanH * 0.88 * heightFactor);
          const bolsterBottomY = seatY + 0.02;
          const pillarCol = idx % 2 === 0 ? backColor : color;

          return (
            <group key={idx} position={[bx, bolsterBottomY, bz]}>
              <mesh position={[0, bolsterH / 2, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[bolsterR, bolsterR * 0.94, bolsterH, 12]} />
                <meshToonMaterial color={pillarCol} gradientMap={grad4} />
              </mesh>
              <mesh position={[0, bolsterH, 0]} scale={[1, 0.65, 1]} castShadow receiveShadow>
                <sphereGeometry args={[bolsterR, 12, 8]} />
                <meshToonMaterial color={rimColor} gradientMap={grad4} />
              </mesh>
            </group>
          );
        })}
        {/* Soft cream lumbar accent pillow nestled cleanly inside the backrest */}
        <mesh
          position={[0, seatY + 0.19, -d * 0.14]}
          rotation={[-0.18, 0, 0]}
          scale={[Math.min(w * 0.42, 0.22) / 0.14, 0.78, 0.52]}
          castShadow
          receiveShadow
        >
          <sphereGeometry args={[0.14, 14, 10]} />
          <meshToonMaterial color={LINEN_CREAM} gradientMap={grad4} />
        </mesh>
      </group>
    );
  }

  if (variant === 'wood-cafe') {
    const chairH = Math.min(h, 0.92);
    const seatY = Math.min(chairH * 0.48, 0.45);
    return (
      <group>
        {/* 4 splayed tapered wooden legs */}
        {(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ] as const
        ).map(([sx, sz], i) => (
          <mesh
            key={i}
            position={[sx * (w * 0.34), seatY / 2, sz * (d * 0.34)]}
            rotation={[sz * 0.08, 0, -sx * 0.08]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.02, 0.015, seatY, 10]} />
            <meshToonMaterial color={WOOD_HONEY} gradientMap={grad3} />
          </mesh>
        ))}
        {/* Timber seat + fabric seat pad */}
        <ToonBox pos={[0, seatY, 0]} size={[w * 0.82, 0.036, d * 0.82]} color={WOOD_HONEY} grad={grad3} ink={inkColor} edges />
        <ToonBox
          pos={[0, seatY + 0.036, 0.01]}
          size={[w * 0.74, 0.04, d * 0.74]}
          color={color}
          grad={grad4}
          ink={inkColor}
          edges
        />
        {/* Back uprights & curved cafe backrest rail */}
        {[-1, 1].map((sx) => (
          <ToonBox
            key={sx}
            pos={[sx * (w * 0.34), seatY + (chairH - seatY) * 0.45, -d * 0.35]}
            size={[0.034, (chairH - seatY) * 0.9, 0.034]}
            color={WOOD_HONEY}
            grad={grad3}
          />
        ))}
        <ToonBox
          pos={[0, chairH - 0.1, -d * 0.35]}
          size={[w * 0.84, 0.14, 0.038]}
          color={WOOD_HONEY}
          grad={grad3}
          ink={inkColor}
          edges
        />
      </group>
    );
  }

  // Ergonomic chair dimensions shared by 'ergo-mesh' and 'ergo-white'
  const seatW = Math.min(w * 0.72, 0.54);
  const seatD = Math.min(d * 0.68, 0.5);
  const seatY = Math.min(Math.max(h * 0.41, 0.42), 0.48);
  const seatZ = 0.015;
  const baseR = Math.min(Math.min(w, d) * 0.43, 0.34);
  const pivotY = seatY + 0.045;
  const pivotZ = seatZ - seatD * 0.45;
  const recline = -0.14;
  const totalRise = Math.max(0.38, (h - pivotY) / Math.cos(recline));
  const backH = totalRise * 0.77;
  const backW = seatW * 0.94;
  const halfW = backW / 2;
  const bow = 0.044;
  const curveR = (halfW * halfW + bow * bow) / (2 * bow);
  const halfArc = Math.asin(halfW / curveR);

  // Seamless world-space join point matching reclined local (0, 0.02, -0.026)
  const spineJoinY = pivotY + 0.02 * Math.cos(recline) - -0.026 * Math.sin(recline);
  const spineJoinZ = pivotZ + 0.02 * Math.sin(recline) + -0.026 * Math.cos(recline);
  const elbowZ = spineJoinZ - 0.008;
  const lowerSpineLen = Math.max(0.08, Math.abs(elbowZ) - 0.085);

  if (variant === 'ergo-white') {
    const frameWhite = '#F3EEE6';
    const alloySilver = '#D5DCE6';
    const upperBot = backH * 0.4;
    const upperH = backH - upperBot;
    const lumbarH = backH * 0.33;
    const lumbarMidY = 0.02 + lumbarH / 2;
    const lumbarHalfArc = halfArc * 0.88;
    const lumbarHalfW = curveR * Math.sin(lumbarHalfArc);
    const lumbarBow = curveR * (1 - Math.cos(lumbarHalfArc));

    return (
      <group>
        <ErgoBaseAndSeat
          seatW={seatW}
          seatD={seatD}
          seatY={seatY}
          seatZ={seatZ}
          baseR={baseR}
          baseColor={alloySilver}
          pistonColor={alloySilver}
          frameColor={frameWhite}
          seatColor={color}
          seatMeshTex={ergoMeshTex}
          inkColor={inkColor}
          grad3={grad3}
          grad4={grad4}
        />

        <ErgoArmrests
          seatW={seatW}
          seatD={seatD}
          seatY={seatY}
          frameColor={frameWhite}
          padColor={tintHex(color, 0.14)}
          accentColor={alloySilver}
          inkColor={inkColor}
          grad3={grad3}
        />

        {/* Seamless J-curve white spine joining under-seat tilt box directly into reclined backrest spine */}
        <ToonBox
          pos={[0, seatY - 0.042, -0.085 - lowerSpineLen / 2]}
          size={[0.066, 0.028, lowerSpineLen]}
          color={frameWhite}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <mesh position={[0, seatY - 0.036, elbowZ]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.02, 0.02, 0.066, 12]} />
          <meshToonMaterial color={alloySilver} gradientMap={grad3} />
        </mesh>
        <ErgoStrut
          start={[0, seatY - 0.036, elbowZ]}
          end={[0, spineJoinY, spineJoinZ]}
          radiusTop={0.022}
          radiusBottom={0.025}
          color={frameWhite}
          grad={grad3}
        />

        {/* Reclined Split Dual-Zone Backrest (Upper Thoracic Mesh + Floating Dual-Wing Lumbar) */}
        <group position={[0, pivotY, pivotZ]} rotation={[recline, 0, 0]}>
          {/* Rear pearl-white central architectural spine & exact Y-branches to upper shoulder rails */}
          <ToonBox
            pos={[0, backH * 0.42, -0.026]}
            size={[0.052, backH * 0.8, 0.024]}
            color={frameWhite}
            grad={grad3}
            ink={inkColor}
            edges
          />
          {[-1, 1].map((sx) => (
            <group key={sx}>
              <ErgoStrut
                start={[0, backH * 0.56, -0.032]}
                end={[sx * halfW, backH * 0.86, bow - 0.026]}
                radiusTop={0.011}
                radiusBottom={0.014}
                color={frameWhite}
                grad={grad3}
              />
              <ErgoStrut
                start={[sx * halfW, backH * 0.86, bow - 0.026]}
                end={[sx * halfW, backH * 0.86, bow]}
                radiusTop={0.011}
                radiusBottom={0.011}
                color={frameWhite}
                grad={grad3}
              />
            </group>
          ))}

          {/* Upper thoracic concave woven mesh panel */}
          <mesh position={[0, upperBot + upperH / 2, curveR]} castShadow receiveShadow>
            <cylinderGeometry
              args={[curveR, curveR, upperH - 0.03, 18, 1, true, Math.PI - halfArc, halfArc * 2]}
            />
            <meshToonMaterial
              color="#FFFFFF"
              map={ergoMeshTex ?? undefined}
              gradientMap={grad4}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Upper thoracic curved white perimeter frame */}
          <ErgoCurvedRail
            y={backH - 0.015}
            curveR={curveR}
            halfArc={halfArc}
            tubeR={0.015}
            color={frameWhite}
            grad={grad3}
          />
          <ErgoCurvedRail
            y={upperBot + 0.015}
            curveR={curveR}
            halfArc={halfArc}
            tubeR={0.014}
            color={frameWhite}
            grad={grad3}
          />
          {[-1, 1].map((sx) => (
            <group key={sx}>
              <mesh position={[sx * halfW, upperBot + upperH / 2, bow]} castShadow>
                <cylinderGeometry args={[0.015, 0.015, upperH - 0.03, 10]} />
                <meshToonMaterial color={frameWhite} gradientMap={grad3} />
              </mesh>
              <mesh position={[sx * halfW, backH - 0.015, bow]} castShadow>
                <sphereGeometry args={[0.0155, 10, 8]} />
                <meshToonMaterial color={frameWhite} gradientMap={grad3} />
              </mesh>
              <mesh position={[sx * halfW, upperBot + 0.015, bow]} castShadow>
                <sphereGeometry args={[0.0145, 10, 8]} />
                <meshToonMaterial color={frameWhite} gradientMap={grad3} />
              </mesh>
            </group>
          ))}

          {/* Independent floating adaptive butterfly lumbar wing (lower zone, proud +0.014m) */}
          <group position={[0, lumbarMidY, 0.014]}>
            <mesh position={[0, 0, curveR]} castShadow receiveShadow>
              <cylinderGeometry
                args={[curveR, curveR, lumbarH - 0.022, 16, 1, true, Math.PI - lumbarHalfArc, lumbarHalfArc * 2]}
              />
              <meshToonMaterial
                color="#FFFFFF"
                map={ergoMeshTex ?? undefined}
                gradientMap={grad4}
                side={THREE.DoubleSide}
              />
            </mesh>
            <ErgoCurvedRail
              y={lumbarH / 2 - 0.011}
              curveR={curveR}
              halfArc={lumbarHalfArc}
              tubeR={0.013}
              color={frameWhite}
              grad={grad3}
            />
            <ErgoCurvedRail
              y={-lumbarH / 2 + 0.011}
              curveR={curveR}
              halfArc={lumbarHalfArc}
              tubeR={0.013}
              color={frameWhite}
              grad={grad3}
            />
            {[-1, 1].map((sx) => (
              <group key={sx}>
                <mesh position={[sx * lumbarHalfW, 0, lumbarBow]} castShadow>
                  <cylinderGeometry args={[0.013, 0.013, lumbarH - 0.022, 10]} />
                  <meshToonMaterial color={frameWhite} gradientMap={grad3} />
                </mesh>
                {/* Sleek sculpted side wing pads instead of bulky spheres */}
                <ToonBox
                  pos={[sx * (lumbarHalfW * 0.48), 0, 0.012]}
                  size={[lumbarHalfW * 0.72, lumbarH * 0.64, 0.018]}
                  rot={[0, -sx * 0.16, 0]}
                  color={tintHex(color, 0.1)}
                  grad={grad4}
                />
              </group>
            ))}
            {/* Alloy flex-pivot linking lumbar wing cleanly back into central spine */}
            <ToonBox
              pos={[0, 0, -0.022]}
              size={[0.072, 0.044, 0.036]}
              color={alloySilver}
              grad={grad3}
            />
          </group>

          <ErgoHeadrest
            backH={backH}
            totalRise={totalRise}
            seatW={seatW}
            frameColor={frameWhite}
            padColor={color}
            meshTex={ergoMeshTex}
            grad3={grad3}
            grad4={grad4}
          />
        </group>
      </group>
    );
  }

  // Default: 'ergo-mesh' (Flagship dark-frame sculptural Y-spine ergonomic mesh chair)
  const frameDark = '#2F3140';
  const accentAlloy = '#8E95A8';

  return (
    <group>
      <ErgoBaseAndSeat
        seatW={seatW}
        seatD={seatD}
        seatY={seatY}
        seatZ={seatZ}
        baseR={baseR}
        baseColor={METAL_DARK}
        pistonColor="#BCC4D4"
        frameColor={frameDark}
        seatColor={color}
        seatMeshTex={ergoMeshTex}
        inkColor={inkColor}
        grad3={grad3}
        grad4={grad4}
      />

      <ErgoArmrests
        seatW={seatW}
        seatD={seatD}
        seatY={seatY}
        frameColor={frameDark}
        padColor="#252734"
        accentColor={accentAlloy}
        inkColor={inkColor}
        grad3={grad3}
      />

      {/* Seamless J-curve spine connecting under-seat tilt box directly into reclined backrest spine */}
      <ToonBox
        pos={[0, seatY - 0.042, -0.085 - lowerSpineLen / 2]}
        size={[0.068, 0.03, lowerSpineLen]}
        color={frameDark}
        grad={grad3}
        ink={inkColor}
        edges
      />
      <mesh position={[0, seatY - 0.036, elbowZ]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.021, 0.021, 0.068, 12]} />
        <meshToonMaterial color={accentAlloy} gradientMap={grad3} />
      </mesh>
      <ErgoStrut
        start={[0, seatY - 0.036, elbowZ]}
        end={[0, spineJoinY, spineJoinZ]}
        radiusTop={0.023}
        radiusBottom={0.026}
        color={frameDark}
        grad={grad3}
      />

      {/* Reclined Contoured Curved Mesh Backrest + Exact Y-Exoskeleton + Curved Lumbar + Headrest */}
      <group position={[0, pivotY, pivotZ]} rotation={[recline, 0, 0]}>
        {/* Concave body-hugging woven mesh backrest */}
        <mesh position={[0, backH * 0.5, curveR]} castShadow receiveShadow>
          <cylinderGeometry
            args={[curveR, curveR, backH - 0.034, 18, 1, true, Math.PI - halfArc, halfArc * 2]}
          />
          <meshToonMaterial
            color="#FFFFFF"
            map={ergoMeshTex ?? undefined}
            gradientMap={grad4}
            side={THREE.DoubleSide}
          />
        </mesh>

        {/* Sculpted outer ergonomic perimeter frame (curved top/bottom rails + contoured side rails) */}
        <ErgoCurvedRail
          y={backH - 0.017}
          curveR={curveR}
          halfArc={halfArc}
          tubeR={0.016}
          color={frameDark}
          grad={grad3}
        />
        <ErgoCurvedRail
          y={0.017}
          curveR={curveR}
          halfArc={halfArc}
          tubeR={0.015}
          color={frameDark}
          grad={grad3}
        />
        {[-1, 1].map((sx) => (
          <group key={sx}>
            <mesh position={[sx * halfW, backH * 0.5, bow]} castShadow receiveShadow>
              <cylinderGeometry args={[0.0155, 0.0155, backH - 0.034, 10]} />
              <meshToonMaterial color={frameDark} gradientMap={grad3} />
            </mesh>
            <mesh position={[sx * halfW, backH - 0.017, bow]} castShadow>
              <sphereGeometry args={[0.0165, 10, 8]} />
              <meshToonMaterial color={frameDark} gradientMap={grad3} />
            </mesh>
            <mesh position={[sx * halfW, 0.017, bow]} castShadow>
              <sphereGeometry args={[0.0155, 10, 8]} />
              <meshToonMaterial color={frameDark} gradientMap={grad3} />
            </mesh>
          </group>
        ))}

        {/* Rear Y-frame exoskeleton spine with exact vector-aligned shoulder struts */}
        <ToonBox
          pos={[0, backH * 0.29, -0.026]}
          size={[0.056, backH * 0.56, 0.024]}
          color={frameDark}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Brushed alloy tension hub badge on rear spine */}
        <ToonBox
          pos={[0, backH * 0.55, -0.034]}
          size={[0.062, 0.042, 0.014]}
          color={accentAlloy}
          grad={grad3}
        />
        {/* Exact diagonal Y-branches routed cleanly behind concave mesh into side rails */}
        {[-1, 1].map((sx) => (
          <group key={sx}>
            <ErgoStrut
              start={[0, backH * 0.55, -0.032]}
              end={[sx * halfW, backH * 0.88, bow - 0.026]}
              radiusTop={0.011}
              radiusBottom={0.014}
              color={frameDark}
              grad={grad3}
            />
            <ErgoStrut
              start={[sx * halfW, backH * 0.88, bow - 0.026]}
              end={[sx * halfW, backH * 0.88, bow]}
              radiusTop={0.011}
              radiusBottom={0.011}
              color={frameDark}
              grad={grad3}
            />
          </group>
        ))}
        {/* Properly offset rear horizontal lumbar bridge sitting cleanly 2.2cm behind the mesh */}
        <ErgoCurvedRail
          y={backH * 0.26}
          curveR={curveR}
          halfArc={halfArc * 0.96}
          tubeR={0.011}
          zOffset={-0.022}
          color={frameDark}
          grad={grad3}
        />

        {/* Contoured curved adaptive lumbar pad hugging the lower mesh cleanly */}
        <mesh position={[0, backH * 0.26, curveR + 0.012]} castShadow receiveShadow>
          <cylinderGeometry
            args={[curveR, curveR, 0.072, 16, 1, true, Math.PI - halfArc * 0.82, halfArc * 1.64]}
          />
          <meshToonMaterial
            color={tintHex(color, 0.14)}
            gradientMap={grad4}
            side={THREE.DoubleSide}
          />
        </mesh>
        <ErgoCurvedRail
          y={backH * 0.26 + 0.034}
          curveR={curveR}
          halfArc={halfArc * 0.82}
          tubeR={0.0085}
          zOffset={0.012}
          color={tintHex(color, 0.18)}
          grad={grad4}
        />
        <ErgoCurvedRail
          y={backH * 0.26 - 0.034}
          curveR={curveR}
          halfArc={halfArc * 0.82}
          tubeR={0.0085}
          zOffset={0.012}
          color={tintHex(color, 0.18)}
          grad={grad4}
        />

        {/* Adjustable curved mesh headrest */}
        <ErgoHeadrest
          backH={backH}
          totalRise={totalRise}
          seatW={seatW}
          frameColor={frameDark}
          padColor={color}
          meshTex={ergoMeshTex}
          grad3={grad3}
          grad4={grad4}
        />
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 9. SOFA ('plush-cloud' | 'midcentury-wood' | 'futon-low')
// ---------------------------------------------------------------------------

function SofaMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;
  const seatCount = w >= 1.55 ? 3 : 2;
  const pillowA = tintHex(color, 0.45);
  const pillowB = '#D9805F';

  if (variant === 'midcentury-wood') {
    const legH = 0.16;
    const seatH = 0.15;
    const armW = 0.065;
    const innerW = w - armW * 2;
    const cushW = innerW / seatCount;

    return (
      <group>
        {/* Tapered walnut legs */}
        {(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ] as const
        ).map(([sx, sz], i) => (
          <mesh
            key={i}
            position={[sx * (w / 2 - 0.08), legH / 2, sz * (d / 2 - 0.08)]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.026, 0.018, legH, 10]} />
            <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
          </mesh>
        ))}
        {/* Exposed wooden base rail & armrests */}
        <ToonBox pos={[0, legH + 0.04, 0]} size={[w, 0.08, d]} color={WOOD_WALNUT} grad={grad3} ink={inkColor} edges />
        {[-1, 1].map((sx) => (
          <group key={sx} position={[sx * (w / 2 - armW / 2), legH + 0.24, 0]}>
            <ToonBox pos={[0, 0.14, 0]} size={[armW, 0.045, d * 0.92]} color={WOOD_WALNUT} grad={grad3} ink={inkColor} edges />
            <ToonBox pos={[0, 0, d * 0.38]} size={[armW * 0.7, 0.28, 0.045]} color={WOOD_WALNUT} grad={grad3} />
            <ToonBox pos={[0, 0, -d * 0.38]} size={[armW * 0.7, 0.28, 0.045]} color={WOOD_WALNUT} grad={grad3} />
          </group>
        ))}
        {/* Structured seat & tufted back cushions */}
        {Array.from({ length: seatCount }).map((_, idx) => {
          const cx = -innerW / 2 + cushW * (idx + 0.5);
          return (
            <group key={idx}>
              <ToonBox
                pos={[cx, legH + 0.08 + seatH / 2, 0.06]}
                size={[cushW - 0.02, seatH, d * 0.78]}
                color={color}
                grad={grad4}
                ink={inkColor}
                edges
              />
              <ToonBox
                pos={[cx, legH + 0.22 + (h - legH - 0.22) / 2, -d / 2 + 0.14]}
                size={[cushW - 0.02, h - legH - 0.22, 0.18]}
                color={tintHex(color, -0.05)}
                grad={grad4}
                rot={[-0.14, 0, 0]}
                ink={inkColor}
                edges
              />
            </group>
          );
        })}
      </group>
    );
  }

  if (variant === 'futon-low') {
    const baseH = 0.2;
    return (
      <group>
        {/* Low wooden floor slat tray */}
        <ToonBox pos={[0, 0.03, 0]} size={[w, 0.06, d]} color={WOOD_OAK} grad={grad3} ink={inkColor} edges />
        {/* Thick floor futon seat cushion */}
        <ToonBox
          pos={[0, 0.06 + baseH / 2, 0.04]}
          size={[w - 0.04, baseH, d - 0.1]}
          color={color}
          grad={grad4}
          ink={inkColor}
          edges
        />
        {/* Angled thick quilted backrest */}
        <ToonBox
          pos={[0, 0.24 + (h - 0.26) / 2, -d / 2 + 0.18]}
          size={[w - 0.06, h - 0.24, 0.2]}
          color={tintHex(color, -0.06)}
          grad={grad4}
          rot={[-0.22, 0, 0]}
          ink={inkColor}
          edges
        />
        {/* Draped cozy knit throw blanket */}
        <ToonBox
          pos={[w * 0.28, 0.27, 0.08]}
          size={[w * 0.24, 0.04, d * 0.74]}
          color={LINEN_CREAM}
          grad={grad4}
        />
        <ToonBox
          pos={[w * 0.28, 0.16, d * 0.44]}
          size={[w * 0.24, 0.22, 0.04]}
          color={LINEN_CREAM}
          grad={grad4}
        />
      </group>
    );
  }

  // Default: 'plush-cloud'
  const armW = Math.min(0.22, w * 0.14);
  const innerW = w - armW * 2;
  const cushW = innerW / seatCount;
  const seatTop = 0.4;

  return (
    <group>
      {/* Low rounded wooden bun feet */}
      {(
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const
      ).map(([sx, sz], i) => (
        <mesh key={i} position={[sx * (w / 2 - 0.1), 0.035, sz * (d / 2 - 0.1)]} castShadow>
          <cylinderGeometry args={[0.04, 0.032, 0.07, 10]} />
          <meshToonMaterial color={WOOD_HONEY} gradientMap={grad3} />
        </mesh>
      ))}
      {/* Plush lower sofa deck */}
      <ToonBox
        pos={[0, 0.07 + 0.1, 0]}
        size={[w - 0.04, 0.2, d - 0.04]}
        color={tintHex(color, -0.08)}
        grad={grad4}
        ink={inkColor}
        edges
      />
      {/* Wide chunky armrests */}
      {[-1, 1].map((sx) => (
        <ToonBox
          key={sx}
          pos={[sx * (w / 2 - armW / 2), 0.07 + 0.26, 0]}
          size={[armW, 0.5, d - 0.04]}
          color={color}
          grad={grad4}
          ink={inkColor}
          edges
        />
      ))}
      {/* Chunky seat + back cushions */}
      {Array.from({ length: seatCount }).map((_, idx) => {
        const cx = -innerW / 2 + cushW * (idx + 0.5);
        return (
          <group key={idx}>
            <ToonBox
              pos={[cx, seatTop - 0.07, 0.06]}
              size={[cushW - 0.02, 0.17, d * 0.74]}
              color={tintHex(color, 0.08)}
              grad={grad4}
              ink={inkColor}
              edges
            />
            <ToonBox
              pos={[cx, seatTop + (h - seatTop) * 0.48, -d / 2 + 0.16]}
              size={[cushW - 0.02, h - seatTop + 0.04, 0.22]}
              color={color}
              grad={grad4}
              rot={[-0.12, 0, 0]}
              ink={inkColor}
              edges
            />
          </group>
        );
      })}
      {/* 2 cozy accent throw pillows */}
      <ToonBox
        pos={[-innerW * 0.36, seatTop + 0.15, -d * 0.14]}
        size={[0.26, 0.26, 0.1]}
        color={pillowA}
        grad={grad4}
        rot={[-0.2, 0.32, 0.1]}
      />
      <ToonBox
        pos={[innerW * 0.36, seatTop + 0.15, -d * 0.14]}
        size={[0.26, 0.26, 0.1]}
        color={pillowB}
        grad={grad4}
        rot={[-0.2, -0.35, -0.08]}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 10. COFFEE-TABLE ('round-wood' | 'kotatsu-low' | 'glass-top')
// ---------------------------------------------------------------------------

function CoffeeTableMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;

  if (variant === 'kotatsu-low') {
    const tableH = Math.min(h, 0.42);
    return (
      <group>
        {/* Cozy draped quilted kotatsu futon blanket */}
        <ToonBox
          pos={[0, (tableH - 0.04) / 2, 0]}
          size={[w * 0.96, tableH - 0.04, d * 0.96]}
          color={color}
          grad={grad4}
          ink={inkColor}
          edges
        />
        {/* Soft lower skirt flare */}
        <ToonBox
          pos={[0, 0.055, 0]}
          size={[w + 0.06, 0.11, d + 0.06]}
          color={tintHex(color, -0.1)}
          grad={grad4}
        />
        {/* Warm wooden kotatsu tabletop resting on quilt */}
        <ToonBox
          pos={[0, tableH - 0.018, 0]}
          size={[w * 0.88, 0.036, d * 0.88]}
          color={WOOD_HONEY}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Iconic anime bowl of mikan tangerines */}
        <mesh position={[0.04, tableH + 0.025, 0]} castShadow>
          <cylinderGeometry args={[0.095, 0.065, 0.045, 14]} />
          <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
        </mesh>
        {(
          [
            [0.01, 0.055, 0.02],
            [0.065, 0.055, -0.015],
            [0.04, 0.085, 0.0],
          ] as const
        ).map(([mx, my, mz], i) => (
          <mesh key={i} position={[mx, tableH + my, mz]} castShadow>
            <sphereGeometry args={[0.026, 10, 8]} />
            <meshToonMaterial color="#F28A2E" gradientMap={grad3} />
          </mesh>
        ))}
      </group>
    );
  }

  if (variant === 'glass-top') {
    const legH = h - 0.022;
    return (
      <group>
        {(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ] as const
        ).map(([sx, sz], i) => (
          <ToonBox
            key={i}
            pos={[sx * (w / 2 - 0.05), legH / 2, sz * (d / 2 - 0.05)]}
            size={[0.032, legH, 0.032]}
            color={WOOD_WALNUT}
            grad={grad3}
          />
        ))}
        {/* Lower timber magazine shelf */}
        <ToonBox
          pos={[0, h * 0.34, 0]}
          size={[w - 0.08, 0.026, d - 0.08]}
          color={WOOD_OAK}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Art book on lower shelf */}
        <ToonBox
          pos={[-w * 0.14, h * 0.34 + 0.025, 0]}
          size={[0.24, 0.024, 0.18]}
          color={BOOK_COLORS[1]}
          grad={grad3}
          rot={[0, 0.18, 0]}
        />
        {/* Airy tinted glass tabletop */}
        <ToonBox
          pos={[0, h - 0.011, 0]}
          size={[w, 0.022, d]}
          color="#D5ECF5"
          grad={grad3}
          transparent
          opacity={0.44}
          ink={inkColor}
          edges
          castShadow={false}
        />
      </group>
    );
  }

  // Default: 'round-wood'
  const r = Math.min(w, d) / 2;
  const legH = h - 0.035;
  const wood = mixHex(WOOD_OAK, color, 0.25);

  return (
    <group>
      {(
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const
      ).map(([sx, sz], i) => (
        <mesh
          key={i}
          position={[sx * (w * 0.28), legH / 2, sz * (d * 0.26)]}
          rotation={[sz * 0.12, 0, -sx * 0.12]}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[0.02, 0.013, legH, 10]} />
          <meshToonMaterial color={WOOD_HONEY} gradientMap={grad3} />
        </mesh>
      ))}
      {/* Rounded/oval wooden tabletop */}
      <mesh
        position={[0, h - 0.018, 0]}
        scale={[w / (2 * r), 1, d / (2 * r)]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry args={[r, r * 0.96, 0.036, 22]} />
        <meshToonMaterial color={wood} gradientMap={grad3} />
        <Edges threshold={24} color={inkColor} scale={1.003} />
      </mesh>
      {/* Cute anime teapot & teacup on tray */}
      <ToonBox pos={[0, h + 0.008, 0]} size={[0.24, 0.014, 0.18]} color={WOOD_WALNUT} grad={grad3} />
      <mesh position={[-0.04, h + 0.05, 0]} castShadow>
        <sphereGeometry args={[0.048, 12, 10]} />
        <meshToonMaterial color="#E5EFE8" gradientMap={grad4} />
      </mesh>
      <mesh position={[0.055, h + 0.035, 0.02]} castShadow>
        <cylinderGeometry args={[0.024, 0.02, 0.04, 10]} />
        <meshToonMaterial color="#E5EFE8" gradientMap={grad3} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 11. TV-STAND ('media-console' | 'retro-wood')
// ---------------------------------------------------------------------------

function TvStandMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, screenGlow, lightingMood } = ctx;
  const consoleH = Math.min(Math.max(h, 0.42), 0.62);
  const legH = variant === 'retro-wood' ? 0.16 : 0.09;
  const cabH = consoleH - legH;
  const tvW = Math.min(w * 0.72, 1.15);
  const tvH = tvW * 0.56;
  const isNight = lightingMood === 'night';

  return (
    <group>
      {/* Legs */}
      {(
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const
      ).map(([sx, sz], i) => (
        <mesh
          key={i}
          position={[sx * (w / 2 - 0.08), legH / 2, sz * (d / 2 - 0.06)]}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[0.022, 0.015, legH, 10]} />
          <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
        </mesh>
      ))}

      {/* Console cabinet body */}
      <ToonBox
        pos={[0, legH + cabH / 2, 0]}
        size={[w, cabH, d]}
        color={variant === 'retro-wood' ? color : mixHex(WOOD_HONEY, color, 0.2)}
        grad={grad3}
        ink={inkColor}
        edges
      />

      {variant === 'retro-wood' ? (
        <>
          {/* Retro dual doors */}
          {[-1, 1].map((sx) => (
            <ToonBox
              key={sx}
              pos={[sx * (w * 0.24), legH + cabH / 2, d / 2 + 0.008]}
              size={[w * 0.44, cabH - 0.06, 0.016]}
              color={tintHex(color, 0.14)}
              grad={grad3}
            />
          ))}
          {/* Cute corner trailing plant */}
          <group position={[w * 0.41, consoleH, 0.02]}>
            <mesh position={[0, 0.045, 0]} castShadow>
              <cylinderGeometry args={[0.045, 0.036, 0.09, 10]} />
              <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
            </mesh>
            <mesh position={[0, 0.11, 0]} castShadow>
              <dodecahedronGeometry args={[0.062, 0]} />
              <meshToonMaterial color={LEAF_MID} gradientMap={grad3} />
            </mesh>
          </group>
        </>
      ) : (
        <>
          {/* Open center media bay + slatted side doors */}
          <ToonBox
            pos={[0, legH + cabH / 2, d / 2 + 0.005]}
            size={[w * 0.34, cabH - 0.08, 0.02]}
            color="#353142"
            grad={grad3}
          />
          {[-1, 1].map((sx) => (
            <ToonBox
              key={sx}
              pos={[sx * (w * 0.33), legH + cabH / 2, d / 2 + 0.008]}
              size={[w * 0.28, cabH - 0.06, 0.016]}
              color={WOOD_OAK}
              grad={grad3}
            />
          ))}
          {/* Compact speaker next to TV */}
          <ToonBox
            pos={[w * 0.41, consoleH + 0.07, 0.02]}
            size={[0.1, 0.14, 0.1]}
            color={METAL_DARK}
            grad={grad3}
            ink={inkColor}
            edges
          />
        </>
      )}

      {/* Flatscreen TV facing +Z with anime twilight screen glow */}
      <group position={[variant === 'retro-wood' ? -w * 0.05 : -w * 0.04, consoleH, -d * 0.08]}>
        <ToonBox pos={[-tvW * 0.25, 0.025, 0]} size={[0.03, 0.05, 0.14]} color={METAL_DARK} grad={grad3} />
        <ToonBox pos={[tvW * 0.25, 0.025, 0]} size={[0.03, 0.05, 0.14]} color={METAL_DARK} grad={grad3} />
        <ToonBox
          pos={[0, 0.05 + tvH / 2, 0]}
          size={[tvW, tvH, 0.036]}
          color="#242331"
          grad={grad3}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[0, 0.05 + tvH / 2, 0.021]}
          size={[tvW - 0.045, tvH - 0.045, 0.005]}
          color={isNight ? '#5C5B9E' : '#6A83A8'}
          grad={grad3}
          emissive={isNight ? '#FF9466' : '#8EB5E0'}
          emissiveIntensity={isNight ? 0.78 : screenGlow * 0.4}
        />
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 12. DINING-TABLE ('cafe-set' | 'bistro-round')
// ---------------------------------------------------------------------------

function DiningTableMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3 } = ctx;
  const wood = mixHex(WOOD_HONEY, color, 0.22);

  if (variant === 'bistro-round') {
    const r = Math.min(w, d) / 2;
    return (
      <group>
        {/* Central pedestal base */}
        <mesh position={[0, 0.025, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[r * 0.45, r * 0.52, 0.05, 16]} />
          <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
          <Edges threshold={26} color={inkColor} scale={1.003} />
        </mesh>
        <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.055, 0.08, h - 0.06, 14]} />
          <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
        </mesh>
        {/* Rounded cafe tabletop */}
        <mesh position={[0, h - 0.022, 0]} scale={[w / (2 * r), 1, d / (2 * r)]} castShadow receiveShadow>
          <cylinderGeometry args={[r, r * 0.97, 0.044, 24]} />
          <meshToonMaterial color={wood} gradientMap={grad3} />
          <Edges threshold={24} color={inkColor} scale={1.003} />
        </mesh>
        {/* Ceramic centerpiece vase */}
        <mesh position={[0, h + 0.065, 0]} castShadow>
          <cylinderGeometry args={[0.032, 0.052, 0.13, 12]} />
          <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
        </mesh>
        <mesh position={[0, h + 0.16, 0]} castShadow>
          <sphereGeometry args={[0.052, 10, 8]} />
          <meshToonMaterial color={LEAF_LIGHT} gradientMap={grad3} />
        </mesh>
      </group>
    );
  }

  // Default: 'cafe-set'
  const legH = h - 0.044;
  return (
    <group>
      {(
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const
      ).map(([sx, sz], i) => (
        <mesh
          key={i}
          position={[sx * (w / 2 - 0.07), legH / 2, sz * (d / 2 - 0.07)]}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[0.028, 0.02, legH, 10]} />
          <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
        </mesh>
      ))}
      <ToonBox
        pos={[0, h - 0.075, 0]}
        size={[w - 0.14, 0.06, d - 0.14]}
        color={tintHex(wood, -0.1)}
        grad={grad3}
      />
      <ToonBox
        pos={[0, h - 0.022, 0]}
        size={[w, 0.044, d]}
        color={wood}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Woven placemats + centerpiece vase */}
      {[-1, 1].map((sz) => (
        <ToonBox
          key={sz}
          pos={[0, h + 0.004, sz * (d * 0.28)]}
          size={[Math.min(w * 0.42, 0.44), 0.006, 0.24]}
          color={LINEN_CREAM}
          grad={grad3}
        />
      ))}
      <mesh position={[0, h + 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.032, 0.048, 0.12, 12]} />
        <meshToonMaterial color="#D98B62" gradientMap={grad3} />
      </mesh>
      <mesh position={[0, h + 0.145, 0]} castShadow>
        <dodecahedronGeometry args={[0.052, 0]} />
        <meshToonMaterial color={LEAF_MID} gradientMap={grad3} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 13. FRIDGE ('retro-round' | 'modern-tall')
// ---------------------------------------------------------------------------

function FridgeMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;

  if (variant === 'modern-tall') {
    const splitY = h * 0.62;
    return (
      <group>
        <ToonBox
          pos={[0, h / 2, -0.015]}
          size={[w, h, d - 0.03]}
          color={tintHex(color, -0.05)}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Upper split French doors */}
        {[-1, 1].map((sx) => (
          <ToonBox
            key={sx}
            pos={[sx * (w * 0.245), splitY + (h - splitY) / 2, d / 2 - 0.01]}
            size={[w * 0.48, h - splitY - 0.03, 0.03]}
            color={tintHex(color, 0.06)}
            grad={grad3}
            ink={inkColor}
            edges
          />
        ))}
        {/* Lower freezer drawer */}
        <ToonBox
          pos={[0, splitY / 2, d / 2 - 0.01]}
          size={[w - 0.02, splitY - 0.03, 0.03]}
          color={tintHex(color, 0.04)}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Recessed vertical handle strip */}
        <ToonBox pos={[0, splitY + 0.2, d / 2 + 0.01]} size={[0.024, 0.34, 0.014]} color={METAL_DARK} grad={grad3} />
      </group>
    );
  }

  // Default: 'retro-round'
  const capH = 0.08;
  const bodyH = h - capH;
  const splitY = bodyH * 0.64;

  return (
    <group>
      {/* Main retro body */}
      <ToonBox
        pos={[0, bodyH / 2, 0]}
        size={[w, bodyH, d]}
        color={color}
        grad={grad4}
        ink={inkColor}
        edges
      />
      {/* Rounded retro top crown */}
      <ToonBox
        pos={[0, bodyH + capH / 2 - 0.01, 0]}
        size={[w - 0.04, capH, d - 0.04]}
        color={tintHex(color, 0.1)}
        grad={grad4}
        ink={inkColor}
        edges
      />
      {/* Upper & lower door seam */}
      <ToonBox pos={[0, splitY, d / 2 + 0.004]} size={[w - 0.02, 0.014, 0.01]} color={inkColor} grad={grad3} />
      {/* Chunky chrome horizontal retro handles */}
      <ToonBox pos={[-w * 0.26, splitY + 0.14, d / 2 + 0.028]} size={[0.18, 0.03, 0.032]} color="#EAEFF4" grad={grad3} ink={inkColor} edges />
      <ToonBox pos={[-w * 0.26, splitY - 0.14, d / 2 + 0.028]} size={[0.18, 0.03, 0.032]} color="#EAEFF4" grad={grad3} ink={inkColor} edges />
      {/* Cute pastel anime fridge magnets + sticky note */}
      <ToonBox pos={[w * 0.2, splitY + 0.28, d / 2 + 0.008]} size={[0.08, 0.09, 0.008]} color="#FFF5BA" grad={grad3} rot={[0, 0, 0.08]} />
      <ToonBox pos={[w * 0.24, splitY + 0.14, d / 2 + 0.01]} size={[0.04, 0.04, 0.01]} color="#E6735C" grad={grad3} />
      <ToonBox pos={[w * 0.14, splitY + 0.11, d / 2 + 0.01]} size={[0.038, 0.038, 0.01]} color="#68A387" grad={grad3} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 14. WASHER ('front-load' | 'top-load')
// ---------------------------------------------------------------------------

function WasherMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3 } = ctx;

  if (variant === 'top-load') {
    return (
      <group>
        <ToonBox pos={[0, h / 2, 0]} size={[w, h, d]} color={color} grad={grad3} ink={inkColor} edges />
        {/* Top lid panel */}
        <ToonBox
          pos={[0, h + 0.008, 0.04]}
          size={[w - 0.08, 0.016, d * 0.68]}
          color={tintHex(color, 0.22)}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Rear control ridge */}
        <ToonBox
          pos={[0, h + 0.045, -d / 2 + 0.07]}
          size={[w, 0.09, 0.13]}
          color={tintHex(color, -0.08)}
          grad={grad3}
          ink={inkColor}
          edges
        />
      </group>
    );
  }

  // Default: 'front-load'
  const drumR = Math.min(w, h) * 0.3;
  return (
    <group>
      <ToonBox pos={[0, h / 2, 0]} size={[w, h, d]} color={color} grad={grad3} ink={inkColor} edges />
      {/* Upper control strip & detergent drawer */}
      <ToonBox
        pos={[0, h - 0.09, d / 2 + 0.006]}
        size={[w - 0.04, 0.13, 0.014]}
        color={tintHex(color, 0.15)}
        grad={grad3}
      />
      <mesh position={[0, h - 0.09, d / 2 + 0.022]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.028, 0.028, 0.02, 12]} />
        <meshToonMaterial color={METAL_DARK} gradientMap={grad3} />
      </mesh>
      {/* Circular bezel & dark tinted porthole drum on +Z */}
      <mesh position={[0, h * 0.44, d / 2 + 0.015]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[drumR, drumR, 0.032, 20]} />
        <meshToonMaterial color="#D4DAE3" gradientMap={grad3} />
        <Edges threshold={25} color={inkColor} scale={1.004} />
      </mesh>
      <mesh position={[0, h * 0.44, d / 2 + 0.033]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[drumR * 0.76, drumR * 0.76, 0.01, 18]} />
        <meshToonMaterial color="#374359" gradientMap={grad3} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 15. PLANT ('monstera-pot' | 'fiddle-tree' | 'bonsai-stand')
// ---------------------------------------------------------------------------

function PlantMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;
  const radius = Math.min(w, d) / 2;

  if (variant === 'fiddle-tree') {
    const potH = Math.min(h * 0.3, 0.32);
    const potR = Math.min(radius * 0.8, 0.18);
    return (
      <group>
        {/* Ceramic planter */}
        <mesh position={[0, potH / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[potR, potR * 0.78, potH, 14]} />
          <meshToonMaterial color={mixHex('#E8DEC8', color, 0.35)} gradientMap={grad3} />
          <Edges threshold={26} color={inkColor} scale={1.004} />
        </mesh>
        {/* Woody trunk */}
        <mesh position={[0, potH + (h - potH) * 0.38, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.034, (h - potH) * 0.72, 8]} />
          <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
        </mesh>
        {/* Multi-tiered anime foliage canopy */}
        {(
          [
            [0, h * 0.84, 0, radius * 0.78, LEAF_MID],
            [-radius * 0.42, h * 0.72, radius * 0.25, radius * 0.56, LEAF_DARK],
            [radius * 0.4, h * 0.75, -radius * 0.22, radius * 0.58, LEAF_LIGHT],
            [radius * 0.18, h * 0.64, radius * 0.38, radius * 0.5, LEAF_MID],
            [-radius * 0.22, h * 0.66, -radius * 0.36, radius * 0.52, LEAF_DARK],
          ] as const
        ).map(([fx, fy, fz, fr, fcol], i) => (
          <mesh key={i} position={[fx, fy, fz]} castShadow receiveShadow>
            <dodecahedronGeometry args={[Math.max(0.08, fr), 1]} />
            <meshToonMaterial color={fcol} gradientMap={grad4} />
          </mesh>
        ))}
      </group>
    );
  }

  if (variant === 'bonsai-stand') {
    const standH = Math.min(h * 0.44, 0.45);
    const bowlH = 0.1;
    const bowlY = standH + bowlH / 2;
    return (
      <group>
        {/* 4-legged wooden Japanese plant stand */}
        {(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ] as const
        ).map(([sx, sz], i) => (
          <ToonBox
            key={i}
            pos={[sx * (radius * 0.68), standH / 2, sz * (radius * 0.68)]}
            size={[0.028, standH, 0.028]}
            color={WOOD_WALNUT}
            grad={grad3}
          />
        ))}
        <ToonBox
          pos={[0, standH - 0.015, 0]}
          size={[radius * 1.65, 0.03, radius * 1.65]}
          color={WOOD_HONEY}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Shallow glazed ceramic bonsai bowl */}
        <mesh position={[0, bowlY, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[radius * 0.78, radius * 0.64, bowlH, 14]} />
          <meshToonMaterial color="#465D6E" gradientMap={grad3} />
          <Edges threshold={26} color={inkColor} scale={1.004} />
        </mesh>
        {/* Sinuous trunk */}
        <mesh position={[-0.03, bowlY + 0.14, 0]} rotation={[0, 0, -0.35]} castShadow>
          <cylinderGeometry args={[0.02, 0.034, 0.24, 8]} />
          <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
        </mesh>
        {/* 3 sculpted cloud foliage pads */}
        {(
          [
            [-0.06, bowlY + 0.28, 0, radius * 0.62, LEAF_DARK],
            [0.09, bowlY + 0.23, 0.04, radius * 0.5, LEAF_MID],
            [0.01, bowlY + 0.36, -0.02, radius * 0.46, LEAF_LIGHT],
          ] as const
        ).map(([bx, by, bz, br, bcol], i) => (
          <mesh key={i} position={[bx, by, bz]} scale={[1.25, 0.52, 1.15]} castShadow>
            <sphereGeometry args={[Math.max(0.07, br), 10, 8]} />
            <meshToonMaterial color={bcol} gradientMap={grad4} />
          </mesh>
        ))}
      </group>
    );
  }

  // Default: 'monstera-pot'
  const potH = Math.min(h * 0.34, 0.3);
  const potR = Math.min(radius * 0.76, 0.18);
  const leafCount = 7;

  return (
    <group>
      {/* Terracotta pot + rim + soil */}
      <mesh position={[0, potH / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[potR, potR * 0.72, potH, 14]} />
        <meshToonMaterial color="#C87552" gradientMap={grad3} />
        <Edges threshold={26} color={inkColor} scale={1.004} />
      </mesh>
      <mesh position={[0, potH - 0.022, 0]} castShadow>
        <cylinderGeometry args={[potR * 1.08, potR * 1.05, 0.045, 14]} />
        <meshToonMaterial color="#D48461" gradientMap={grad3} />
      </mesh>
      <mesh position={[0, potH - 0.01, 0]}>
        <cylinderGeometry args={[potR * 0.92, potR * 0.92, 0.015, 12]} />
        <meshToonMaterial color="#4A382E" gradientMap={grad3} />
      </mesh>

      {/* Radiating layered cel-shaded monstera leaves */}
      {Array.from({ length: leafCount }).map((_, idx) => {
        const angle = (idx / leafCount) * Math.PI * 2 + 0.3;
        const reach = radius * (0.48 + (idx % 3) * 0.18);
        const ly = potH + (h - potH) * (0.42 + (idx % 3) * 0.22);
        const leafColor = idx % 3 === 0 ? LEAF_DARK : idx % 3 === 1 ? LEAF_MID : LEAF_LIGHT;
        return (
          <group key={idx} rotation={[0, angle, 0]}>
            {/* Stem */}
            <mesh position={[0, potH + (ly - potH) * 0.5, reach * 0.45]} rotation={[0.45, 0, 0]} castShadow>
              <cylinderGeometry args={[0.008, 0.012, ly - potH + 0.06, 6]} />
              <meshToonMaterial color={LEAF_DARK} gradientMap={grad3} />
            </mesh>
            {/* Broad sculpted anime leaf */}
            <mesh
              position={[0, ly, reach * 0.82]}
              rotation={[0.55 + (idx % 2) * 0.2, 0, 0]}
              scale={[1.05, 0.14, 1.35]}
              castShadow
              receiveShadow
            >
              <sphereGeometry args={[Math.max(0.08, radius * 0.42), 10, 8]} />
              <meshToonMaterial color={leafColor} gradientMap={grad4} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

// ---------------------------------------------------------------------------
// 16. RUG ('woven-border' | 'round-fluffy' | 'checkered-retro')
// ---------------------------------------------------------------------------

function RugMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, color, variant, inkColor, grad3 } = ctx;
  const rugH = 0.012;

  const wovenTex = useMemo(
    () => (variant === 'woven-border' || (variant !== 'round-fluffy' && variant !== 'checkered-retro')
      ? getWovenRugTexture(color)
      : null),
    [variant, color]
  );

  const checkeredTex = useMemo(
    () => (variant === 'checkered-retro'
      ? getCheckeredRugTexture(color, tintHex(color, 0.58))
      : null),
    [variant, color]
  );

  if (variant === 'round-fluffy') {
    const r = Math.min(w, d) / 2;
    return (
      <group>
        <mesh
          position={[0, rugH / 2 + 0.002, 0]}
          scale={[w / (2 * r), 1, d / (2 * r)]}
          receiveShadow
        >
          <cylinderGeometry args={[r, r * 1.01, rugH, 28]} />
          <meshToonMaterial color={color} gradientMap={grad3} />
          <Edges threshold={30} color={inkColor} scale={1.002} />
        </mesh>
        <mesh
          position={[0, rugH + 0.003, 0]}
          scale={[w / (2 * r), 1, d / (2 * r)]}
          receiveShadow
        >
          <cylinderGeometry args={[r * 0.78, r * 0.78, 0.003, 24]} />
          <meshToonMaterial color={tintHex(color, 0.16)} gradientMap={grad3} />
        </mesh>
      </group>
    );
  }

  if (variant === 'checkered-retro') {
    return (
      <mesh position={[0, rugH / 2 + 0.002, 0]} receiveShadow>
        <boxGeometry args={[w, rugH, d]} />
        <meshToonMaterial map={checkeredTex ?? undefined} color="#FFFFFF" gradientMap={grad3} />
        <Edges threshold={25} color={inkColor} scale={1.002} />
      </mesh>
    );
  }

  // Default: 'woven-border' with soft fringes
  return (
    <group>
      <mesh position={[0, rugH / 2 + 0.002, 0]} receiveShadow>
        <boxGeometry args={[w, rugH, d - 0.06]} />
        <meshToonMaterial map={wovenTex ?? undefined} color="#FFFFFF" gradientMap={grad3} />
        <Edges threshold={25} color={inkColor} scale={1.002} />
      </mesh>
      {/* Cream fringe strips along -Z and +Z edges */}
      {[-1, 1].map((sz) => (
        <mesh key={sz} position={[0, 0.005, sz * (d / 2 - 0.015)]} receiveShadow>
          <boxGeometry args={[w - 0.04, 0.006, 0.03]} />
          <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
        </mesh>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// 17. VANITY ('arched-mirror' | 'round-mirror')
// ---------------------------------------------------------------------------

function VanityMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, lampGlow } = ctx;
  const tableH = Math.min(h * 0.62, 0.75);
  const topT = 0.036;
  const legH = tableH - topT - 0.08;
  const mirrorBaseY = tableH;
  const mirrorSpan = Math.max(0.36, h - tableH);
  const wood = mixHex(WOOD_BIRCH, color, 0.35);

  return (
    <group>
      {/* Slender vanity legs */}
      {(
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const
      ).map(([sx, sz], i) => (
        <mesh
          key={i}
          position={[sx * (w / 2 - 0.05), (legH + 0.08) / 2, sz * (d / 2 - 0.05)]}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[0.018, 0.012, legH + 0.08, 8]} />
          <meshToonMaterial color={WOOD_OAK} gradientMap={grad3} />
        </mesh>
      ))}
      {/* Drawer apron & tabletop */}
      <ToonBox
        pos={[0, tableH - topT - 0.045, 0]}
        size={[w - 0.04, 0.09, d - 0.04]}
        color={wood}
        grad={grad3}
        ink={inkColor}
        edges
      />
      <ToonBox
        pos={[0, tableH - topT / 2, 0]}
        size={[w, topT, d]}
        color={tintHex(wood, 0.12)}
        grad={grad3}
        ink={inkColor}
        edges
      />

      {variant === 'round-mirror' ? (
        <group position={[0, mirrorBaseY, -d / 2 + 0.06]}>
          <ToonBox pos={[0, 0.08, 0]} size={[0.05, 0.16, 0.03]} color={METAL_BRASS} grad={grad3} />
          {/* Halo-glowing circular vanity mirror */}
          <mesh position={[0, mirrorSpan * 0.56, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[mirrorSpan * 0.44, mirrorSpan * 0.44, 0.026, 22]} />
            <meshToonMaterial
              color={METAL_BRASS}
              gradientMap={grad3}
              emissive="#FFD394"
              emissiveIntensity={lampGlow * 0.9}
            />
            <Edges threshold={26} color={inkColor} scale={1.004} />
          </mesh>
          <mesh position={[0, mirrorSpan * 0.56, 0.016]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[mirrorSpan * 0.38, mirrorSpan * 0.38, 0.006, 20]} />
            <meshToonMaterial color="#E2F1FA" gradientMap={grad3} />
          </mesh>
          {/* Jewelry tray */}
          <mesh position={[w * 0.28, 0.012, d * 0.34]} castShadow>
            <cylinderGeometry args={[0.065, 0.055, 0.02, 14]} />
            <meshToonMaterial color="#F2D7CE" gradientMap={grad3} />
          </mesh>
        </group>
      ) : (
        <group position={[0, mirrorBaseY, -d / 2 + 0.05]}>
          {/* Arched vanity mirror */}
          <ToonBox
            pos={[0, mirrorSpan * 0.38, 0]}
            size={[Math.min(w * 0.52, 0.46), mirrorSpan * 0.72, 0.028]}
            color={METAL_BRASS}
            grad={grad3}
            emissive="#FFD59E"
            emissiveIntensity={lampGlow * 0.85}
            ink={inkColor}
            edges
          />
          <mesh position={[0, mirrorSpan * 0.72, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry
              args={[Math.min(w * 0.26, 0.23), Math.min(w * 0.26, 0.23), 0.028, 18, 1, false, 0, Math.PI]}
            />
            <meshToonMaterial
              color={METAL_BRASS}
              gradientMap={grad3}
              emissive="#FFD59E"
              emissiveIntensity={lampGlow * 0.85}
            />
          </mesh>
          <ToonBox
            pos={[0, mirrorSpan * 0.42, 0.016]}
            size={[Math.min(w * 0.44, 0.38), mirrorSpan * 0.68, 0.006]}
            color="#E2F1FA"
            grad={grad3}
          />
          {/* Small pastel perfume bottles */}
          <mesh position={[-w * 0.3, 0.045, d * 0.36]} castShadow>
            <cylinderGeometry args={[0.022, 0.024, 0.075, 10]} />
            <meshToonMaterial color="#F3C4CE" gradientMap={grad3} />
          </mesh>
          <mesh position={[-w * 0.22, 0.035, d * 0.4]} castShadow>
            <cylinderGeometry args={[0.018, 0.02, 0.055, 10]} />
            <meshToonMaterial color="#D5E3C8" gradientMap={grad3} />
          </mesh>
        </group>
      )}
    </group>
  );
}

// ---------------------------------------------------------------------------
// 18. ARMCHAIR ('plush-cloud' | 'wood-cafe')
// ---------------------------------------------------------------------------

function ArmchairMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;

  if (variant === 'wood-cafe') {
    const legH = 0.22;
    return (
      <group>
        {/* Angled mid-century wooden frame */}
        {[-1, 1].map((sx) => (
          <group key={sx} position={[sx * (w / 2 - 0.035), 0, 0]}>
            <ToonBox pos={[0, legH + 0.14, d * 0.34]} size={[0.042, legH + 0.28, 0.045]} color={WOOD_HONEY} grad={grad3} />
            <ToonBox pos={[0, legH + 0.12, -d * 0.34]} size={[0.042, legH + 0.24, 0.045]} color={WOOD_HONEY} grad={grad3} />
            <ToonBox pos={[0, legH + 0.3, 0]} size={[0.05, 0.042, d * 0.84]} color={WOOD_HONEY} grad={grad3} ink={inkColor} edges />
          </group>
        ))}
        {/* Thick cushioned seat & angled backrest */}
        <ToonBox
          pos={[0, legH + 0.1, 0.04]}
          size={[w - 0.12, 0.14, d * 0.78]}
          color={color}
          grad={grad4}
          rot={[0.06, 0, 0]}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[0, legH + 0.36, -d * 0.28]}
          size={[w - 0.14, h - legH - 0.18, 0.14]}
          color={tintHex(color, -0.06)}
          grad={grad4}
          rot={[-0.22, 0, 0]}
          ink={inkColor}
          edges
        />
      </group>
    );
  }

  // Default: 'plush-cloud'
  const armW = Math.min(0.18, w * 0.22);
  return (
    <group>
      {(
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const
      ).map(([sx, sz], i) => (
        <mesh key={i} position={[sx * (w / 2 - 0.1), 0.04, sz * (d / 2 - 0.1)]} castShadow>
          <cylinderGeometry args={[0.035, 0.026, 0.08, 10]} />
          <meshToonMaterial color={WOOD_HONEY} gradientMap={grad3} />
        </mesh>
      ))}
      {/* Deep cozy base */}
      <ToonBox pos={[0, 0.08 + 0.11, 0]} size={[w - 0.04, 0.22, d - 0.04]} color={tintHex(color, -0.08)} grad={grad4} ink={inkColor} edges />
      {[-1, 1].map((sx) => (
        <ToonBox
          key={sx}
          pos={[sx * (w / 2 - armW / 2), 0.08 + 0.24, 0]}
          size={[armW, 0.46, d - 0.04]}
          color={color}
          grad={grad4}
          ink={inkColor}
          edges
        />
      ))}
      <ToonBox
        pos={[0, 0.33, 0.05]}
        size={[w - armW * 2 - 0.02, 0.16, d * 0.72]}
        color={tintHex(color, 0.1)}
        grad={grad4}
        ink={inkColor}
        edges
      />
      <ToonBox
        pos={[0, 0.4 + (h - 0.4) / 2, -d / 2 + 0.15]}
        size={[w - armW * 2 - 0.02, h - 0.36, 0.2]}
        color={color}
        grad={grad4}
        rot={[-0.12, 0, 0]}
        ink={inkColor}
        edges
      />
      {/* Cozy lumbar pillow */}
      <ToonBox
        pos={[0, 0.5, -d * 0.14]}
        size={[w * 0.42, 0.22, 0.1]}
        color={LINEN_CREAM}
        grad={grad4}
        rot={[-0.18, 0, 0.06]}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 19. CUSTOM ('minimal-box' | 'wood-crate')
// ---------------------------------------------------------------------------

function CustomBlockMesh({ ctx }: { ctx: MeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3 } = ctx;

  if (variant === 'wood-crate') {
    const wood = mixHex(WOOD_OAK, color, 0.22);
    const postT = Math.min(0.045, Math.min(w, d) * 0.14);
    return (
      <group>
        {/* Bottom & inner shelf */}
        <ToonBox pos={[0, 0.025, 0]} size={[w, 0.04, d]} color={wood} grad={grad3} ink={inkColor} edges />
        <ToonBox pos={[0, h * 0.5, 0]} size={[w - postT, 0.03, d - postT]} color={tintHex(wood, 0.08)} grad={grad3} />
        <ToonBox pos={[0, h - 0.02, 0]} size={[w, 0.04, d]} color={wood} grad={grad3} ink={inkColor} edges />
        {/* 4 corner posts */}
        {(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ] as const
        ).map(([sx, sz], i) => (
          <ToonBox
            key={i}
            pos={[sx * (w / 2 - postT / 2), h / 2, sz * (d / 2 - postT / 2)]}
            size={[postT, h, postT]}
            color={WOOD_HONEY}
            grad={grad3}
            ink={inkColor}
            edges
          />
        ))}
        {/* Horizontal side slats */}
        {[0.25, 0.72].map((t, i) => (
          <group key={i}>
            <ToonBox pos={[-w / 2 + 0.014, h * t, 0]} size={[0.022, h * 0.14, d - postT]} color={tintHex(wood, -0.06)} grad={grad3} />
            <ToonBox pos={[w / 2 - 0.014, h * t, 0]} size={[0.022, h * 0.14, d - postT]} color={tintHex(wood, -0.06)} grad={grad3} />
            <ToonBox pos={[0, h * t, -d / 2 + 0.014]} size={[w - postT, h * 0.14, 0.022]} color={tintHex(wood, -0.06)} grad={grad3} />
          </group>
        ))}
      </group>
    );
  }

  // Default: 'minimal-box'
  const plinthH = Math.min(0.05, h * 0.12);
  return (
    <group>
      <ToonBox
        pos={[0, plinthH / 2, 0]}
        size={[w * 0.92, plinthH, d * 0.92]}
        color={tintHex(color, -0.2)}
        grad={grad3}
      />
      <ToonBox
        pos={[0, plinthH + (h - plinthH) / 2, 0]}
        size={[w, h - plinthH, d]}
        color={color}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Subtle front (+Z) indicator accent bar */}
      <ToonBox
        pos={[0, h * 0.78, d / 2 + 0.008]}
        size={[Math.min(w * 0.34, 0.24), 0.028, 0.014]}
        color={tintHex(color, -0.28)}
        grad={grad3}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Main AnimeFurnitureMesh Component
// ---------------------------------------------------------------------------

function AnimeFurnitureMeshInner({
  item,
  svgKind,
  lightingMood,
  isSelected,
  issueSeverity,
}: AnimeFurnitureMeshProps) {
  const grad3 = useMemo(() => getToonGradientMap(3), []);
  const grad4 = useMemo(() => getToonGradientMap(4), []);

  if (item.customModelId) {
    return (
      <CustomGlbMesh
        item={item}
        svgKind={svgKind}
        lightingMood={lightingMood}
        isSelected={isSelected}
        issueSeverity={issueSeverity}
      />
    );
  }

  const w = Math.max(0.08, item.width / 100);
  const d = Math.max(0.08, item.depth / 100);
  const h = Math.max(0.02, (item.height ?? getDefaultHeightForSvgKind(svgKind)) / 100);
  const inkColor = resolveOutlineColor(lightingMood, isSelected, issueSeverity);
  const lampGlow = lightingMood === 'night' ? 1.0 : lightingMood === 'afternoon' ? 0.18 : 0;
  const screenGlow = lightingMood === 'night' ? 0.85 : lightingMood === 'afternoon' ? 0.22 : 0.08;

  const ctx: MeshContext = {
    w,
    d,
    h,
    color: item.color || '#D8CFC4',
    variant: item.styleVariant ?? '',
    lightingMood,
    inkColor,
    grad3,
    grad4,
    lampGlow,
    screenGlow,
  };

  switch (svgKind) {
    case 'bed':
      return <BedMesh ctx={ctx} />;
    case 'nightstand':
      return <NightstandMesh ctx={ctx} />;
    case 'wardrobe-hinged':
      return <WardrobeHingedMesh ctx={ctx} />;
    case 'wardrobe-sliding':
      return <WardrobeSlidingMesh ctx={ctx} />;
    case 'bookshelf':
      return <BookshelfMesh ctx={ctx} />;
    case 'shoe-cabinet':
      return <ShoeCabinetMesh ctx={ctx} />;
    case 'desk':
      return <DeskMesh ctx={ctx} />;
    case 'desk-side-drawer':
      return <DeskSideDrawerMesh ctx={ctx} />;
    case 'chair':
      return <ChairMesh ctx={ctx} />;
    case 'sofa':
      return <SofaMesh ctx={ctx} />;
    case 'coffee-table':
      return <CoffeeTableMesh ctx={ctx} />;
    case 'tv-stand':
      return <TvStandMesh ctx={ctx} />;
    case 'dining-table':
      return <DiningTableMesh ctx={ctx} />;
    case 'fridge':
      return <FridgeMesh ctx={ctx} />;
    case 'washer':
      return <WasherMesh ctx={ctx} />;
    case 'plant':
      return <PlantMesh ctx={ctx} />;
    case 'rug':
      return <RugMesh ctx={ctx} />;
    case 'vanity':
      return <VanityMesh ctx={ctx} />;
    case 'armchair':
      return <ArmchairMesh ctx={ctx} />;
    case 'custom':
      return <CustomBlockMesh ctx={ctx} />;
    default: {
      const tabletopMesh = renderTabletopMesh(svgKind, ctx);
      if (tabletopMesh) return tabletopMesh;
      const decorMesh = renderDecorFurnitureMesh(svgKind, ctx);
      if (decorMesh) return decorMesh;
      const wallMesh = renderWallMountedMesh(svgKind, ctx);
      if (wallMesh) return wallMesh;
      return <CustomBlockMesh ctx={ctx} />;
    }
  }
}

function areFurnitureMeshPropsEqual(
  prev: AnimeFurnitureMeshProps,
  next: AnimeFurnitureMeshProps,
): boolean {
  return (
    prev.svgKind === next.svgKind &&
    prev.lightingMood === next.lightingMood &&
    prev.isSelected === next.isSelected &&
    prev.issueSeverity === next.issueSeverity &&
    prev.item.width === next.item.width &&
    prev.item.depth === next.item.depth &&
    prev.item.height === next.item.height &&
    prev.item.color === next.item.color &&
    prev.item.styleVariant === next.item.styleVariant &&
    prev.item.customModelId === next.item.customModelId &&
    prev.item.customModelName === next.item.customModelName &&
    prev.item.label === next.item.label
  );
}

export const AnimeFurnitureMesh = memo(
  AnimeFurnitureMeshInner,
  areFurnitureMeshPropsEqual,
);
