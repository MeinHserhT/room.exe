'use client';

import type { ReactNode } from 'react';
import * as THREE from 'three';
import { Edges } from '@react-three/drei';
import type { LightingMood } from '@/lib/geometry/types';
import { mixHex, tintHex } from './toonMaterials';

export interface TabletopMeshContext {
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

const WOOD_HONEY = '#C99663';
const WOOD_OAK = '#D6AB7A';
const WOOD_WALNUT = '#7A553E';
const LINEN_CREAM = '#F7F1E5';
const METAL_DARK = '#3B3A49';
const METAL_BRASS = '#D5A960';
const METAL_SILVER = '#D4DAE3';
const TERRACOTTA = '#C87552';
const LEAF_DARK = '#3C6E47';
const LEAF_MID = '#4E8557';
const LEAF_LIGHT = '#69A06B';
const BOOK_COLORS = ['#C25438', '#4F778C', '#D8A24A', '#5E8565', '#E8DAC2', '#7E648F'] as const;

interface ToonBoxProps {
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

function ToonBox({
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

// Shared glowing anime sunset screen face for monitors and laptops
function AnimeSunsetScreen({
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
  const sunColor = '#FFE4A3';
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
      <mesh position={[width * 0.16, -height * 0.04, 0.005]}>
        <circleGeometry args={[Math.min(width, height) * 0.14, 14]} />
        <meshToonMaterial
          color={sunColor}
          gradientMap={grad3}
          emissive="#FFD17A"
          emissiveIntensity={glow * 1.45}
        />
      </mesh>
      {/* Distant silhouette treeline / city ridge */}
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
      {/* Subtle taskbar strip */}
      <ToonBox
        pos={[0, -height * 0.46, 0.005]}
        size={[width * 0.62, Math.max(0.008, height * 0.06), 0.002]}
        color="#F2E9DC"
        grad={grad3}
        emissive="#FFF0D6"
        emissiveIntensity={glow * 0.55}
        castShadow={false}
        receiveShadow={false}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 1. MONITOR ('single-lofi' | 'ultrawide-curve' | 'dual-studio')
// ---------------------------------------------------------------------------

function MonitorMesh({ ctx }: { ctx: TabletopMeshContext }) {
  const { w, d, h, color, variant, lightingMood, inkColor, grad3, screenGlow } = ctx;
  const isNight = lightingMood === 'night';
  const bezel = mixHex(METAL_DARK, color, 0.35);
  const standMetal = tintHex(bezel, 0.12);
  const screenH = Math.min(h * 0.72, 0.34);
  const screenCenterY = h - screenH / 2 - 0.01;
  const standH = Math.max(0.08, screenCenterY - 0.015);

  if (variant === 'ultrawide-curve') {
    const centerW = w * 0.52;
    const wingW = w * 0.26;
    const wingAngle = 0.22;
    const wingOffsetX = centerW / 2 + (wingW / 2) * Math.cos(wingAngle) - 0.004;
    const wingOffsetZ = (wingW / 2) * Math.sin(wingAngle);

    return (
      <group>
        {/* Sleek V-foot stand */}
        <ToonBox
          pos={[0, 0.009, 0.01]}
          size={[Math.min(w * 0.42, 0.28), 0.016, Math.min(d * 0.78, 0.15)]}
          color={standMetal}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[0, standH / 2, -d * 0.18]}
          size={[0.042, standH, 0.032]}
          color={standMetal}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Center panel */}
        <group position={[0, screenCenterY, -d * 0.08]}>
          <ToonBox
            pos={[0, 0, 0]}
            size={[centerW, screenH, 0.024]}
            color={bezel}
            grad={grad3}
            ink={inkColor}
            edges
          />
          <AnimeSunsetScreen
            width={centerW - 0.016}
            height={screenH - 0.026}
            zOffset={0.013}
            isNight={isNight}
            screenGlow={screenGlow}
            grad3={grad3}
          />
          {/* Left curved wing */}
          <group position={[-wingOffsetX, 0, wingOffsetZ]} rotation={[0, wingAngle, 0]}>
            <ToonBox
              pos={[0, 0, 0]}
              size={[wingW, screenH, 0.024]}
              color={bezel}
              grad={grad3}
              ink={inkColor}
              edges
            />
            <AnimeSunsetScreen
              width={wingW - 0.014}
              height={screenH - 0.026}
              zOffset={0.013}
              isNight={isNight}
              screenGlow={screenGlow * 0.92}
              grad3={grad3}
            />
          </group>
          {/* Right curved wing */}
          <group position={[wingOffsetX, 0, wingOffsetZ]} rotation={[0, -wingAngle, 0]}>
            <ToonBox
              pos={[0, 0, 0]}
              size={[wingW, screenH, 0.024]}
              color={bezel}
              grad={grad3}
              ink={inkColor}
              edges
            />
            <AnimeSunsetScreen
              width={wingW - 0.014}
              height={screenH - 0.026}
              zOffset={0.013}
              isNight={isNight}
              screenGlow={screenGlow * 0.92}
              grad3={grad3}
            />
          </group>
        </group>
      </group>
    );
  }

  if (variant === 'dual-studio') {
    const panelW = w * 0.48;
    const panelH = Math.min(h * 0.68, 0.31);
    const panelY = h - panelH / 2 - 0.01;
    const armY = panelY - 0.02;

    return (
      <group>
        {/* Heavy central desk clamp & upright pole */}
        <ToonBox
          pos={[0, 0.012, -d * 0.22]}
          size={[0.12, 0.024, 0.1]}
          color={standMetal}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <mesh position={[0, armY / 2, -d * 0.24]} castShadow receiveShadow>
          <cylinderGeometry args={[0.018, 0.02, armY, 10]} />
          <meshToonMaterial color={standMetal} gradientMap={grad3} />
        </mesh>
        {/* Horizontal dual monitor bar */}
        <ToonBox
          pos={[0, armY, -d * 0.2]}
          size={[w * 0.56, 0.022, 0.024]}
          color={standMetal}
          grad={grad3}
        />
        {/* Left & right angled displays */}
        {([-1, 1] as const).map((side) => (
          <group
            key={side}
            position={[side * (panelW * 0.51), panelY, -d * 0.06]}
            rotation={[0, -side * 0.12, 0]}
          >
            <ToonBox
              pos={[0, 0, 0]}
              size={[panelW, panelH, 0.024]}
              color={bezel}
              grad={grad3}
              ink={inkColor}
              edges
            />
            <AnimeSunsetScreen
              width={panelW - 0.022}
              height={panelH - 0.028}
              zOffset={0.013}
              isNight={isNight}
              screenGlow={screenGlow}
              grad3={grad3}
            />
          </group>
        ))}
      </group>
    );
  }

  // Default: 'single-lofi'
  const panelW = w * 0.94;
  return (
    <group>
      {/* Clean minimalist base plate */}
      <ToonBox
        pos={[0, 0.008, 0]}
        size={[Math.min(w * 0.36, 0.22), 0.016, Math.min(d * 0.78, 0.15)]}
        color={standMetal}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Angled riser neck */}
      <ToonBox
        pos={[0, standH / 2, -d * 0.16]}
        size={[0.04, standH, 0.028]}
        color={standMetal}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Slim bezel frame */}
      <group position={[0, screenCenterY, -d * 0.04]}>
        <ToonBox
          pos={[0, 0, 0]}
          size={[panelW, screenH, 0.026]}
          color={bezel}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Subtle chin accent */}
        <ToonBox
          pos={[0, -screenH / 2 + 0.012, 0.014]}
          size={[panelW - 0.012, 0.018, 0.004]}
          color={tintHex(bezel, 0.14)}
          grad={grad3}
        />
        <AnimeSunsetScreen
          width={panelW - 0.026}
          height={screenH - 0.04}
          zOffset={0.014}
          isNight={isNight}
          screenGlow={screenGlow}
          grad3={grad3}
        />
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 2. KEYBOARD-SET ('mech-deskmat' | 'pastel-compact' | 'dark-minimal')
// ---------------------------------------------------------------------------

function KeyboardSetMesh({ ctx }: { ctx: TabletopMeshContext }) {
  const { w, d, color, variant, inkColor, grad3 } = ctx;

  if (variant === 'pastel-compact') {
    const matColor = tintHex(color, 0.16);
    const kbW = Math.min(w * 0.56, 0.32);
    const kbD = Math.min(d * 0.48, 0.115);

    return (
      <group>
        {/* Soft rounded pastel deskmat */}
        <ToonBox
          pos={[0, 0.003, 0]}
          size={[w, 0.005, d]}
          color={matColor}
          grad={grad3}
          ink={inkColor}
          edges
          castShadow={false}
        />
        {/* Compact 65% mechanical keyboard */}
        <group position={[-w * 0.12, 0.015, d * 0.04]} rotation={[0.06, 0, 0]}>
          <ToonBox
            pos={[0, 0, 0]}
            size={[kbW, 0.018, kbD]}
            color="#FFFBF4"
            grad={grad3}
            ink={inkColor}
            edges
          />
          {/* Pastel keycap banks */}
          {[-0.28, -0.09, 0.1, 0.29].map((rowFrac, idx) => (
            <ToonBox
              key={idx}
              pos={[0, 0.011, rowFrac * kbD]}
              size={[kbW * 0.88, 0.008, kbD * 0.14]}
              color={idx === 0 ? '#E6B8B8' : idx === 3 ? '#B6D0C2' : '#F4ECE0'}
              grad={grad3}
            />
          ))}
        </group>
        {/* Coiled artisan cable accent */}
        <mesh
          position={[-w * 0.14, 0.01, -d * 0.28]}
          rotation={[0, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[0.008, 0.008, kbW * 0.52, 8]} />
          <meshToonMaterial color="#D2856D" gradientMap={grad3} />
        </mesh>
        {/* Cute rounded wireless mouse */}
        <mesh
          position={[w * 0.32, 0.016, d * 0.05]}
          scale={[0.85, 0.55, 1.35]}
          castShadow
        >
          <sphereGeometry args={[0.032, 10, 8]} />
          <meshToonMaterial color="#FFFBF4" gradientMap={grad3} />
        </mesh>
      </group>
    );
  }

  if (variant === 'dark-minimal') {
    const kbW = Math.min(w * 0.64, 0.38);
    const kbD = Math.min(d * 0.48, 0.12);
    return (
      <group>
        {/* Slim dark wool desk pad */}
        <ToonBox
          pos={[0, 0.0025, 0]}
          size={[w * 0.96, 0.004, d * 0.94]}
          color="#2E3140"
          grad={grad3}
          castShadow={false}
        />
        {/* Ultra-slim charcoal wireless keyboard */}
        <group position={[-w * 0.11, 0.011, d * 0.04]} rotation={[0.04, 0, 0]}>
          <ToonBox
            pos={[0, 0, 0]}
            size={[kbW, 0.012, kbD]}
            color="#3B3E52"
            grad={grad3}
            ink={inkColor}
            edges
          />
          {[-0.28, -0.09, 0.1, 0.29].map((rowFrac, idx) => (
            <ToonBox
              key={idx}
              pos={[0, 0.008, rowFrac * kbD]}
              size={[kbW * 0.9, 0.005, kbD * 0.14]}
              color="#252735"
              grad={grad3}
            />
          ))}
        </group>
        {/* Sleek dark minimal mouse */}
        <mesh
          position={[w * 0.32, 0.015, d * 0.05]}
          scale={[0.8, 0.48, 1.35]}
          castShadow
        >
          <sphereGeometry args={[0.032, 10, 8]} />
          <meshToonMaterial color="#3B3E52" gradientMap={grad3} />
        </mesh>
      </group>
    );
  }

  // Default: 'mech-deskmat'
  const kbW = Math.min(w * 0.62, 0.36);
  const kbD = Math.min(d * 0.5, 0.125);
  return (
    <group>
      {/* Full stitched dark deskmat */}
      <ToonBox
        pos={[0, 0.003, 0]}
        size={[w, 0.005, d]}
        color="#31364A"
        grad={grad3}
        ink={inkColor}
        edges
        castShadow={false}
      />
      {/* Mechanical keyboard chassis */}
      <group position={[-w * 0.12, 0.017, d * 0.04]} rotation={[0.07, 0, 0]}>
        <ToonBox
          pos={[0, 0, 0]}
          size={[kbW, 0.02, kbD]}
          color={color}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Key rows */}
        {[-0.28, -0.09, 0.1, 0.29].map((rowFrac, idx) => (
          <ToonBox
            key={idx}
            pos={[0, 0.012, rowFrac * kbD]}
            size={[kbW * 0.88, 0.008, kbD * 0.14]}
            color={tintHex(color, 0.18)}
            grad={grad3}
          />
        ))}
        {/* Coral Esc & Enter keycap accents */}
        <ToonBox
          pos={[-kbW * 0.4, 0.013, -0.28 * kbD]}
          size={[kbW * 0.075, 0.009, kbD * 0.15]}
          color="#D26E55"
          grad={grad3}
        />
        <ToonBox
          pos={[kbW * 0.37, 0.013, 0.1 * kbD]}
          size={[kbW * 0.12, 0.009, kbD * 0.15]}
          color="#D26E55"
          grad={grad3}
        />
      </group>
      {/* Matching wireless mouse */}
      <mesh
        position={[w * 0.32, 0.017, d * 0.05]}
        scale={[0.82, 0.56, 1.32]}
        castShadow
      >
        <sphereGeometry args={[0.033, 10, 8]} />
        <meshToonMaterial color={color} gradientMap={grad3} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 3. LAPTOP ('silver-open' | 'stand-riser' | 'closed-dock')
// ---------------------------------------------------------------------------

function LaptopMesh({ ctx }: { ctx: TabletopMeshContext }) {
  const { w, d, h, color, variant, lightingMood, inkColor, grad3, screenGlow } = ctx;
  const isNight = lightingMood === 'night';
  const bodyColor = mixHex(METAL_SILVER, color, 0.45);
  const keyColor = '#3A3E50';
  const bodyW = w * 0.92;
  const bodyD = d * 0.78;

  if (variant === 'closed-dock') {
    const standH = Math.min(h * 0.9, 0.2);
    return (
      <group>
        {/* Vertical dock cradle */}
        <ToonBox
          pos={[0, 0.025, 0]}
          size={[bodyW * 0.42, 0.05, d * 0.72]}
          color={METAL_DARK}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Closed aluminum clamshell standing vertically */}
        <ToonBox
          pos={[0, 0.02 + standH / 2, 0]}
          size={[0.024, standH, d * 0.88]}
          color={bodyColor}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Glowing status LED on dock front */}
        <ToonBox
          pos={[0, 0.026, d * 0.365]}
          size={[0.024, 0.006, 0.004]}
          color="#FFBC6E"
          grad={grad3}
          emissive="#FF9E4F"
          emissiveIntensity={Math.max(0.4, screenGlow * 1.2)}
        />
      </group>
    );
  }

  if (variant === 'stand-riser') {
    const riserH = Math.min(h * 0.42, 0.1);
    const lidH = Math.min(h * 0.72, 0.21);
    return (
      <group>
        {/* Brushed aluminum riser stand */}
        <ToonBox
          pos={[0, 0.008, 0]}
          size={[bodyW * 0.78, 0.014, bodyD * 0.82]}
          color={tintHex(METAL_SILVER, -0.1)}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {[-1, 1].map((sx) => (
          <ToonBox
            key={sx}
            pos={[sx * (bodyW * 0.34), riserH / 2 + 0.006, -bodyD * 0.16]}
            size={[0.022, riserH, 0.022]}
            color={tintHex(METAL_SILVER, -0.14)}
            grad={grad3}
            rot={[0.25, 0, 0]}
          />
        ))}
        {/* Tilted laptop deck & open glowing lid */}
        <group position={[0, riserH, 0.02]} rotation={[0.24, 0, 0]}>
          <ToonBox
            pos={[0, 0, 0]}
            size={[bodyW, 0.014, bodyD]}
            color={bodyColor}
            grad={grad3}
            ink={inkColor}
            edges
          />
          <ToonBox
            pos={[0, 0.009, -bodyD * 0.06]}
            size={[bodyW * 0.84, 0.004, bodyD * 0.48]}
            color={keyColor}
            grad={grad3}
          />
          <group position={[0, 0.006, -bodyD / 2]} rotation={[-0.36, 0, 0]}>
            <ToonBox
              pos={[0, lidH / 2, 0]}
              size={[bodyW, lidH, 0.012]}
              color={bodyColor}
              grad={grad3}
              ink={inkColor}
              edges
            />
            <group position={[0, lidH / 2, 0]}>
              <AnimeSunsetScreen
                width={bodyW - 0.022}
                height={lidH - 0.026}
                zOffset={0.007}
                isNight={isNight}
                screenGlow={screenGlow}
                grad3={grad3}
              />
            </group>
          </group>
        </group>
      </group>
    );
  }

  // Default: 'silver-open'
  const lidH = Math.min(h * 0.92, 0.21);
  return (
    <group>
      {/* Laptop base deck */}
      <ToonBox
        pos={[0, 0.008, d * 0.08]}
        size={[bodyW, 0.014, bodyD]}
        color={bodyColor}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Keyboard well & trackpad */}
      <ToonBox
        pos={[0, 0.016, d * 0.02]}
        size={[bodyW * 0.84, 0.004, bodyD * 0.46]}
        color={keyColor}
        grad={grad3}
      />
      <ToonBox
        pos={[0, 0.016, d * 0.32]}
        size={[bodyW * 0.28, 0.003, bodyD * 0.24]}
        color={tintHex(bodyColor, -0.1)}
        grad={grad3}
      />
      {/* Open angled screen lid */}
      <group position={[0, 0.014, d * 0.08 - bodyD / 2]} rotation={[-0.24, 0, 0]}>
        <ToonBox
          pos={[0, lidH / 2, 0]}
          size={[bodyW, lidH, 0.012]}
          color={bodyColor}
          grad={grad3}
          ink={inkColor}
          edges
        />
        <group position={[0, lidH / 2, 0]}>
          <AnimeSunsetScreen
            width={bodyW - 0.022}
            height={lidH - 0.026}
            zOffset={0.007}
            isNight={isNight}
            screenGlow={screenGlow}
            grad3={grad3}
          />
        </group>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 4. DESK-LAMP ('architect-arm' | 'mushroom-glow' | 'banker-warm')
// ---------------------------------------------------------------------------

function DeskLampMesh({ ctx }: { ctx: TabletopMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4, lampGlow } = ctx;
  const rBase = Math.min(w, d) * 0.38;
  const glow = Math.max(0.22, lampGlow * 1.35);

  if (variant === 'mushroom-glow') {
    const stemH = h * 0.56;
    const domeR = Math.min(w, d) * 0.46;
    return (
      <group>
        {/* Ceramic / frosted glass stem */}
        <mesh position={[0, stemH / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[domeR * 0.34, domeR * 0.56, stemH, 16]} />
          <meshToonMaterial
            color={tintHex(color, 0.08)}
            gradientMap={grad4}
            emissive="#FFB963"
            emissiveIntensity={lampGlow * 0.55}
          />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        {/* Luminous glass mushroom cap */}
        <mesh
          position={[0, stemH + domeR * 0.25, 0]}
          scale={[1, 0.68, 1]}
          castShadow
        >
          <sphereGeometry args={[domeR, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
          <meshToonMaterial
            color="#FFF4DC"
            gradientMap={grad4}
            emissive="#FFB55A"
            emissiveIntensity={glow}
          />
          <Edges threshold={30} color={inkColor} scale={1.003} />
        </mesh>
        {/* Warm underside glow diffuser */}
        <mesh position={[0, stemH + 0.008, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[domeR * 0.88, 16]} />
          <meshToonMaterial
            color="#FFF7E2"
            gradientMap={grad3}
            emissive="#FFC46B"
            emissiveIntensity={glow * 1.15}
          />
        </mesh>
      </group>
    );
  }

  if (variant === 'banker-warm') {
    const stemH = h * 0.68;
    const shadeW = Math.min(w * 0.88, 0.18);
    return (
      <group>
        {/* Weighted stepped brass base */}
        <ToonBox
          pos={[0, 0.015, 0]}
          size={[rBase * 1.75, 0.028, rBase * 1.45]}
          color={METAL_BRASS}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Brass post */}
        <mesh position={[0, stemH / 2 + 0.02, -0.01]} castShadow>
          <cylinderGeometry args={[0.012, 0.015, stemH, 10]} />
          <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
        </mesh>
        {/* Classic banker cylindrical-arch shade */}
        <mesh
          position={[0, stemH + 0.03, 0.015]}
          rotation={[0.25, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[0.055, 0.055, shadeW, 14, 1, false, -Math.PI * 0.6, Math.PI * 1.2]} />
          <meshToonMaterial
            color={mixHex('#3D7A5A', color, 0.25)}
            gradientMap={grad4}
            emissive="#7EC889"
            emissiveIntensity={lampGlow * 0.48}
          />
          <Edges threshold={26} color={inkColor} scale={1.004} />
        </mesh>
        {/* Warm glowing inner bulb */}
        <mesh position={[0, stemH + 0.005, 0.02]}>
          <sphereGeometry args={[0.026, 10, 10]} />
          <meshToonMaterial
            color="#FFF6DC"
            gradientMap={grad3}
            emissive="#FFC164"
            emissiveIntensity={glow * 1.4}
          />
        </mesh>
      </group>
    );
  }

  // Default: 'architect-arm'
  const lowerArmH = h * 0.48;
  const upperArmH = h * 0.42;
  const shadeColor = mixHex('#E89A68', color, 0.5);

  return (
    <group>
      {/* Heavy round base */}
      <mesh position={[0, 0.014, -d * 0.14]} castShadow receiveShadow>
        <cylinderGeometry args={[rBase * 0.88, rBase, 0.028, 14]} />
        <meshToonMaterial color={shadeColor} gradientMap={grad3} />
        <Edges threshold={26} color={inkColor} scale={1.003} />
      </mesh>
      {/* Lower arm */}
      <ToonBox
        pos={[0, lowerArmH * 0.5 + 0.02, -d * 0.18]}
        size={[0.016, lowerArmH, 0.016]}
        color={METAL_DARK}
        grad={grad3}
        rot={[0.24, 0, 0]}
      />
      {/* Articulated brass elbow joint */}
      <mesh position={[0, lowerArmH + 0.015, -d * 0.24]} castShadow>
        <sphereGeometry args={[0.018, 10, 8]} />
        <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
      </mesh>
      {/* Upper arm reaching forward toward +Z */}
      <ToonBox
        pos={[0, lowerArmH + upperArmH * 0.32, -d * 0.04]}
        size={[0.015, upperArmH, 0.015]}
        color={METAL_DARK}
        grad={grad3}
        rot={[-0.78, 0, 0]}
      />
      {/* Conical lamp shade */}
      <mesh
        position={[0, h - 0.065, d * 0.14]}
        rotation={[0.42, 0, 0]}
        castShadow
      >
        <coneGeometry args={[0.072, 0.1, 14]} />
        <meshToonMaterial
          color={shadeColor}
          gradientMap={grad4}
          emissive="#FFB454"
          emissiveIntensity={lampGlow * 0.95}
        />
        <Edges threshold={26} color={inkColor} scale={1.004} />
      </mesh>
      {/* Glowing warm bulb tucked inside shade */}
      <mesh position={[0, h - 0.095, d * 0.16]}>
        <sphereGeometry args={[0.028, 10, 8]} />
        <meshToonMaterial
          color="#FFF7DC"
          gradientMap={grad3}
          emissive="#FFC062"
          emissiveIntensity={glow * 1.45}
        />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 5. DESK-SPEAKERS ('wood-studio' | 'cream-mini')
// ---------------------------------------------------------------------------

function DeskSpeakersMesh({ ctx }: { ctx: TabletopMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, lampGlow } = ctx;
  const spW = Math.min(w * 0.32, 0.14);
  const spD = Math.min(d * 0.9, 0.14);
  const offsetX = Math.max(spW * 0.72, w / 2 - spW / 2 - 0.01);

  if (variant === 'cream-mini') {
    const body = mixHex(LINEN_CREAM, color, 0.25);
    const spH = h * 0.86;
    return (
      <group>
        {([-1, 1] as const).map((side) => (
          <group key={side} position={[side * offsetX, 0, 0]} rotation={[-0.1, -side * 0.12, 0]}>
            {/* Isolation foam wedge */}
            <ToonBox
              pos={[0, 0.008, 0]}
              size={[spW * 0.92, 0.014, spD * 0.9]}
              color={METAL_DARK}
              grad={grad3}
            />
            {/* Compact cream cabinet */}
            <ToonBox
              pos={[0, 0.014 + spH / 2, 0]}
              size={[spW, spH, spD]}
              color={body}
              grad={grad3}
              ink={inkColor}
              edges
            />
            {/* Textured warm front grille */}
            <ToonBox
              pos={[0, 0.014 + spH / 2, spD / 2 + 0.004]}
              size={[spW * 0.82, spH * 0.82, 0.008]}
              color={tintHex(color, 0.1)}
              grad={grad3}
            />
            {/* Woofer ring */}
            <mesh position={[0, 0.014 + spH * 0.4, spD / 2 + 0.01]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[spW * 0.26, spW * 0.26, 0.008, 14]} />
              <meshToonMaterial color="#4A4E61" gradientMap={grad3} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  // Default: 'wood-studio'
  const wood = mixHex(WOOD_WALNUT, color, 0.45);
  return (
    <group>
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[side * offsetX, 0, 0]} rotation={[0, -side * 0.14, 0]}>
          <ToonBox
            pos={[0, h / 2, 0]}
            size={[spW, h, spD]}
            color={wood}
            grad={grad3}
            ink={inkColor}
            edges
          />
          {/* Matte black studio baffle */}
          <ToonBox
            pos={[0, h / 2, spD / 2 + 0.003]}
            size={[spW * 0.86, h * 0.88, 0.006]}
            color="#2D2D3A"
            grad={grad3}
          />
          {/* Lower woofer cone */}
          <mesh position={[0, h * 0.36, spD / 2 + 0.009]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[spW * 0.28, spW * 0.22, 0.01, 14]} />
            <meshToonMaterial color="#D9A875" gradientMap={grad3} />
          </mesh>
          <mesh position={[0, h * 0.36, spD / 2 + 0.015]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[spW * 0.1, spW * 0.1, 0.006, 10]} />
            <meshToonMaterial color="#1F1F29" gradientMap={grad3} />
          </mesh>
          {/* Upper tweeter */}
          <mesh position={[0, h * 0.72, spD / 2 + 0.009]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[spW * 0.14, spW * 0.14, 0.008, 12]} />
            <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
          </mesh>
          {/* Tiny warm power LED */}
          <mesh position={[spW * 0.26, h * 0.12, spD / 2 + 0.008]}>
            <sphereGeometry args={[0.005, 8, 8]} />
            <meshToonMaterial
              color="#FFD17A"
              gradientMap={grad3}
              emissive="#FFAD54"
              emissiveIntensity={0.45 + lampGlow * 0.9}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// 6. BOOK-STACK ('stacked-novels' | 'bookend-row' | 'open-journal')
// ---------------------------------------------------------------------------

function BookStackMesh({ ctx }: { ctx: TabletopMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3 } = ctx;

  if (variant === 'bookend-row') {
    const bookH = Math.min(h * 0.96, 0.18);
    const bookD = Math.min(d * 0.84, 0.16);
    const count = 5;
    const bookT = Math.min((w - 0.06) / count, 0.036);
    const totalW = bookT * count;

    return (
      <group>
        {/* Left & right oak L-bookends */}
        {([-1, 1] as const).map((side) => (
          <group key={side} position={[side * (totalW / 2 + 0.012), 0, 0]}>
            <ToonBox
              pos={[0, bookH * 0.42, 0]}
              size={[0.016, bookH * 0.84, bookD * 0.82]}
              color={WOOD_OAK}
              grad={grad3}
              ink={inkColor}
              edges
            />
            <ToonBox
              pos={[-side * 0.018, 0.007, 0]}
              size={[0.044, 0.012, bookD * 0.82]}
              color={WOOD_OAK}
              grad={grad3}
            />
          </group>
        ))}
        {/* Upright colorful book row */}
        {Array.from({ length: count }).map((_, idx) => {
          const bx = -totalW / 2 + bookT * (idx + 0.5);
          const bh = bookH * (0.86 + ((idx * 37) % 14) * 0.01);
          const bc = idx === 0 ? color : BOOK_COLORS[idx % BOOK_COLORS.length] ?? color;
          return (
            <ToonBox
              key={idx}
              pos={[bx, bh / 2, 0]}
              size={[bookT - 0.003, bh, bookD]}
              color={bc}
              grad={grad3}
              ink={inkColor}
              edges
            />
          );
        })}
      </group>
    );
  }

  if (variant === 'open-journal') {
    const pageW = w * 0.46;
    const pageD = d * 0.84;
    return (
      <group>
        {/* Hardcover binding resting flat */}
        <ToonBox
          pos={[0, 0.005, 0]}
          size={[w * 0.96, 0.008, pageD + 0.012]}
          color={color}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Left & right open cream pages */}
        <ToonBox
          pos={[-pageW / 2 - 0.002, 0.014, 0]}
          size={[pageW, 0.012, pageD]}
          color="#FFFBF2"
          grad={grad3}
          ink={inkColor}
          edges
          rot={[0, 0, -0.05]}
        />
        <ToonBox
          pos={[pageW / 2 + 0.002, 0.014, 0]}
          size={[pageW, 0.012, pageD]}
          color="#FFFDF7"
          grad={grad3}
          ink={inkColor}
          edges
          rot={[0, 0, 0.05]}
        />
        {/* Subtle handwritten ink lines */}
        {[-0.25, -0.05, 0.15].map((zFrac, idx) => (
          <ToonBox
            key={idx}
            pos={[-pageW * 0.52, 0.022, zFrac * pageD]}
            size={[pageW * 0.66, 0.002, 0.004]}
            color="#8F879A"
            grad={grad3}
          />
        ))}
        {/* Brass fountain pen resting across right page */}
        <mesh
          position={[pageW * 0.36, 0.026, 0.01]}
          rotation={[0, 0.55, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[0.005, 0.004, Math.min(w * 0.56, 0.14), 8]} />
          <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
        </mesh>
      </group>
    );
  }

  // Default: 'stacked-novels'
  const b1H = Math.min(h * 0.34, 0.042);
  const b2H = Math.min(h * 0.3, 0.036);
  const b3H = Math.min(h * 0.26, 0.032);
  return (
    <group>
      {/* Bottom thick book */}
      <ToonBox
        pos={[0, b1H / 2, 0]}
        size={[w * 0.92, b1H, d * 0.88]}
        color={color}
        grad={grad3}
        ink={inkColor}
        edges
      />
      <ToonBox
        pos={[0.004, b1H / 2, 0.004]}
        size={[w * 0.87, b1H * 0.78, d * 0.84]}
        color={LINEN_CREAM}
        grad={grad3}
      />
      {/* Middle book slightly rotated */}
      <ToonBox
        pos={[0.005, b1H + b2H / 2, -0.004]}
        size={[w * 0.84, b2H, d * 0.8]}
        color={BOOK_COLORS[1]}
        grad={grad3}
        ink={inkColor}
        edges
        rot={[0, 0.12, 0]}
      />
      {/* Top slender notebook + bookmark ribbon */}
      <ToonBox
        pos={[-0.006, b1H + b2H + b3H / 2, 0.004]}
        size={[w * 0.72, b3H, d * 0.72]}
        color={BOOK_COLORS[2]}
        grad={grad3}
        ink={inkColor}
        edges
        rot={[0, -0.16, 0]}
      />
      <ToonBox
        pos={[w * 0.24, b1H + b2H + 0.002, d * 0.28]}
        size={[0.012, 0.004, 0.05]}
        color="#C2411D"
        grad={grad3}
        rot={[0, -0.25, 0]}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 7. MUG-TRAY ('latte-coaster' | 'matcha-teapot' | 'snack-plate')
// ---------------------------------------------------------------------------

function MugTrayMesh({ ctx }: { ctx: TabletopMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;

  if (variant === 'matcha-teapot') {
    const trayW = w * 0.94;
    const trayD = d * 0.9;
    return (
      <group>
        {/* Rectangular wooden tea tray */}
        <ToonBox
          pos={[0, 0.007, 0]}
          size={[trayW, 0.014, trayD]}
          color={WOOD_OAK}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Round ceramic kyusu teapot */}
        <group position={[-trayW * 0.18, 0.014, -trayD * 0.04]}>
          <mesh position={[0, 0.036, 0]} scale={[1, 0.82, 1]} castShadow>
            <sphereGeometry args={[0.04, 14, 12]} />
            <meshToonMaterial color={mixHex('#5E8565', color, 0.35)} gradientMap={grad4} />
            <Edges threshold={28} color={inkColor} scale={1.004} />
          </mesh>
          <mesh position={[0, 0.072, 0]} castShadow>
            <sphereGeometry args={[0.011, 8, 8]} />
            <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
          </mesh>
          {/* Spout */}
          <mesh position={[0.042, 0.042, 0.01]} rotation={[0, 0, -0.75]} castShadow>
            <cylinderGeometry args={[0.006, 0.01, 0.036, 8]} />
            <meshToonMaterial color={mixHex('#5E8565', color, 0.35)} gradientMap={grad3} />
          </mesh>
        </group>
        {/* Small matcha teacup */}
        <mesh position={[trayW * 0.26, 0.036, trayD * 0.14]} castShadow>
          <cylinderGeometry args={[0.022, 0.018, 0.042, 12]} />
          <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
          <Edges threshold={28} color={inkColor} scale={1.004} />
        </mesh>
        <mesh position={[trayW * 0.26, 0.058, trayD * 0.14]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.018, 12]} />
          <meshToonMaterial color="#7BA667" gradientMap={grad3} />
        </mesh>
      </group>
    );
  }

  if (variant === 'snack-plate') {
    const plateR = Math.min(w, d) * 0.42;
    return (
      <group>
        {/* Ceramic dessert plate */}
        <mesh position={[-w * 0.12, 0.008, 0.008]} castShadow receiveShadow>
          <cylinderGeometry args={[plateR, plateR * 0.78, 0.014, 16]} />
          <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
          <Edges threshold={28} color={inkColor} scale={1.004} />
        </mesh>
        {/* Cozy strawberry shortcake slice */}
        <ToonBox
          pos={[-w * 0.14, 0.032, 0.008]}
          size={[0.056, 0.036, 0.046]}
          color="#FFF5E4"
          grad={grad4}
          ink={inkColor}
          edges
          rot={[0, 0.24, 0]}
        />
        <mesh position={[-w * 0.14, 0.056, 0.008]} castShadow>
          <sphereGeometry args={[0.012, 8, 8]} />
          <meshToonMaterial color="#D94F57" gradientMap={grad3} />
        </mesh>
        {/* Matching teacup */}
        <mesh position={[w * 0.28, 0.034, -d * 0.1]} castShadow>
          <cylinderGeometry args={[0.024, 0.019, 0.052, 12]} />
          <meshToonMaterial color={color} gradientMap={grad3} />
          <Edges threshold={28} color={inkColor} scale={1.004} />
        </mesh>
      </group>
    );
  }

  // Default: 'latte-coaster'
  const mugH = Math.min(h * 0.8, 0.095);
  const mugR = Math.min(w, d) * 0.26;
  return (
    <group>
      {/* Round honey-oak coaster */}
      <mesh position={[0, 0.005, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[mugR * 1.48, mugR * 1.52, 0.01, 16]} />
        <meshToonMaterial color={WOOD_HONEY} gradientMap={grad3} />
        <Edges threshold={28} color={inkColor} scale={1.004} />
      </mesh>
      {/* Cozy ceramic mug body */}
      <mesh position={[0, 0.01 + mugH / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[mugR, mugR * 0.9, mugH, 16]} />
        <meshToonMaterial color={color} gradientMap={grad4} />
        <Edges threshold={28} color={inkColor} scale={1.004} />
      </mesh>
      {/* Mug handle */}
      <mesh position={[mugR + 0.012, 0.01 + mugH * 0.52, 0]} rotation={[0, 0, Math.PI / 2]}>
        <torusGeometry args={[mugH * 0.24, 0.006, 8, 12, Math.PI]} />
        <meshToonMaterial color={color} gradientMap={grad3} />
      </mesh>
      {/* Frothy warm latte top */}
      <mesh position={[0, 0.01 + mugH - 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[mugR * 0.86, 14]} />
        <meshToonMaterial color="#B57C52" gradientMap={grad3} />
      </mesh>
      <mesh position={[0, 0.01 + mugH - 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[mugR * 0.38, 12]} />
        <meshToonMaterial color="#FFF7E9" gradientMap={grad3} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 8. MINI-PLANT ('tiny-succulent' | 'pothos-jar' | 'mini-bonsai')
// ---------------------------------------------------------------------------

function MiniPlantMesh({ ctx }: { ctx: TabletopMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;
  const r = Math.min(w, d) * 0.36;

  if (variant === 'pothos-jar') {
    const jarH = h * 0.54;
    return (
      <group>
        {/* Translucent glass propagation jar */}
        <mesh position={[0, jarH / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[r * 0.72, r * 0.86, jarH, 14]} />
          <meshToonMaterial
            color="#D8EEF0"
            gradientMap={grad3}
            transparent
            opacity={0.58}
          />
          <Edges threshold={28} color={inkColor} scale={1.004} />
        </mesh>
        {/* Inner water cylinder */}
        <mesh position={[0, jarH * 0.38, 0]}>
          <cylinderGeometry args={[r * 0.66, r * 0.76, jarH * 0.68, 12]} />
          <meshToonMaterial color="#9FD3DA" gradientMap={grad3} transparent opacity={0.52} />
        </mesh>
        {/* Cascading pothos leaf clusters */}
        {[
          [0, jarH + 0.035, 0, 0.036, LEAF_LIGHT],
          [-0.032, jarH + 0.018, 0.025, 0.028, LEAF_MID],
          [0.035, jarH + 0.015, -0.018, 0.03, LEAF_MID],
          [0.044, jarH - 0.02, 0.028, 0.024, LEAF_DARK],
          [-0.042, jarH - 0.015, -0.022, 0.025, LEAF_LIGHT],
        ].map(([lx, ly, lz, lr, lc], idx) => (
          <mesh key={idx} position={[lx as number, ly as number, lz as number]} castShadow>
            <dodecahedronGeometry args={[lr as number, 0]} />
            <meshToonMaterial color={lc as string} gradientMap={grad4} />
          </mesh>
        ))}
      </group>
    );
  }

  if (variant === 'mini-bonsai') {
    const potH = h * 0.24;
    return (
      <group>
        {/* Shallow rectangular bonsai tray pot */}
        <ToonBox
          pos={[0, potH / 2, 0]}
          size={[w * 0.82, potH, d * 0.74]}
          color="#4F6373"
          grad={grad3}
          ink={inkColor}
          edges
        />
        <ToonBox
          pos={[0, potH + 0.003, 0]}
          size={[w * 0.72, 0.008, d * 0.64]}
          color="#6A513E"
          grad={grad3}
        />
        {/* Twisted woody trunk */}
        <mesh position={[-0.01, potH + h * 0.24, 0]} rotation={[0, 0, -0.22]} castShadow>
          <cylinderGeometry args={[0.011, 0.018, h * 0.44, 8]} />
          <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
        </mesh>
        <mesh position={[0.016, potH + h * 0.44, 0.004]} rotation={[0, 0, 0.35]} castShadow>
          <cylinderGeometry args={[0.008, 0.012, h * 0.26, 8]} />
          <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
        </mesh>
        {/* Layered bonsai foliage pads */}
        <mesh position={[-0.032, potH + h * 0.44, 0]} scale={[1.35, 0.62, 1.1]} castShadow>
          <dodecahedronGeometry args={[0.038, 0]} />
          <meshToonMaterial color={LEAF_DARK} gradientMap={grad4} />
        </mesh>
        <mesh position={[0.025, potH + h * 0.56, 0.008]} scale={[1.4, 0.6, 1.15]} castShadow>
          <dodecahedronGeometry args={[0.042, 0]} />
          <meshToonMaterial color={mixHex(LEAF_MID, color, 0.3)} gradientMap={grad4} />
        </mesh>
        <mesh position={[0, potH + h * 0.64, -0.006]} scale={[1.25, 0.58, 1.05]} castShadow>
          <dodecahedronGeometry args={[0.034, 0]} />
          <meshToonMaterial color={LEAF_LIGHT} gradientMap={grad4} />
        </mesh>
      </group>
    );
  }

  // Default: 'tiny-succulent'
  const potH = h * 0.46;
  const leafColor = mixHex(LEAF_MID, color, 0.4);
  return (
    <group>
      {/* Glazed terracotta / ceramic pot */}
      <mesh position={[0, potH / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r * 0.78, potH, 14]} />
        <meshToonMaterial color={TERRACOTTA} gradientMap={grad3} />
        <Edges threshold={28} color={inkColor} scale={1.004} />
      </mesh>
      {/* Dark potting soil */}
      <mesh position={[0, potH - 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[r * 0.88, 12]} />
        <meshToonMaterial color="#5A4537" gradientMap={grad3} />
      </mesh>
      {/* Layered succulent rosette petals */}
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const angle = (i / 6) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[Math.cos(angle) * r * 0.45, potH + 0.022, Math.sin(angle) * r * 0.45]}
            rotation={[0.45 * Math.sin(angle), -angle, -0.45 * Math.cos(angle)]}
            scale={[1.1, 0.55, 0.82]}
            castShadow
          >
            <dodecahedronGeometry args={[r * 0.44, 0]} />
            <meshToonMaterial color={leafColor} gradientMap={grad4} />
          </mesh>
        );
      })}
      {/* Inner crown rosette */}
      <mesh position={[0, potH + 0.04, 0]} scale={[1, 0.72, 1]} castShadow>
        <dodecahedronGeometry args={[r * 0.46, 0]} />
        <meshToonMaterial color={tintHex(leafColor, 0.22)} gradientMap={grad4} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 9. DESK-CLOCK ('flip-clock' | 'anime-frame' | 'digital-lofi')
// ---------------------------------------------------------------------------

function DeskClockMesh({ ctx }: { ctx: TabletopMeshContext }) {
  const { w, d, h, color, variant, lightingMood, inkColor, grad3, lampGlow, screenGlow } = ctx;
  const isNight = lightingMood === 'night';

  if (variant === 'anime-frame') {
    const frameW = w * 0.86;
    const frameH = h * 0.9;
    return (
      <group>
        {/* Easel back kickstand */}
        <ToonBox
          pos={[0, frameH * 0.34, -d * 0.22]}
          size={[0.022, frameH * 0.68, 0.012]}
          color={WOOD_WALNUT}
          grad={grad3}
          rot={[0.35, 0, 0]}
        />
        {/* Tilted wooden photo frame */}
        <group position={[0, frameH / 2 + 0.005, 0.008]} rotation={[-0.14, 0, 0]}>
          <ToonBox
            pos={[0, 0, 0]}
            size={[frameW, frameH, 0.018]}
            color={mixHex(WOOD_OAK, color, 0.45)}
            grad={grad3}
            ink={inkColor}
            edges
          />
          {/* White passe-partout mat */}
          <ToonBox
            pos={[0, 0, 0.01]}
            size={[frameW - 0.024, frameH - 0.024, 0.004]}
            color="#FFFBF2"
            grad={grad3}
          />
          {/* Mini pastel sunset art print inside frame */}
          <ToonBox
            pos={[0, frameH * 0.1, 0.013]}
            size={[frameW - 0.044, (frameH - 0.044) * 0.56, 0.003]}
            color="#92BFE6"
            grad={grad3}
          />
          <ToonBox
            pos={[0, -frameH * 0.16, 0.013]}
            size={[frameW - 0.044, (frameH - 0.044) * 0.42, 0.003]}
            color="#F0A583"
            grad={grad3}
          />
        </group>
      </group>
    );
  }

  if (variant === 'digital-lofi') {
    const bodyW = w * 0.92;
    const bodyH = Math.min(h * 0.58, 0.095);
    const bodyD = Math.min(d * 0.66, 0.085);
    const ledGlow = Math.max(0.55, lampGlow * 1.45 + screenGlow * 0.5);

    return (
      <group>
        {/* Warm walnut/matte rectangular clock block */}
        <ToonBox
          pos={[0, bodyH / 2, 0]}
          size={[bodyW, bodyH, bodyD]}
          color={mixHex(WOOD_WALNUT, color, 0.35)}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Dark smoked front LED window */}
        <ToonBox
          pos={[0, bodyH / 2, bodyD / 2 + 0.002]}
          size={[bodyW * 0.86, bodyH * 0.7, 0.004]}
          color="#232230"
          grad={grad3}
        />
        {/* Glowing warm amber LED digits (4 digit blocks + colon) */}
        {[-0.27, -0.12, 0.12, 0.27].map((xFrac, idx) => (
          <ToonBox
            key={idx}
            pos={[xFrac * bodyW, bodyH / 2, bodyD / 2 + 0.006]}
            size={[bodyW * 0.1, bodyH * 0.38, 0.003]}
            color="#FFD282"
            grad={grad3}
            emissive="#FF9E44"
            emissiveIntensity={ledGlow}
          />
        ))}
        {[-0.08, 0.08].map((yFrac, idx) => (
          <ToonBox
            key={idx}
            pos={[0, bodyH * (0.5 + yFrac), bodyD / 2 + 0.006]}
            size={[0.008, 0.008, 0.003]}
            color="#FFD282"
            grad={grad3}
            emissive="#FF9E44"
            emissiveIntensity={ledGlow}
          />
        ))}
      </group>
    );
  }

  // Default: 'flip-clock'
  const bodyW = w * 0.92;
  const bodyH = Math.min(h * 0.72, 0.115);
  const bodyD = Math.min(d * 0.68, 0.09);
  const cardGlow = isNight ? 0.42 : 0.05;

  return (
    <group>
      {/* Pedestal base */}
      <ToonBox
        pos={[0, 0.01, 0]}
        size={[bodyW * 0.68, 0.02, bodyD * 0.9]}
        color={METAL_DARK}
        grad={grad3}
      />
      {/* Retro flip-clock housing */}
      <ToonBox
        pos={[0, 0.02 + bodyH / 2, 0]}
        size={[bodyW, bodyH, bodyD]}
        color={color}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Twin flip cards */}
      {([-1, 1] as const).map((side) => (
        <group key={side} position={[side * (bodyW * 0.22), 0.02 + bodyH / 2, bodyD / 2 + 0.004]}>
          <ToonBox
            pos={[0, 0, 0]}
            size={[bodyW * 0.36, bodyH * 0.68, 0.006]}
            color="#FFF9EE"
            grad={grad3}
            emissive="#FFE1B2"
            emissiveIntensity={cardGlow}
            ink={inkColor}
            edges
          />
          {/* Horizontal flip split seam */}
          <ToonBox
            pos={[0, 0, 0.004]}
            size={[bodyW * 0.37, 0.004, 0.003]}
            color="#2C2638"
            grad={grad3}
          />
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// 10. PC-TOWER ('glass-amber' | 'minimal-white' | 'wood-mesh')
// ---------------------------------------------------------------------------

function PcTowerMesh({ ctx }: { ctx: TabletopMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, lampGlow } = ctx;
  const footH = 0.024;
  const caseH = Math.max(0.28, h - footH);
  const glow = Math.max(0.35, lampGlow * 1.3);

  if (variant === 'minimal-white') {
    const shell = mixHex(LINEN_CREAM, color, 0.18);
    return (
      <group>
        {/* 4 small feet */}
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
            pos={[sx * (w / 2 - 0.03), footH / 2, sz * (d / 2 - 0.04)]}
            size={[0.032, footH, 0.04]}
            color={METAL_SILVER}
            grad={grad3}
          />
        ))}
        {/* Clean minimal white chassis */}
        <ToonBox
          pos={[0, footH + caseH / 2, 0]}
          size={[w, caseH, d]}
          color={shell}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Clean glass left side panel (-X) */}
        <ToonBox
          pos={[-w / 2 - 0.003, footH + caseH * 0.54, 0]}
          size={[0.006, caseH * 0.72, d * 0.78]}
          color="#DCE8F2"
          grad={grad3}
          emissive="#FFCF9E"
          emissiveIntensity={lampGlow * 0.55}
          transparent
          opacity={0.74}
          ink={inkColor}
          edges
        />
        {/* Vertical front accent LED slit (+Z) */}
        <ToonBox
          pos={[w * 0.28, footH + caseH * 0.52, d / 2 + 0.003]}
          size={[0.009, caseH * 0.68, 0.005]}
          color="#FFE3B3"
          grad={grad3}
          emissive="#FFB25A"
          emissiveIntensity={glow * 0.9}
        />
      </group>
    );
  }

  if (variant === 'wood-mesh') {
    const shell = '#363847';
    const slatCount = 6;
    const slatW = (w - 0.04) / (slatCount * 1.45);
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
            pos={[sx * (w / 2 - 0.03), footH / 2, sz * (d / 2 - 0.04)]}
            size={[0.032, footH, 0.04]}
            color={METAL_BRASS}
            grad={grad3}
          />
        ))}
        <ToonBox
          pos={[0, footH + caseH / 2, 0]}
          size={[w, caseH, d]}
          color={shell}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Vertical oak front slats (+Z) */}
        {Array.from({ length: slatCount }).map((_, idx) => {
          const t = (idx + 0.5) / slatCount - 0.5;
          return (
            <ToonBox
              key={idx}
              pos={[t * (w - 0.032), footH + caseH / 2, d / 2 + 0.008]}
              size={[slatW, caseH - 0.03, 0.012]}
              color={WOOD_OAK}
              grad={grad3}
            />
          );
        })}
        {/* Warm interior glow visible through left glass panel */}
        <ToonBox
          pos={[-w / 2 - 0.003, footH + caseH * 0.52, 0]}
          size={[0.006, caseH * 0.72, d * 0.76]}
          color="#464B62"
          grad={grad3}
          emissive="#FF9E54"
          emissiveIntensity={glow * 0.85}
          ink={inkColor}
          edges
        />
      </group>
    );
  }

  // Default: 'glass-amber'
  const shell = mixHex('#343748', color, 0.45);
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
          pos={[sx * (w / 2 - 0.03), footH / 2, sz * (d / 2 - 0.04)]}
          size={[0.034, footH, 0.04]}
          color={METAL_DARK}
          grad={grad3}
        />
      ))}
      <ToonBox
        pos={[0, footH + caseH / 2, 0]}
        size={[w, caseH, d]}
        color={shell}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Tempered glass left window (-X) with warm amber interior LED strip */}
      <ToonBox
        pos={[-w / 2 - 0.003, footH + caseH * 0.54, 0]}
        size={[0.006, caseH * 0.74, d * 0.78]}
        color="#414862"
        grad={grad3}
        emissive="#FF984B"
        emissiveIntensity={glow * 0.72}
        ink={inkColor}
        edges
      />
      {/* Glowing amber GPU & top LED bar */}
      <ToonBox
        pos={[-w / 2 - 0.007, footH + caseH * 0.84, 0]}
        size={[0.004, 0.012, d * 0.68]}
        color="#FFE2A8"
        grad={grad3}
        emissive="#FF9B47"
        emissiveIntensity={glow * 1.4}
      />
      <ToonBox
        pos={[-w / 2 - 0.007, footH + caseH * 0.46, -d * 0.04]}
        size={[0.004, 0.018, d * 0.5]}
        color="#FFD694"
        grad={grad3}
        emissive="#FF8D42"
        emissiveIntensity={glow * 1.15}
      />
      {/* Front mesh intake & glowing twin amber fans (+Z) */}
      <ToonBox
        pos={[0, footH + caseH / 2, d / 2 + 0.003]}
        size={[w * 0.82, caseH * 0.86, 0.006]}
        color="#252734"
        grad={grad3}
      />
      {[0.34, 0.66].map((hFrac, idx) => (
        <mesh
          key={idx}
          position={[0, footH + caseH * hFrac, d / 2 + 0.008]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <torusGeometry args={[Math.min(w * 0.28, 0.055), 0.006, 8, 16]} />
          <meshToonMaterial
            color="#FFD59A"
            gradientMap={grad3}
            emissive="#FF9B47"
            emissiveIntensity={glow * 1.1}
          />
        </mesh>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// 11. UNDER-DESK-DRAWER ('rolling-wood' | 'pastel-3drawer')
// ---------------------------------------------------------------------------

function UnderDeskDrawerMesh({ ctx }: { ctx: TabletopMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3 } = ctx;
  const casterH = 0.045;
  const bodyH = Math.max(0.32, h - casterH);
  const drawerHeights = [bodyH * 0.26, bodyH * 0.28, bodyH * 0.36];

  const renderCasters = () =>
    (
      [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ] as const
    ).map(([sx, sz], i) => (
      <mesh
        key={i}
        position={[sx * (w / 2 - 0.045), casterH * 0.45, sz * (d / 2 - 0.05)]}
        rotation={[0, 0, Math.PI / 2]}
        castShadow
      >
        <cylinderGeometry args={[casterH * 0.45, casterH * 0.45, 0.022, 10]} />
        <meshToonMaterial color={METAL_DARK} gradientMap={grad3} />
      </mesh>
    ));

  if (variant === 'pastel-3drawer') {
    const bodyColor = color;
    const faceColor = tintHex(color, 0.14);
    let cursorY = casterH + 0.02;

    return (
      <group>
        {renderCasters()}
        <ToonBox
          pos={[0, casterH + bodyH / 2, 0]}
          size={[w, bodyH, d]}
          color={bodyColor}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* 3 pastel drawer fronts with brass knobs */}
        {[...drawerHeights].reverse().map((dh, idx) => {
          const cy = cursorY + dh / 2;
          cursorY += dh + 0.016;
          return (
            <group key={idx}>
              <ToonBox
                pos={[0, cy, d / 2 + 0.008]}
                size={[w - 0.04, dh - 0.008, 0.014]}
                color={faceColor}
                grad={grad3}
                ink={inkColor}
                edges
              />
              <mesh position={[0, cy, d / 2 + 0.024]} castShadow>
                <sphereGeometry args={[0.014, 8, 8]} />
                <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
              </mesh>
            </group>
          );
        })}
      </group>
    );
  }

  // Default: 'rolling-wood'
  const wood = mixHex(WOOD_OAK, color, 0.28);
  const faceWood = tintHex(wood, 0.1);
  let cursorY = casterH + 0.02;

  return (
    <group>
      {renderCasters()}
      <ToonBox
        pos={[0, casterH + bodyH / 2, 0]}
        size={[w, bodyH, d]}
        color={wood}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Warm oak top cap */}
      <ToonBox
        pos={[0, casterH + bodyH + 0.006, 0]}
        size={[w + 0.01, 0.018, d + 0.01]}
        color={tintHex(wood, 0.12)}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {[...drawerHeights].reverse().map((dh, idx) => {
        const cy = cursorY + dh / 2;
        cursorY += dh + 0.016;
        return (
          <group key={idx}>
            <ToonBox
              pos={[0, cy, d / 2 + 0.008]}
              size={[w - 0.04, dh - 0.008, 0.014]}
              color={faceWood}
              grad={grad3}
              ink={inkColor}
              edges
            />
            {/* Recessed walnut bar pull */}
            <ToonBox
              pos={[0, cy + dh * 0.24, d / 2 + 0.02]}
              size={[w * 0.34, 0.016, 0.012]}
              color={WOOD_WALNUT}
              grad={grad3}
            />
          </group>
        );
      })}
    </group>
  );
}

// ---------------------------------------------------------------------------
// 12. TRASH-BIN ('wood-slat' | 'round-pedal' | 'mesh-minimal')
// ---------------------------------------------------------------------------

function TrashBinMesh({ ctx }: { ctx: TabletopMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3 } = ctx;
  const rTop = Math.min(w, d) * 0.44;
  const rBot = rTop * 0.8;

  if (variant === 'round-pedal') {
    const bodyH = h * 0.84;
    return (
      <group>
        {/* Cylindrical matte pedal bin */}
        <mesh position={[0, bodyH / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[rTop * 0.94, rTop * 0.94, bodyH, 16]} />
          <meshToonMaterial color={mixHex(LINEN_CREAM, color, 0.45)} gradientMap={grad3} />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        {/* Domed lid */}
        <mesh position={[0, bodyH, 0]} scale={[1, 0.42, 1]} castShadow>
          <sphereGeometry args={[rTop * 0.95, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshToonMaterial color={tintHex(color, 0.12)} gradientMap={grad3} />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        {/* Chrome foot pedal at +Z */}
        <ToonBox
          pos={[0, 0.018, rTop * 0.96]}
          size={[rTop * 0.56, 0.016, 0.036]}
          color={METAL_SILVER}
          grad={grad3}
          ink={inkColor}
          edges
        />
      </group>
    );
  }

  if (variant === 'mesh-minimal') {
    const wireColor = mixHex(METAL_DARK, color, 0.25);
    return (
      <group>
        {/* Solid tapered base */}
        <mesh position={[0, 0.018, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[rBot, rBot * 0.96, 0.032, 14]} />
          <meshToonMaterial color={wireColor} gradientMap={grad3} />
        </mesh>
        {/* Semi-open wire mesh body */}
        <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[rTop, rBot, h - 0.02, 14, 1, true]} />
          <meshToonMaterial
            color={wireColor}
            gradientMap={grad3}
            transparent
            opacity={0.72}
            side={THREE.DoubleSide}
          />
          <Edges threshold={26} color={inkColor} scale={1.003} />
        </mesh>
        {/* Top rolled metal rim */}
        <mesh position={[0, h - 0.01, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[rTop, 0.008, 8, 18]} />
          <meshToonMaterial color={tintHex(wireColor, 0.15)} gradientMap={grad3} />
        </mesh>
      </group>
    );
  }

  // Default: 'wood-slat'
  const wood = mixHex(WOOD_HONEY, color, 0.45);
  return (
    <group>
      {/* Inner dark bin liner */}
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[rTop * 0.92, rBot * 0.92, h, 14]} />
        <meshToonMaterial color="#34303D" gradientMap={grad3} />
      </mesh>
      {/* Outer warm slatted wood sleeve */}
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[rTop, rBot, h - 0.008, 12]} />
        <meshToonMaterial color={wood} gradientMap={grad3} />
        <Edges threshold={24} color={inkColor} scale={1.003} />
      </mesh>
      {/* Decorative upper & lower wood binding hoops */}
      {[h * 0.16, h * 0.84].map((ry, idx) => (
        <mesh key={idx} position={[0, ry, 0]}>
          <cylinderGeometry
            args={[
              rBot + (rTop - rBot) * (ry / h) + 0.004,
              rBot + (rTop - rBot) * (ry / h) + 0.004,
              0.018,
              14,
            ]}
          />
          <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
        </mesh>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Dispatcher for all 12 tabletop & under-desk svgKinds
// ---------------------------------------------------------------------------

export function renderTabletopMesh(
  svgKind: string,
  ctx: TabletopMeshContext
): ReactNode | null {
  switch (svgKind) {
    case 'monitor':
      return <MonitorMesh ctx={ctx} />;
    case 'keyboard-set':
      return <KeyboardSetMesh ctx={ctx} />;
    case 'laptop':
      return <LaptopMesh ctx={ctx} />;
    case 'desk-lamp':
      return <DeskLampMesh ctx={ctx} />;
    case 'desk-speakers':
      return <DeskSpeakersMesh ctx={ctx} />;
    case 'book-stack':
      return <BookStackMesh ctx={ctx} />;
    case 'mug-tray':
      return <MugTrayMesh ctx={ctx} />;
    case 'mini-plant':
      return <MiniPlantMesh ctx={ctx} />;
    case 'desk-clock':
      return <DeskClockMesh ctx={ctx} />;
    case 'pc-tower':
      return <PcTowerMesh ctx={ctx} />;
    case 'under-desk-drawer':
      return <UnderDeskDrawerMesh ctx={ctx} />;
    case 'trash-bin':
      return <TrashBinMesh ctx={ctx} />;
    default:
      return null;
  }
}
