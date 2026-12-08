'use client';

import type { ReactNode } from 'react';
import * as THREE from 'three';
import { Edges } from '@react-three/drei';
import { mixHex, tintHex } from './toonMaterials';
import {
  BOOK_COLORS,
  LEAF_DARK,
  LEAF_LIGHT,
  LEAF_MID,
  LINEN_CREAM,
  METAL_BRASS,
  METAL_DARK,
  TERRACOTTA,
  ToonBox,
  WOOD_BIRCH,
  WOOD_HONEY,
  WOOD_OAK,
  WOOD_WALNUT,
  type FurnitureMeshContext,
} from './toonPrimitives';

export type WallMountedMeshContext = FurnitureMeshContext;

// Shared glowing anime sunset screen for wall-mounted TVs
function WallTvSunsetScreen({
  width,
  height,
  zOffset,
  isNight,
  screenGlow,
  grad3,
}: {
  width: number;
  height: number;
  zOffset: number;
  isNight: boolean;
  screenGlow: number;
  grad3: THREE.DataTexture;
}) {
  const skyColor = isNight ? '#5C54A8' : '#7BAAD8';
  const skyEmissive = isNight ? '#7E6EF5' : '#A9D4FF';
  const horizonColor = isNight ? '#FF8F6B' : '#FFAD7D';
  const horizonEmissive = isNight ? '#FF784F' : '#FF9E66';
  const groundColor = isNight ? '#2B294A' : '#4E5C82';
  const glow = Math.max(0.14, screenGlow);

  return (
    <group position={[0, 0, zOffset]}>
      {/* Upper sky band */}
      <ToonBox
        pos={[0, height * 0.16, 0]}
        size={[width, height * 0.68, 0.004]}
        color={skyColor}
        grad={grad3}
        emissive={skyEmissive}
        emissiveIntensity={glow * 0.95}
        castShadow={false}
        receiveShadow={false}
      />
      {/* Sunset horizon glow strip */}
      <ToonBox
        pos={[0, -height * 0.12, 0.002]}
        size={[width * 0.98, height * 0.28, 0.003]}
        color={horizonColor}
        grad={grad3}
        emissive={horizonEmissive}
        emissiveIntensity={glow * 1.2}
        castShadow={false}
        receiveShadow={false}
      />
      {/* Warm setting sun disc */}
      <mesh position={[width * 0.18, -height * 0.03, 0.005]}>
        <circleGeometry args={[Math.min(width, height) * 0.14, 16]} />
        <meshToonMaterial
          color="#FFE4A3"
          gradientMap={grad3}
          emissive="#FFD17A"
          emissiveIntensity={glow * 1.45}
        />
      </mesh>
      {/* Distant silhouette ridge */}
      <ToonBox
        pos={[0, -height * 0.36, 0.003]}
        size={[width, height * 0.26, 0.003]}
        color={groundColor}
        grad={grad3}
        emissive={isNight ? '#393266' : '#586A96'}
        emissiveIntensity={glow * 0.35}
        castShadow={false}
        receiveShadow={false}
      />
      {/* Soft pastel cloud wisps */}
      <ToonBox
        pos={[-width * 0.22, height * 0.24, 0.004]}
        size={[width * 0.24, height * 0.075, 0.002]}
        color="#FFF5E6"
        grad={grad3}
        emissive="#FFE8CE"
        emissiveIntensity={glow * 0.55}
        castShadow={false}
        receiveShadow={false}
      />
      <ToonBox
        pos={[width * 0.24, height * 0.16, 0.004]}
        size={[width * 0.18, height * 0.06, 0.002]}
        color="#FFEAD4"
        grad={grad3}
        emissive="#FFDDBB"
        emissiveIntensity={glow * 0.5}
        castShadow={false}
        receiveShadow={false}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 1. WALL-ART ('framed-landscape' | 'triptych-prints' | 'cork-board')
// ---------------------------------------------------------------------------

function WallArtMesh({ ctx }: { ctx: WallMountedMeshContext }) {
  const { w, d, h, color, variant, lightingMood, inkColor, grad3, grad4 } = ctx;
  const isNight = lightingMood === 'night';
  const backZ = -d / 2;
  const frameD = Math.min(Math.max(d * 0.82, 0.022), 0.04);
  const frameZ = backZ + frameD / 2;
  const woodFrame = mixHex(WOOD_HONEY, color, 0.42);

  if (variant === 'triptych-prints') {
    const gap = Math.min(w * 0.055, 0.045);
    const panelW = Math.max(0.08, (w - gap * 2) / 3);
    const rail = Math.min(0.016, panelW * 0.09);
    const artW = panelW - rail * 2.4;
    const artH = h - rail * 2.4;
    const artZ = backZ + frameD + 0.002;

    const posters = [
      { sky: '#8EB8DF', mid: '#F6B89E', sun: '#FFF0C2', hill: LEAF_MID },
      { sky: '#6E9AC4', mid: '#A8D2DF', sun: '#FFF8E3', hill: '#4E6B8A' },
      { sky: '#D99BA8', mid: '#F4C59B', sun: '#FFE7A8', hill: '#6D5B7B' },
    ] as const;

    return (
      <group>
        {posters.map((p, idx) => {
          const px = (idx - 1) * (panelW + gap);
          return (
            <group key={idx} position={[px, h / 2, 0]}>
              {/* Slim wooden poster frame */}
              <ToonBox
                pos={[0, 0, frameZ]}
                size={[panelW, h, frameD]}
                color={woodFrame}
                grad={grad3}
                ink={inkColor}
                edges
              />
              {/* Cream mat border */}
              <ToonBox
                pos={[0, 0, artZ - 0.001]}
                size={[panelW - rail * 1.4, h - rail * 1.4, 0.003]}
                color={LINEN_CREAM}
                grad={grad3}
                castShadow={false}
              />
              {/* Upper sky band */}
              <ToonBox
                pos={[0, artH * 0.16, artZ + 0.001]}
                size={[artW, artH * 0.64, 0.003]}
                color={p.sky}
                grad={grad3}
                castShadow={false}
              />
              {/* Mid pastel band */}
              <ToonBox
                pos={[0, -artH * 0.12, artZ + 0.002]}
                size={[artW, artH * 0.28, 0.003]}
                color={p.mid}
                grad={grad3}
                castShadow={false}
              />
              {/* Sun or moon accent */}
              <mesh position={[idx === 1 ? -artW * 0.16 : artW * 0.14, artH * 0.16, artZ + 0.005]}>
                <circleGeometry args={[Math.min(artW, artH) * 0.16, 14]} />
                <meshToonMaterial color={p.sun} gradientMap={grad3} />
              </mesh>
              {/* Foreground hill band */}
              <ToonBox
                pos={[0, -artH * 0.34, artZ + 0.003]}
                size={[artW, artH * 0.3, 0.003]}
                color={p.hill}
                grad={grad3}
                castShadow={false}
              />
            </group>
          );
        })}
      </group>
    );
  }

  if (variant === 'cork-board') {
    const rail = Math.min(0.026, Math.min(w, h) * 0.065);
    const corkColor = mixHex('#C89869', color, 0.25);
    const innerW = w - rail * 2;
    const innerH = h - rail * 2;
    const surfaceZ = backZ + frameD * 0.72;

    const notes = [
      { x: -0.28, y: 0.18, nw: 0.22, nh: 0.28, col: '#FFF2B8', rot: 0.08, pin: TERRACOTTA },
      { x: 0.02, y: 0.15, nw: 0.24, nh: 0.32, col: '#FFFDF7', rot: -0.06, pin: '#5D8AA8', photo: '#7CA8D6' },
      { x: 0.29, y: 0.16, nw: 0.2, nh: 0.24, col: '#F6CFD4', rot: 0.05, pin: LEAF_MID },
      { x: -0.22, y: -0.18, nw: 0.24, nh: 0.26, col: '#D9EAD3', rot: -0.07, pin: METAL_BRASS },
      { x: 0.16, y: -0.18, nw: 0.28, nh: 0.24, col: '#FCE2C4', rot: 0.04, pin: TERRACOTTA },
    ];

    return (
      <group position={[0, h / 2, 0]}>
        {/* Cork backing board */}
        <ToonBox
          pos={[0, 0, backZ + frameD * 0.36]}
          size={[w - 0.006, h - 0.006, frameD * 0.7]}
          color={corkColor}
          grad={grad4}
          ink={inkColor}
          edges
        />
        {/* 4 raised oak perimeter frame rails */}
        <ToonBox pos={[0, h / 2 - rail / 2, frameZ]} size={[w, rail, frameD]} color={WOOD_OAK} grad={grad3} ink={inkColor} edges />
        <ToonBox pos={[0, -h / 2 + rail / 2, frameZ]} size={[w, rail, frameD]} color={WOOD_OAK} grad={grad3} ink={inkColor} edges />
        <ToonBox pos={[-w / 2 + rail / 2, 0, frameZ]} size={[rail, innerH, frameD]} color={WOOD_OAK} grad={grad3} ink={inkColor} edges />
        <ToonBox pos={[w / 2 - rail / 2, 0, frameZ]} size={[rail, innerH, frameD]} color={WOOD_OAK} grad={grad3} ink={inkColor} edges />

        {/* Pinned pastel notes & polaroid */}
        {notes.map((n, idx) => {
          const nw = Math.min(innerW * n.nw, 0.16);
          const nh = Math.min(innerH * n.nh, 0.15);
          return (
            <group key={idx} position={[innerW * n.x, innerH * n.y, surfaceZ + 0.004]} rotation={[0, 0, n.rot]}>
              <ToonBox
                pos={[0, 0, 0]}
                size={[nw, nh, 0.004]}
                color={n.col}
                grad={grad3}
                castShadow={false}
              />
              {n.photo && (
                <ToonBox
                  pos={[0, nh * 0.08, 0.003]}
                  size={[nw * 0.78, nh * 0.62, 0.002]}
                  color={n.photo}
                  grad={grad3}
                  castShadow={false}
                />
              )}
              {/* Push-pin head */}
              <mesh position={[0, nh * 0.38, 0.007]}>
                <sphereGeometry args={[0.007, 8, 6]} />
                <meshToonMaterial color={n.pin} gradientMap={grad3} />
              </mesh>
            </group>
          );
        })}
      </group>
    );
  }

  // Default: 'framed-landscape'
  const rail = Math.min(0.03, Math.min(w, h) * 0.075);
  const innerW = w - rail * 2;
  const innerH = h - rail * 2;
  const artW = innerW * 0.86;
  const artH = innerH * 0.84;
  const artZ = backZ + frameD * 0.65;

  return (
    <group position={[0, h / 2, 0]}>
      {/* Solid frame backing */}
      <ToonBox
        pos={[0, 0, backZ + frameD * 0.32]}
        size={[w - 0.006, h - 0.006, frameD * 0.62]}
        color={LINEN_CREAM}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Raised warm wood molding rails */}
      <ToonBox pos={[0, h / 2 - rail / 2, frameZ]} size={[w, rail, frameD]} color={woodFrame} grad={grad3} ink={inkColor} edges />
      <ToonBox pos={[0, -h / 2 + rail / 2, frameZ]} size={[w, rail, frameD]} color={woodFrame} grad={grad3} ink={inkColor} edges />
      <ToonBox pos={[-w / 2 + rail / 2, 0, frameZ]} size={[rail, innerH, frameD]} color={woodFrame} grad={grad3} ink={inkColor} edges />
      <ToonBox pos={[w / 2 - rail / 2, 0, frameZ]} size={[rail, innerH, frameD]} color={woodFrame} grad={grad3} ink={inkColor} edges />

      {/* Layered pastel sunset / mountain / cloud anime bands */}
      <ToonBox
        pos={[0, artH * 0.2, artZ]}
        size={[artW, artH * 0.6, 0.003]}
        color={isNight ? '#6E72B3' : '#89B6E0'}
        grad={grad3}
        castShadow={false}
      />
      <ToonBox
        pos={[0, -artH * 0.06, artZ + 0.002]}
        size={[artW, artH * 0.26, 0.003]}
        color="#F6B089"
        grad={grad3}
        castShadow={false}
      />
      <ToonBox
        pos={[0, -artH * 0.2, artZ + 0.003]}
        size={[artW, artH * 0.14, 0.003]}
        color="#FFE2A8"
        grad={grad3}
        castShadow={false}
      />
      {/* Warm setting sun */}
      <mesh position={[artW * 0.18, artH * 0.08, artZ + 0.006]}>
        <circleGeometry args={[Math.min(artW, artH) * 0.14, 16]} />
        <meshToonMaterial
          color="#FFF1C2"
          gradientMap={grad3}
          emissive="#FFD480"
          emissiveIntensity={isNight ? 0.25 : 0.08}
        />
      </mesh>
      {/* Fluffy anime clouds */}
      <ToonBox pos={[-artW * 0.22, artH * 0.26, artZ + 0.005]} size={[artW * 0.26, artH * 0.09, 0.003]} color="#FFF9F0" grad={grad3} castShadow={false} />
      <ToonBox pos={[-artW * 0.16, artH * 0.31, artZ + 0.005]} size={[artW * 0.15, artH * 0.07, 0.003]} color="#FFF9F0" grad={grad3} castShadow={false} />
      <ToonBox pos={[artW * 0.24, artH * 0.28, artZ + 0.005]} size={[artW * 0.18, artH * 0.07, 0.003]} color="#FFECD6" grad={grad3} castShadow={false} />

      {/* Distant mountain & rolling sage hills */}
      <ToonBox
        pos={[-artW * 0.18, -artH * 0.27, artZ + 0.005]}
        size={[artW * 0.56, artH * 0.22, 0.003]}
        color="#6E739E"
        grad={grad3}
        rot={[0, 0, 0.08]}
        castShadow={false}
      />
      <ToonBox
        pos={[artW * 0.14, -artH * 0.34, artZ + 0.007]}
        size={[artW * 0.68, artH * 0.22, 0.003]}
        color={LEAF_MID}
        grad={grad3}
        rot={[0, 0, -0.06]}
        castShadow={false}
      />
      <ToonBox
        pos={[0, -artH * 0.42, artZ + 0.008]}
        size={[artW, artH * 0.16, 0.003]}
        color={LEAF_DARK}
        grad={grad3}
        castShadow={false}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 2. WALL-SHELF ('floating-oak' | 'bracket-books' | 'display-cube')
// ---------------------------------------------------------------------------

function WallShelfMesh({ ctx }: { ctx: WallMountedMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;
  const backZ = -d / 2;
  const wood = mixHex(WOOD_OAK, color, 0.38);

  if (variant === 'bracket-books') {
    const plankH = Math.min(0.028, h * 0.13);
    const shelfD = d * 0.94;
    const plankY = h * 0.32;
    const topY = plankY + plankH / 2;
    const bracketH = Math.max(0.05, plankY - plankH / 2 - 0.008);
    const bookH = Math.min(h - topY - 0.012, 0.15);

    return (
      <group>
        {/* Wood shelf plank */}
        <ToonBox
          pos={[0, plankY, backZ + shelfD / 2]}
          size={[w, plankH, shelfD]}
          color={wood}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Twin metal L-brackets underneath */}
        {([-1, 1] as const).map((sx) => (
          <group key={sx} position={[sx * (w * 0.34), 0, 0]}>
            {/* Vertical wall strap */}
            <ToonBox
              pos={[0, plankY - plankH / 2 - bracketH / 2, backZ + 0.01]}
              size={[0.022, bracketH, 0.014]}
              color={METAL_DARK}
              grad={grad3}
              ink={inkColor}
              edges
            />
            {/* Horizontal under-shelf arm */}
            <ToonBox
              pos={[0, plankY - plankH / 2 - 0.01, backZ + shelfD * 0.44]}
              size={[0.022, 0.016, shelfD * 0.82]}
              color={METAL_DARK}
              grad={grad3}
              ink={inkColor}
              edges
            />
            {/* Small brass bolt detail */}
            <mesh position={[0, plankY - plankH / 2 - bracketH * 0.72, backZ + 0.019]}>
              <sphereGeometry args={[0.006, 8, 6]} />
              <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
            </mesh>
          </group>
        ))}

        {/* Row of books + tilted book on left */}
        {[0, 1, 2, 3].map((i) => {
          const bw = Math.min(0.026, w * 0.045);
          const bh = bookH * (0.82 + (i % 3) * 0.08);
          return (
            <ToonBox
              key={i}
              pos={[-w * 0.34 + i * (bw + 0.004), topY + bh / 2, backZ + shelfD * 0.5]}
              size={[bw, bh, shelfD * 0.66]}
              color={BOOK_COLORS[i % BOOK_COLORS.length]!}
              grad={grad3}
              ink={inkColor}
              edges
            />
          );
        })}
        {/* Leaning book */}
        <ToonBox
          pos={[-w * 0.34 + 4 * Math.min(0.03, w * 0.05) + 0.024, topY + bookH * 0.43, backZ + shelfD * 0.5]}
          size={[Math.min(0.026, w * 0.045), bookH * 0.88, shelfD * 0.64]}
          color={BOOK_COLORS[4]}
          grad={grad3}
          rot={[0, 0, -0.24]}
          ink={inkColor}
          edges
        />

        {/* Small cozy ceramic mug on right */}
        <group position={[w * 0.28, topY, backZ + shelfD * 0.54]}>
          <mesh position={[0, 0.038, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.032, 0.029, 0.076, 14]} />
            <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
            <Edges threshold={26} color={inkColor} scale={1.004} />
          </mesh>
          <mesh position={[0.034, 0.038, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
            <torusGeometry args={[0.019, 0.0055, 6, 12, Math.PI]} />
            <meshToonMaterial color={TERRACOTTA} gradientMap={grad3} />
          </mesh>
        </group>
      </group>
    );
  }

  if (variant === 'display-cube') {
    const t = Math.min(0.024, h * 0.11);
    const shelfD = d * 0.94;
    const zMid = backZ + shelfD / 2;
    const innerH = h - t * 2;
    const divX = -w * 0.06;

    return (
      <group>
        {/* Recessed birch back panel */}
        <ToonBox
          pos={[0, h / 2, backZ + 0.008]}
          size={[w - t, innerH, 0.012]}
          color={WOOD_BIRCH}
          grad={grad3}
          castShadow={false}
        />
        {/* Outer shadow-box frame */}
        <ToonBox pos={[0, h - t / 2, zMid]} size={[w, t, shelfD]} color={wood} grad={grad3} ink={inkColor} edges />
        <ToonBox pos={[0, t / 2, zMid]} size={[w, t, shelfD]} color={wood} grad={grad3} ink={inkColor} edges />
        <ToonBox pos={[-w / 2 + t / 2, h / 2, zMid]} size={[t, innerH, shelfD]} color={wood} grad={grad3} ink={inkColor} edges />
        <ToonBox pos={[w / 2 - t / 2, h / 2, zMid]} size={[t, innerH, shelfD]} color={wood} grad={grad3} ink={inkColor} edges />
        {/* Inner vertical cubby divider */}
        <ToonBox pos={[divX, h / 2, zMid]} size={[t * 0.85, innerH, shelfD * 0.92]} color={tintHex(wood, -0.06)} grad={grad3} ink={inkColor} edges />

        {/* Left cubby: stacked horizontal books + small terracotta vase */}
        <ToonBox
          pos={[-w * 0.28, t + 0.016, zMid]}
          size={[Math.min(w * 0.28, 0.18), 0.03, shelfD * 0.65]}
          color={BOOK_COLORS[1]}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[-w * 0.27, t + 0.044, zMid + 0.005]}
          size={[Math.min(w * 0.24, 0.15), 0.026, shelfD * 0.58]}
          color={BOOK_COLORS[2]}
          grad={grad3}
        />
        <mesh position={[-w * 0.28, t + 0.095, zMid]} castShadow>
          <cylinderGeometry args={[0.018, 0.028, 0.075, 12]} />
          <meshToonMaterial color={TERRACOTTA} gradientMap={grad3} />
          <Edges threshold={26} color={inkColor} scale={1.004} />
        </mesh>

        {/* Right cubby: tiny potted plant + mini framed print */}
        <group position={[w * 0.24, t, zMid + 0.01]}>
          <mesh position={[0, 0.03, 0]} castShadow>
            <cylinderGeometry args={[0.034, 0.025, 0.06, 12]} />
            <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
            <Edges threshold={26} color={inkColor} scale={1.004} />
          </mesh>
          <mesh position={[0, 0.076, 0]} castShadow>
            <dodecahedronGeometry args={[0.044, 1]} />
            <meshToonMaterial color={LEAF_LIGHT} gradientMap={grad4} />
          </mesh>
          <mesh position={[-0.022, 0.066, 0.015]} castShadow>
            <dodecahedronGeometry args={[0.028, 0]} />
            <meshToonMaterial color={LEAF_MID} gradientMap={grad4} />
          </mesh>
        </group>
        <ToonBox
          pos={[w * 0.08, t + Math.min(innerH * 0.34, 0.065), backZ + shelfD * 0.26]}
          size={[Math.min(w * 0.12, 0.085), Math.min(innerH * 0.65, 0.12), 0.012]}
          color={WOOD_WALNUT}
          grad={grad3}
          rot={[-0.14, 0.18, 0]}
        />
      </group>
    );
  }

  // Default: 'floating-oak'
  const plankH = Math.min(0.044, h * 0.2);
  const shelfD = d * 0.94;
  const topY = plankH;
  const maxBookH = Math.min(h - topY - 0.015, 0.175);

  return (
    <group>
      {/* Thick floating oak ledge */}
      <ToonBox
        pos={[0, plankH / 2, backZ + shelfD / 2]}
        size={[w, plankH, shelfD]}
        color={wood}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Subtle top sunlit bevel highlight */}
      <ToonBox
        pos={[0, plankH + 0.001, backZ + shelfD * 0.5]}
        size={[w - 0.01, 0.002, shelfD - 0.01]}
        color={tintHex(wood, 0.12)}
        grad={grad3}
        castShadow={false}
      />

      {/* Miniature colorful books on left/center */}
      {[0, 1, 2, 3, 4].map((i) => {
        const bw = Math.min(0.026, w * 0.042);
        const bh = maxBookH * (0.76 + ((i * 7) % 4) * 0.075);
        return (
          <ToonBox
            key={i}
            pos={[-w * 0.34 + i * (bw + 0.005), topY + bh / 2, backZ + shelfD * 0.48]}
            size={[bw, bh, shelfD * 0.64]}
            color={BOOK_COLORS[i % BOOK_COLORS.length]!}
            grad={grad3}
            ink={inkColor}
            edges
          />
        );
      })}

      {/* Small brass decor orb on center-right */}
      <ToonBox
        pos={[w * 0.06, topY + 0.014, backZ + shelfD * 0.52]}
        size={[Math.min(0.14, w * 0.18), 0.026, shelfD * 0.58]}
        color={BOOK_COLORS[5]}
        grad={grad3}
      />
      <mesh position={[w * 0.06, topY + 0.048, backZ + shelfD * 0.52]} castShadow>
        <sphereGeometry args={[0.024, 12, 10]} />
        <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
      </mesh>

      {/* Tiny potted plant on right */}
      <group position={[w * 0.31, topY, backZ + shelfD * 0.52]}>
        <mesh position={[0, 0.036, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.042, 0.03, 0.072, 14]} />
          <meshToonMaterial color={TERRACOTTA} gradientMap={grad3} />
          <Edges threshold={26} color={inkColor} scale={1.004} />
        </mesh>
        <mesh position={[0, 0.095, 0]} castShadow>
          <dodecahedronGeometry args={[0.052, 1]} />
          <meshToonMaterial color={LEAF_MID} gradientMap={grad4} />
        </mesh>
        <mesh position={[0.028, 0.085, 0.015]} castShadow>
          <dodecahedronGeometry args={[0.034, 0]} />
          <meshToonMaterial color={LEAF_LIGHT} gradientMap={grad4} />
        </mesh>
        <mesh position={[-0.026, 0.08, -0.01]} castShadow>
          <dodecahedronGeometry args={[0.032, 0]} />
          <meshToonMaterial color={LEAF_DARK} gradientMap={grad4} />
        </mesh>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 3. WALL-TV ('slim-cinema' | 'ambient-backlight')
// ---------------------------------------------------------------------------

function WallTvMesh({ ctx }: { ctx: WallMountedMeshContext }) {
  const { w, d, h, color, variant, lightingMood, inkColor, grad3, lampGlow, screenGlow } = ctx;
  const isNight = lightingMood === 'night';
  const backZ = -d / 2;
  const bezel = mixHex(METAL_DARK, color, 0.28);
  const bodyD = Math.min(d * 0.42, 0.03);
  const mountD = Math.max(0.014, d - bodyD - 0.01);
  const bodyZ = backZ + mountD + bodyD / 2;
  const framePad = Math.min(0.022, Math.min(w, h) * 0.04);

  return (
    <group position={[0, h / 2, 0]}>
      {/* Wall-mount steel VESA bracket */}
      <ToonBox
        pos={[0, 0, backZ + 0.008]}
        size={[w * 0.42, h * 0.34, 0.014]}
        color={tintHex(METAL_DARK, -0.1)}
        grad={grad3}
      />
      {([-1, 1] as const).map((sx) => (
        <ToonBox
          key={sx}
          pos={[sx * (w * 0.14), 0, backZ + mountD / 2]}
          size={[0.028, h * 0.28, mountD]}
          color={METAL_DARK}
          grad={grad3}
        />
      ))}

      {/* Ambient bias-light emissive glow plate for 'ambient-backlight' */}
      {variant === 'ambient-backlight' && (
        <ToonBox
          pos={[0, 0, backZ + mountD * 0.72]}
          size={[w + 0.045, h + 0.045, 0.008]}
          color="#FFB470"
          grad={grad3}
          emissive="#FF8C42"
          emissiveIntensity={isNight ? Math.max(0.6, lampGlow * 1.55) : Math.max(0.12, lampGlow * 0.35)}
          transparent
          opacity={isNight ? 0.88 : 0.45}
          castShadow={false}
          receiveShadow={false}
        />
      )}

      {/* Ultra-slim TV housing & bezel */}
      <ToonBox
        pos={[0, 0, bodyZ]}
        size={[w, h, bodyD]}
        color={bezel}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Subtle chin accent bar */}
      <ToonBox
        pos={[0, -h / 2 + 0.009, bodyZ + bodyD / 2 + 0.001]}
        size={[w - 0.012, 0.014, 0.003]}
        color={tintHex(bezel, 0.14)}
        grad={grad3}
        castShadow={false}
      />
      {/* Tiny power LED dot */}
      <ToonBox
        pos={[w * 0.42, -h / 2 + 0.009, bodyZ + bodyD / 2 + 0.003]}
        size={[0.014, 0.005, 0.003]}
        color={isNight ? '#FFE08A' : '#8CF0C4'}
        grad={grad3}
        emissive={isNight ? '#FFB94D' : '#4FE3A4'}
        emissiveIntensity={isNight ? 1.2 : 0.45}
        castShadow={false}
      />

      {/* Glowing anime sunset screen */}
      <WallTvSunsetScreen
        width={w - framePad * 2}
        height={h - framePad * 2.2}
        zOffset={bodyZ + bodyD / 2 + 0.002}
        isNight={isNight}
        screenGlow={screenGlow}
        grad3={grad3}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 4. WALL-AC ('modern-inverter' | 'compact-matte')
// ---------------------------------------------------------------------------

function WallAcMesh({ ctx }: { ctx: WallMountedMeshContext }) {
  const { w, d, h, color, variant, lightingMood, inkColor, grad3, grad4 } = ctx;
  const isNight = lightingMood === 'night';
  const backZ = -d / 2;

  if (variant === 'compact-matte') {
    const bodyColor = mixHex(LINEN_CREAM, color, 0.42);
    const bodyH = h * 0.88;
    const bodyD = d * 0.88;
    const zMid = backZ + bodyD / 2;

    return (
      <group position={[0, h / 2, 0]}>
        {/* Compact matte housing */}
        <ToonBox
          pos={[0, 0, zMid]}
          size={[w, bodyH, bodyD]}
          color={bodyColor}
          grad={grad4}
          ink={inkColor}
          edges
        />
        {/* Top intake louver grille accent */}
        <ToonBox
          pos={[0, bodyH / 2 + 0.002, zMid - bodyD * 0.08]}
          size={[w * 0.88, 0.006, bodyD * 0.44]}
          color="#3A3D4C"
          grad={grad3}
          castShadow={false}
        />
        {[-0.14, 0, 0.14].map((fz, i) => (
          <ToonBox
            key={i}
            pos={[0, bodyH / 2 + 0.006, zMid - bodyD * 0.08 + fz * bodyD]}
            size={[w * 0.86, 0.004, 0.008]}
            color={tintHex(bodyColor, -0.08)}
            grad={grad3}
            castShadow={false}
          />
        ))}
        {/* Minimal front louver slot */}
        <ToonBox
          pos={[0, -bodyH * 0.28, backZ + bodyD + 0.001]}
          size={[w * 0.88, bodyH * 0.22, 0.008]}
          color="#2B2E3C"
          grad={grad3}
          castShadow={false}
        />
        {/* Deflector blade */}
        <ToonBox
          pos={[0, -bodyH * 0.32, backZ + bodyD + 0.01]}
          size={[w * 0.84, 0.012, 0.022]}
          color={tintHex(bodyColor, 0.05)}
          grad={grad3}
          rot={[0.35, 0, 0]}
        />
        {/* Soft mint power LED */}
        <ToonBox
          pos={[w * 0.38, bodyH * 0.14, backZ + bodyD + 0.002]}
          size={[0.022, 0.007, 0.004]}
          color="#7BF2C8"
          grad={grad3}
          emissive="#4CE8B5"
          emissiveIntensity={isNight ? 1.35 : 0.6}
          castShadow={false}
        />
      </group>
    );
  }

  // Default: 'modern-inverter'
  const bodyColor = mixHex(LINEN_CREAM, color, 0.28);
  const bodyD = d * 0.92;
  const zMid = backZ + bodyD / 2;

  return (
    <group position={[0, h / 2, 0]}>
      {/* Main rounded-look split AC chassis */}
      <ToonBox
        pos={[0, 0.005, zMid - 0.008]}
        size={[w, h * 0.92, bodyD - 0.016]}
        color={bodyColor}
        grad={grad4}
        ink={inkColor}
        edges
      />
      {/* Sculpted curved-look front fascia */}
      <ToonBox
        pos={[0, h * 0.08, backZ + bodyD - 0.012]}
        size={[w * 0.98, h * 0.66, 0.024]}
        color={tintHex(bodyColor, 0.06)}
        grad={grad4}
        ink={inkColor}
        edges
      />
      {/* Subtle horizontal front accent line */}
      <ToonBox
        pos={[0, h * 0.02, backZ + bodyD + 0.001]}
        size={[w * 0.96, 0.006, 0.003]}
        color={tintHex(bodyColor, -0.14)}
        grad={grad3}
        castShadow={false}
      />
      {/* Dark horizontal air-vent louver slot along lower front */}
      <ToonBox
        pos={[0, -h * 0.3, backZ + bodyD - 0.01]}
        size={[w * 0.9, h * 0.22, 0.026]}
        color="#2A2D3B"
        grad={grad3}
        castShadow={false}
      />
      {/* Angled white airflow louver flap */}
      <ToonBox
        pos={[0, -h * 0.34, backZ + bodyD + 0.004]}
        size={[w * 0.86, 0.014, 0.026]}
        color={tintHex(bodyColor, 0.08)}
        grad={grad3}
        rot={[0.42, 0, 0]}
        ink={inkColor}
        edges
      />
      {/* Tiny glowing green/cyan power LED dot */}
      <mesh position={[w * 0.39, h * 0.16, backZ + bodyD + 0.003]}>
        <circleGeometry args={[0.008, 12]} />
        <meshToonMaterial
          color="#5CF2B8"
          gradientMap={grad3}
          emissive="#32E8A2"
          emissiveIntensity={isNight ? 1.5 : 0.7}
        />
      </mesh>
      {/* Subtle soft-cyan display bar */}
      <ToonBox
        pos={[w * 0.31, h * 0.16, backZ + bodyD + 0.002]}
        size={[0.042, 0.012, 0.003]}
        color="#C2F5EA"
        grad={grad3}
        emissive="#7EE8D4"
        emissiveIntensity={isNight ? 0.95 : 0.35}
        castShadow={false}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 5. WALL-CLOCK ('round-wood-clock' | 'arch-wall-mirror' | 'minimal-clock')
// ---------------------------------------------------------------------------

function WallClockMesh({ ctx }: { ctx: WallMountedMeshContext }) {
  const { w, d, h, color, variant, lightingMood, inkColor, grad3, screenGlow } = ctx;
  const isNight = lightingMood === 'night';
  const backZ = -d / 2;

  if (variant === 'arch-wall-mirror') {
    const wood = mixHex(WOOD_OAK, color, 0.38);
    const frameD = Math.min(Math.max(d * 0.8, 0.024), 0.042);
    const frameZ = backZ + frameD / 2;
    const archR = Math.min(w * 0.48, h * 0.48);
    const rectW = archR * 2;
    const rectH = Math.max(h * 0.25, h - archR);
    const rimT = Math.min(0.028, archR * 0.15);
    const glassArchR = archR - rimT;
    const glassColor = isNight ? '#A4BED8' : '#DCEEF8';
    const glassEmissive = isNight ? '#7FA6CC' : '#EAF6FD';
    const glassZ = backZ + frameD + 0.001;
    const shineW = Math.min(rectW * 0.65, 0.24);

    return (
      <group>
        {/* Lower rectangular wood frame */}
        <ToonBox
          pos={[0, rectH / 2, frameZ]}
          size={[rectW, rectH, frameD]}
          color={wood}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Semicircular arched top wood backing */}
        <mesh position={[0, rectH, frameZ]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[archR, archR, frameD, 22, 1, false, Math.PI / 2, Math.PI]} />
          <meshToonMaterial color={wood} gradientMap={grad3} />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        {/* Lower rectangular pale sky mirror glass */}
        <ToonBox
          pos={[0, rectH / 2 + rimT * 0.5, glassZ]}
          size={[rectW - rimT * 2, rectH - rimT, 0.006]}
          color={glassColor}
          grad={grad3}
          emissive={glassEmissive}
          emissiveIntensity={0.14 + screenGlow * 0.24}
          castShadow={false}
        />
        {/* Semicircular top mirror glass */}
        <mesh position={[0, rectH, glassZ]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[glassArchR, glassArchR, 0.006, 20, 1, false, Math.PI / 2, Math.PI]} />
          <meshToonMaterial
            color={glassColor}
            gradientMap={grad3}
            emissive={glassEmissive}
            emissiveIntensity={0.14 + screenGlow * 0.24}
          />
        </mesh>
        {/* Diagonal crisp white anime glass highlight stripes */}
        <mesh position={[-rectW * 0.08, rectH * 0.85, glassZ + 0.005]} rotation={[0, 0, -0.52]}>
          <planeGeometry args={[shineW, 0.028]} />
          <meshBasicMaterial color="#FFFFFF" transparent opacity={isNight ? 0.36 : 0.65} />
        </mesh>
        <mesh position={[rectW * 0.05, rectH * 0.56, glassZ + 0.005]} rotation={[0, 0, -0.52]}>
          <planeGeometry args={[shineW * 0.72, 0.014]} />
          <meshBasicMaterial color="#FFFFFF" transparent opacity={isNight ? 0.28 : 0.52} />
        </mesh>
      </group>
    );
  }

  if (variant === 'minimal-clock') {
    const size = Math.min(w, h) * 0.94;
    const bodyD = Math.min(Math.max(d * 0.82, 0.026), 0.044);
    const frameZ = backZ + bodyD / 2;
    const faceZ = backZ + bodyD + 0.002;
    const wood = mixHex(WOOD_WALNUT, color, 0.35);
    const tickOffset = size * 0.36;

    return (
      <group position={[0, h / 2, 0]}>
        {/* Modern square wood-rimmed body */}
        <ToonBox
          pos={[0, 0, frameZ]}
          size={[size, size, bodyD]}
          color={wood}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Clean cream dial face */}
        <ToonBox
          pos={[0, 0, faceZ]}
          size={[size * 0.86, size * 0.86, 0.004]}
          color={LINEN_CREAM}
          grad={grad3}
          castShadow={false}
        />
        {/* 12 / 3 / 6 / 9 ticks */}
        <ToonBox pos={[0, tickOffset, faceZ + 0.003]} size={[0.01, size * 0.08, 0.003]} color={inkColor} grad={grad3} castShadow={false} />
        <ToonBox pos={[0, -tickOffset, faceZ + 0.003]} size={[0.01, size * 0.08, 0.003]} color={inkColor} grad={grad3} castShadow={false} />
        <ToonBox pos={[tickOffset, 0, faceZ + 0.003]} size={[size * 0.08, 0.01, 0.003]} color={inkColor} grad={grad3} castShadow={false} />
        <ToonBox pos={[-tickOffset, 0, faceZ + 0.003]} size={[size * 0.08, 0.01, 0.003]} color={inkColor} grad={grad3} castShadow={false} />

        {/* Hour hand */}
        <group position={[0, 0, faceZ + 0.005]} rotation={[0, 0, 0.85]}>
          <ToonBox pos={[0, size * 0.11, 0]} size={[0.012, size * 0.24, 0.004]} color={inkColor} grad={grad3} castShadow={false} />
        </group>
        {/* Minute hand */}
        <group position={[0, 0, faceZ + 0.007]} rotation={[0, 0, -0.7]}>
          <ToonBox pos={[0, size * 0.16, 0]} size={[0.008, size * 0.34, 0.003]} color={inkColor} grad={grad3} castShadow={false} />
        </group>
        {/* Coral second hand accent */}
        <group position={[0, 0, faceZ + 0.009]} rotation={[0, 0, 2.5]}>
          <ToonBox pos={[0, size * 0.15, 0]} size={[0.004, size * 0.32, 0.002]} color={TERRACOTTA} grad={grad3} castShadow={false} />
        </group>
        {/* Brass center pin */}
        <mesh position={[0, 0, faceZ + 0.01]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 0.008, 12]} />
          <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
        </mesh>
      </group>
    );
  }

  // Default: 'round-wood-clock'
  const r = Math.min(w, h) * 0.48;
  const bodyD = Math.min(Math.max(d * 0.84, 0.026), 0.045);
  const wood = mixHex(WOOD_HONEY, color, 0.38);
  const faceZ = backZ + bodyD + 0.002;
  const tickR = r * 0.74;

  return (
    <group position={[0, h / 2, 0]}>
      {/* Circular wooden clock body facing +Z */}
      <mesh position={[0, 0, backZ + bodyD / 2]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r, bodyD, 24]} />
        <meshToonMaterial color={wood} gradientMap={grad3} />
        <Edges threshold={26} color={inkColor} scale={1.003} />
      </mesh>
      {/* Cream clock face */}
      <mesh position={[0, 0, faceZ]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[r * 0.86, r * 0.86, 0.004, 24]} />
        <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
      </mesh>
      {/* 12 / 3 / 6 / 9 dark ink ticks */}
      <ToonBox pos={[0, tickR, faceZ + 0.003]} size={[0.011, r * 0.16, 0.003]} color={inkColor} grad={grad3} castShadow={false} />
      <ToonBox pos={[0, -tickR, faceZ + 0.003]} size={[0.011, r * 0.16, 0.003]} color={inkColor} grad={grad3} castShadow={false} />
      <ToonBox pos={[tickR, 0, faceZ + 0.003]} size={[r * 0.16, 0.011, 0.003]} color={inkColor} grad={grad3} castShadow={false} />
      <ToonBox pos={[-tickR, 0, faceZ + 0.003]} size={[r * 0.16, 0.011, 0.003]} color={inkColor} grad={grad3} castShadow={false} />

      {/* Dark ink hour & minute hands */}
      <group position={[0, 0, faceZ + 0.005]} rotation={[0, 0, 0.95]}>
        <ToonBox pos={[0, r * 0.24, 0]} size={[0.013, r * 0.48, 0.004]} color={inkColor} grad={grad3} castShadow={false} />
      </group>
      <group position={[0, 0, faceZ + 0.007]} rotation={[0, 0, -0.58]}>
        <ToonBox pos={[0, r * 0.34, 0]} size={[0.009, r * 0.68, 0.003]} color={inkColor} grad={grad3} castShadow={false} />
      </group>
      {/* Brass center hub */}
      <mesh position={[0, 0, faceZ + 0.009]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.014, 0.014, 0.008, 12]} />
        <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 6. WALL-PEGBOARD ('grid-organizer' | 'wood-slat-board')
// ---------------------------------------------------------------------------

function WallPegboardMesh({ ctx }: { ctx: WallMountedMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;
  const backZ = -d / 2;

  if (variant === 'wood-slat-board') {
    const feltD = 0.01;
    const slatD = 0.014;
    const slatCount = 8;
    const gap = w * 0.025;
    const slatW = (w - gap * (slatCount + 1)) / slatCount;
    const wood = mixHex(WOOD_OAK, color, 0.32);
    const ledgeD = Math.max(0.036, d - feltD - slatD);
    const ledgeZ = backZ + feltD + slatD + ledgeD / 2;

    return (
      <group position={[0, h / 2, 0]}>
        {/* Dark acoustic felt backing */}
        <ToonBox
          pos={[0, 0, backZ + feltD / 2]}
          size={[w, h, feltD]}
          color="#383644"
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Vertical warm oak slats */}
        {Array.from({ length: slatCount }).map((_, idx) => {
          const sx = -w / 2 + gap + slatW / 2 + idx * (slatW + gap);
          const tone = idx % 2 === 0 ? wood : tintHex(wood, 0.06);
          return (
            <ToonBox
              key={idx}
              pos={[sx, 0, backZ + feltD + slatD / 2]}
              size={[slatW, h - 0.01, slatD]}
              color={tone}
              grad={grad3}
              ink={inkColor}
              edges
            />
          );
        })}

        {/* Upper-left display ledge + tiny succulent */}
        <ToonBox
          pos={[-w * 0.2, h * 0.14, ledgeZ]}
          size={[w * 0.42, 0.018, ledgeD]}
          color={WOOD_WALNUT}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <group position={[-w * 0.24, h * 0.14 + 0.009, ledgeZ]}>
          <mesh position={[0, 0.024, 0]} castShadow>
            <cylinderGeometry args={[0.024, 0.018, 0.048, 10]} />
            <meshToonMaterial color={TERRACOTTA} gradientMap={grad3} />
          </mesh>
          <mesh position={[0, 0.058, 0]} castShadow>
            <dodecahedronGeometry args={[0.032, 0]} />
            <meshToonMaterial color={LEAF_LIGHT} gradientMap={grad4} />
          </mesh>
        </group>

        {/* Lower-right display ledge + postcard & mini cup */}
        <ToonBox
          pos={[w * 0.18, -h * 0.22, ledgeZ]}
          size={[w * 0.44, 0.018, ledgeD]}
          color={WOOD_WALNUT}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[w * 0.12, -h * 0.22 + 0.055, ledgeZ - ledgeD * 0.14]}
          size={[0.075, 0.095, 0.006]}
          color={LINEN_CREAM}
          grad={grad3}
          rot={[-0.1, 0, 0.05]}
          castShadow={false}
        />
        <mesh position={[w * 0.28, -h * 0.22 + 0.034, ledgeZ]} castShadow>
          <cylinderGeometry args={[0.022, 0.02, 0.052, 10]} />
          <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
        </mesh>
      </group>
    );
  }

  // Default: 'grid-organizer'
  const boardD = 0.016;
  const boardZ = backZ + 0.008 + boardD / 2;
  const frontZ = backZ + 0.008 + boardD;
  const boardColor = mixHex(LINEN_CREAM, color, 0.4);
  const cols = 6;
  const rows = 4;

  return (
    <group position={[0, h / 2, 0]}>
      {/* Perforated pegboard panel */}
      <ToonBox
        pos={[0, 0, boardZ]}
        size={[w, h, boardD]}
        color={boardColor}
        grad={grad4}
        ink={inkColor}
        edges
      />
      {/* Subtle grid of peg-hole slots */}
      {Array.from({ length: rows }).map((_, rIdx) =>
        Array.from({ length: cols }).map((__, cIdx) => {
          const px = ((cIdx + 0.5) / cols - 0.5) * (w * 0.84);
          const py = ((rIdx + 0.5) / rows - 0.5) * (h * 0.78);
          return (
            <ToonBox
              key={`${rIdx}-${cIdx}`}
              pos={[px, py, frontZ + 0.001]}
              size={[0.008, 0.018, 0.002]}
              color={tintHex(boardColor, -0.32)}
              grad={grad3}
              castShadow={false}
            />
          );
        })
      )}

      {/* Lower-left mounted organizer cup + colorful pens */}
      <group position={[-w * 0.24, -h * 0.2, frontZ + 0.02]}>
        <ToonBox
          pos={[0, 0, 0]}
          size={[Math.min(w * 0.22, 0.12), Math.min(h * 0.2, 0.095), 0.038]}
          color={WOOD_BIRCH}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <ToonBox pos={[-0.022, 0.055, 0]} size={[0.008, 0.07, 0.008]} color={TERRACOTTA} grad={grad3} rot={[0, 0, 0.14]} />
        <ToonBox pos={[0.012, 0.06, 0]} size={[0.008, 0.08, 0.008]} color="#5D8AA8" grad={grad3} rot={[0, 0, -0.1]} />
      </group>

      {/* Upper-left clipped pastel memo card */}
      <group position={[-w * 0.22, h * 0.2, frontZ + 0.006]} rotation={[0, 0, -0.05]}>
        <ToonBox pos={[0, 0, 0]} size={[Math.min(w * 0.22, 0.13), Math.min(h * 0.24, 0.12), 0.004]} color="#FFF2B8" grad={grad3} castShadow={false} />
        <ToonBox pos={[0, Math.min(h * 0.12, 0.06), 0.006]} size={[0.024, 0.016, 0.01]} color={METAL_BRASS} grad={grad3} />
      </group>

      {/* Upper-right hanging headphones on brass peg */}
      <group position={[w * 0.24, h * 0.12, frontZ + 0.022]}>
        {/* Peg */}
        <mesh position={[0, 0.048, -0.008]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.026, 8]} />
          <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
        </mesh>
        {/* Headband arch */}
        <mesh position={[0, -0.008, 0]} castShadow>
          <torusGeometry args={[0.056, 0.009, 8, 16, Math.PI]} />
          <meshToonMaterial color={METAL_DARK} gradientMap={grad3} />
        </mesh>
        {/* Left & right earcups */}
        {([-1, 1] as const).map((sx) => (
          <mesh key={sx} position={[sx * 0.056, -0.022, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.026, 0.026, 0.022, 12]} />
            <meshToonMaterial color={TERRACOTTA} gradientMap={grad3} />
            <Edges threshold={26} color={inkColor} scale={1.004} />
          </mesh>
        ))}
      </group>

      {/* Lower-right mini peg shelf with small notebook */}
      <ToonBox
        pos={[w * 0.2, -h * 0.24, frontZ + 0.018]}
        size={[Math.min(w * 0.28, 0.18), 0.014, 0.036]}
        color={WOOD_HONEY}
        grad={grad3}
        ink={inkColor}
        edges
      />
      <ToonBox
        pos={[w * 0.2, -h * 0.24 + 0.044, frontZ + 0.016]}
        size={[Math.min(w * 0.16, 0.09), 0.074, 0.012]}
        color={LEAF_MID}
        grad={grad3}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Dispatcher for all 6 wall-mounted svgKinds
// ---------------------------------------------------------------------------

export function renderWallMountedMesh(
  svgKind: string,
  ctx: WallMountedMeshContext
): ReactNode | null {
  switch (svgKind) {
    case 'wall-art':
      return <WallArtMesh ctx={ctx} />;
    case 'wall-shelf':
      return <WallShelfMesh ctx={ctx} />;
    case 'wall-tv':
      return <WallTvMesh ctx={ctx} />;
    case 'wall-ac':
      return <WallAcMesh ctx={ctx} />;
    case 'wall-clock':
      return <WallClockMesh ctx={ctx} />;
    case 'wall-pegboard':
      return <WallPegboardMesh ctx={ctx} />;
    default:
      return null;
  }
}
