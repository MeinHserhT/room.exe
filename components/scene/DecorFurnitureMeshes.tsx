'use client';

import type { ReactNode } from 'react';
import * as THREE from 'three';
import { Edges } from '@react-three/drei';
import type { LightingMood } from '@/lib/geometry/types';
import { mixHex, tintHex } from './toonMaterials';

export interface DecorMeshContext {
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

// Cozy Ghibli / Shinkai warm timber, textile, metal, and botanical tones
const WOOD_HONEY = '#C99663';
const WOOD_OAK = '#D6AB7A';
const WOOD_WALNUT = '#7A553E';
const WOOD_BIRCH = '#E5CFAF';
const LINEN_CREAM = '#F7F1E5';
const METAL_DARK = '#3B3A49';
const METAL_BRASS = '#D5A960';
const METAL_CHROME = '#CFD5DF';
const TERRACOTTA = '#C87552';
const LEAF_DARK = '#3C6E47';
const LEAF_MID = '#4E8557';
const LEAF_LIGHT = '#69A06B';
const RECORD_COLORS = ['#C25438', '#4F778C', '#D8A24A', '#5E8565', '#E8DAC2', '#7E648F', '#D47B6A', '#3D5B73'] as const;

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

// Shared helper for crisp anime mirror glass with diagonal highlight bars
function MirrorGlassPane({
  width,
  height,
  zOffset,
  lightingMood,
  screenGlow,
  grad3,
}: {
  width: number;
  height: number;
  zOffset: number;
  lightingMood: LightingMood;
  screenGlow: number;
  grad3: THREE.DataTexture;
}) {
  const isNight = lightingMood === 'night';
  const glassColor = isNight ? '#A4BED8' : '#DCEEF8';
  const emissiveColor = isNight ? '#7FA6CC' : '#EAF6FD';
  const shineW = Math.min(width * 0.72, 0.28);

  return (
    <group position={[0, 0, zOffset]}>
      <mesh>
        <boxGeometry args={[width, height, 0.008]} />
        <meshToonMaterial
          color={glassColor}
          gradientMap={grad3}
          emissive={emissiveColor}
          emissiveIntensity={0.14 + screenGlow * 0.24}
        />
      </mesh>
      {/* Crisp diagonal anime glass shine bars */}
      <mesh position={[-width * 0.08, height * 0.16, 0.006]} rotation={[0, 0, -0.52]}>
        <planeGeometry args={[shineW, 0.036]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={isNight ? 0.34 : 0.62} />
      </mesh>
      <mesh position={[width * 0.06, height * 0.04, 0.006]} rotation={[0, 0, -0.52]}>
        <planeGeometry args={[shineW * 0.78, 0.016]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={isNight ? 0.28 : 0.5} />
      </mesh>
      <mesh position={[-width * 0.04, -height * 0.24, 0.006]} rotation={[0, 0, -0.52]}>
        <planeGeometry args={[shineW * 0.62, 0.02]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={isNight ? 0.22 : 0.42} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 1. FLOOR LAMP ('akari-paper' | 'arched-brass' | 'tripod-linen')
// ---------------------------------------------------------------------------

function FloorLampMesh({ ctx }: { ctx: DecorMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4, lampGlow } = ctx;
  const r = Math.min(w, d) * 0.46;
  const shadeColor = mixHex('#FFF6E5', color, 0.32);
  const warmEmissive = '#FFB75E';

  if (variant === 'arched-brass') {
    const baseR = Math.min(r * 0.85, 0.17);
    const baseH = 0.05;
    const stemZ = -d * 0.24;
    const stemH = h * 0.78;
    const shadeR = Math.min(r * 0.78, 0.16);
    const arcSegments = [
      { pos: [0, stemH + h * 0.04, stemZ + d * 0.04] as [number, number, number], rotX: 0.36, len: h * 0.1 },
      { pos: [0, stemH + h * 0.11, stemZ + d * 0.13] as [number, number, number], rotX: 0.82, len: h * 0.11 },
      { pos: [0, stemH + h * 0.15, stemZ + d * 0.25] as [number, number, number], rotX: 1.32, len: h * 0.11 },
      { pos: [0, stemH + h * 0.145, stemZ + d * 0.37] as [number, number, number], rotX: 1.85, len: h * 0.1 },
      { pos: [0, stemH + h * 0.095, stemZ + d * 0.44] as [number, number, number], rotX: 2.55, len: h * 0.09 },
    ];
    const shadeX = 0;
    const shadeY = stemH + h * 0.025;
    const shadeZ = stemZ + d * 0.47;

    return (
      <group>
        {/* Heavy marble plinth base */}
        <mesh position={[0, baseH / 2, stemZ]} castShadow receiveShadow>
          <cylinderGeometry args={[baseR * 0.94, baseR, baseH, 18]} />
          <meshToonMaterial color="#EAE3D6" gradientMap={grad3} />
          <Edges threshold={26} color={inkColor} scale={1.003} />
        </mesh>
        <mesh position={[0, baseH + 0.02, stemZ]} castShadow>
          <cylinderGeometry args={[0.028, 0.036, 0.04, 12]} />
          <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
        </mesh>
        {/* Vertical brass stem */}
        <mesh position={[0, baseH + stemH / 2, stemZ]} castShadow>
          <cylinderGeometry args={[0.014, 0.016, stemH, 10]} />
          <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
        </mesh>
        {/* Graceful curving brass arc */}
        {arcSegments.map((seg, i) => (
          <mesh key={i} position={seg.pos} rotation={[seg.rotX, 0, 0]} castShadow>
            <cylinderGeometry args={[0.012, 0.012, seg.len, 10]} />
            <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
          </mesh>
        ))}
        {/* Dome brass shade */}
        <mesh position={[shadeX, shadeY, shadeZ]} castShadow>
          <sphereGeometry args={[shadeR, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
          <meshToonMaterial color={mixHex(METAL_BRASS, color, 0.25)} gradientMap={grad3} side={THREE.DoubleSide} />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        {/* Warm glowing frosted glass orb underneath dome */}
        <mesh position={[shadeX, shadeY - shadeR * 0.14, shadeZ]}>
          <sphereGeometry args={[shadeR * 0.54, 14, 12]} />
          <meshToonMaterial
            color="#FFF7DE"
            gradientMap={grad3}
            emissive={warmEmissive}
            emissiveIntensity={0.28 + lampGlow * 1.45}
          />
        </mesh>
      </group>
    );
  }

  if (variant === 'tripod-linen') {
    const legTopY = h * 0.72;
    const spreadR = Math.min(r * 0.88, 0.19);
    const shadeH = Math.max(0.28, h * 0.26);
    const shadeTopR = Math.min(r * 0.78, 0.15);
    const shadeBotR = Math.min(r * 0.94, 0.19);
    const shadeY = legTopY + shadeH * 0.48;

    return (
      <group>
        {/* 3 splayed honey-oak tripod legs */}
        {[0, 1, 2].map((idx) => {
          const angle = (idx / 3) * Math.PI * 2 + Math.PI / 6;
          const len = Math.hypot(spreadR, legTopY);
          const tilt = Math.atan2(spreadR, legTopY);
          return (
            <group key={idx} rotation={[0, -angle, 0]}>
              <mesh
                position={[spreadR * 0.5, legTopY * 0.5, 0]}
                rotation={[0, 0, tilt]}
                castShadow
                receiveShadow
              >
                <cylinderGeometry args={[0.015, 0.02, len, 10]} />
                <meshToonMaterial color={WOOD_HONEY} gradientMap={grad3} />
              </mesh>
              {/* Small brass foot ferrule */}
              <mesh position={[spreadR, 0.016, 0]} castShadow>
                <cylinderGeometry args={[0.021, 0.018, 0.032, 10]} />
                <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
              </mesh>
            </group>
          );
        })}
        {/* Brass tripod hub & socket */}
        <mesh position={[0, legTopY, 0]} castShadow>
          <cylinderGeometry args={[0.036, 0.044, 0.06, 12]} />
          <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
        </mesh>
        {/* Tapered linen drum shade */}
        <mesh position={[0, shadeY, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[shadeTopR, shadeBotR, shadeH, 20, 1, true]} />
          <meshToonMaterial
            color={shadeColor}
            gradientMap={grad4}
            emissive={warmEmissive}
            emissiveIntensity={0.14 + lampGlow * 1.25}
            side={THREE.DoubleSide}
          />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        {/* Top shade rim ring & glowing inner bulb */}
        <mesh position={[0, shadeY + shadeH / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[shadeTopR, 0.008, 8, 22]} />
          <meshToonMaterial color={tintHex(shadeColor, -0.18)} gradientMap={grad3} />
        </mesh>
        <mesh position={[0, shadeY - shadeH / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[shadeBotR, 0.008, 8, 22]} />
          <meshToonMaterial color={tintHex(shadeColor, -0.18)} gradientMap={grad3} />
        </mesh>
        <mesh position={[0, shadeY - 0.02, 0]}>
          <sphereGeometry args={[0.046, 12, 10]} />
          <meshToonMaterial
            color="#FFF7DC"
            gradientMap={grad3}
            emissive="#FFCB78"
            emissiveIntensity={0.35 + lampGlow * 1.6}
          />
        </mesh>
      </group>
    );
  }

  // Default: 'akari-paper' (sculpted Japanese washi column lantern with bamboo ribs)
  const legH = 0.16;
  const bodyBot = legH;
  const bodyTop = h * 0.94;
  const bodyH = Math.max(0.45, bodyTop - bodyBot);
  const bodyMidY = bodyBot + bodyH * 0.5;
  const lanternR = Math.min(r * 0.82, 0.165);
  const ribFractions = [0.12, 0.27, 0.42, 0.58, 0.73, 0.88];

  return (
    <group>
      {/* 3 slender matte-black wire feet */}
      {[0, 1, 2].map((idx) => {
        const angle = (idx / 3) * Math.PI * 2 + Math.PI / 6;
        const fx = Math.cos(angle) * (lanternR * 0.88);
        const fz = Math.sin(angle) * (lanternR * 0.88);
        return (
          <group key={idx}>
            <mesh
              position={[fx * 0.72, legH * 0.52, fz * 0.72]}
              rotation={[Math.sin(angle) * 0.22, 0, -Math.cos(angle) * 0.22]}
              castShadow
            >
              <cylinderGeometry args={[0.007, 0.007, legH * 1.15, 8]} />
              <meshToonMaterial color={METAL_DARK} gradientMap={grad3} />
            </mesh>
            <mesh position={[fx, 0.012, fz]} castShadow>
              <sphereGeometry args={[0.015, 8, 8]} />
              <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
            </mesh>
          </group>
        );
      })}
      {/* Lower wooden collar */}
      <mesh position={[0, bodyBot + 0.02, 0]} castShadow>
        <cylinderGeometry args={[lanternR * 0.72, lanternR * 0.62, 0.04, 16]} />
        <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
      </mesh>
      {/* Tall glowing washi paper lantern column */}
      <mesh position={[0, bodyMidY, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[lanternR * 0.86, lanternR * 0.9, bodyH * 0.82, 20]} />
        <meshToonMaterial
          color={shadeColor}
          gradientMap={grad4}
          emissive={warmEmissive}
          emissiveIntensity={0.18 + lampGlow * 1.4}
        />
        <Edges threshold={32} color={inkColor} scale={1.003} />
      </mesh>
      {/* Soft rounded washi dome cap & bottom */}
      <mesh position={[0, bodyMidY + bodyH * 0.41, 0]} scale={[1, 0.62, 1]} castShadow>
        <sphereGeometry args={[lanternR * 0.86, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
        <meshToonMaterial
          color={shadeColor}
          gradientMap={grad4}
          emissive={warmEmissive}
          emissiveIntensity={0.18 + lampGlow * 1.4}
        />
      </mesh>
      <mesh position={[0, bodyMidY - bodyH * 0.41, 0]} scale={[1, 0.55, 1]} castShadow>
        <sphereGeometry args={[lanternR * 0.9, 18, 10, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52]} />
        <meshToonMaterial
          color={shadeColor}
          gradientMap={grad4}
          emissive={warmEmissive}
          emissiveIntensity={0.18 + lampGlow * 1.35}
        />
      </mesh>
      {/* Bamboo ribbing rings */}
      {ribFractions.map((frac, i) => {
        const y = bodyBot + bodyH * frac;
        const radiusAtY = lanternR * (0.87 + Math.sin(frac * Math.PI) * 0.04);
        return (
          <mesh key={i} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[radiusAtY, 0.0045, 6, 22]} />
            <meshToonMaterial color="#A37A50" gradientMap={grad3} />
          </mesh>
        );
      })}
      {/* Top cedar cap finial */}
      <mesh position={[0, bodyTop + 0.015, 0]} castShadow>
        <cylinderGeometry args={[0.028, 0.042, 0.03, 12]} />
        <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 2. STANDING MIRROR ('arched-oak' | 'wavy-pastel' | 'framed-tall')
// ---------------------------------------------------------------------------

function StandingMirrorMesh({ ctx }: { ctx: DecorMeshContext }) {
  const { w, d, h, color, variant, lightingMood, inkColor, grad3, grad4, screenGlow } = ctx;
  const frameW = Math.min(w * 0.88, 0.68);
  const frameT = 0.036;
  const tilt = -0.11;
  const frontZ = d * 0.22;

  // Shared rear hinged easel prop leg
  const propStand = (propColor: string) => (
    <group position={[0, 0, frontZ - 0.06]}>
      {[-1, 1].map((sx) => (
        <ToonBox
          key={sx}
          pos={[sx * (frameW * 0.34), h * 0.38, -d * 0.34]}
          size={[0.026, h * 0.78, 0.026]}
          color={propColor}
          grad={grad3}
          rot={[0.28, 0, 0]}
        />
      ))}
      <ToonBox
        pos={[0, h * 0.28, -d * 0.42]}
        size={[frameW * 0.68, 0.024, 0.022]}
        color={propColor}
        grad={grad3}
      />
      <ToonBox
        pos={[0, h * 0.56, -d * 0.24]}
        size={[frameW * 0.68, 0.024, 0.022]}
        color={propColor}
        grad={grad3}
      />
    </group>
  );

  if (variant === 'wavy-pastel') {
    const mirrorH = h * 0.94;
    const frameColor = mixHex(color, '#F3D2D8', 0.25);
    const waveR = 0.036;
    const sideCount = 11;
    const topCount = 5;

    return (
      <group>
        {propStand(tintHex(frameColor, -0.18))}
        <group position={[0, mirrorH * 0.5 + 0.02, frontZ]} rotation={[tilt, 0, 0]}>
          {/* Solid cushioned backing panel */}
          <ToonBox
            pos={[0, 0, -0.012]}
            size={[frameW - 0.04, mirrorH - 0.04, 0.028]}
            color={frameColor}
            grad={grad4}
            ink={inkColor}
            edges
          />
          {/* Puffy wavy pastel frame blobs along left & right edges */}
          {[-1, 1].map((sx) =>
            Array.from({ length: sideCount }).map((_, idx) => {
              const t = idx / (sideCount - 1) - 0.5;
              const wy = t * (mirrorH - 0.08);
              const wiggle = Math.sin(idx * 1.45) * 0.016;
              return (
                <mesh
                  key={`s-${sx}-${idx}`}
                  position={[sx * (frameW * 0.47 + wiggle), wy, 0.004]}
                  scale={[1, 1.45, 0.82]}
                  castShadow
                  receiveShadow
                >
                  <sphereGeometry args={[waveR, 10, 8]} />
                  <meshToonMaterial color={frameColor} gradientMap={grad4} />
                </mesh>
              );
            })
          )}
          {/* Puffy wavy blobs along top & bottom edges */}
          {[-1, 1].map((sy) =>
            Array.from({ length: topCount }).map((_, idx) => {
              const t = idx / (topCount - 1) - 0.5;
              const wx = t * (frameW - 0.12);
              const wiggle = Math.cos(idx * 1.5) * 0.012;
              return (
                <mesh
                  key={`tb-${sy}-${idx}`}
                  position={[wx, sy * (mirrorH * 0.47 + wiggle), 0.004]}
                  scale={[1.4, 1, 0.82]}
                  castShadow
                  receiveShadow
                >
                  <sphereGeometry args={[waveR, 10, 8]} />
                  <meshToonMaterial color={frameColor} gradientMap={grad4} />
                </mesh>
              );
            })
          )}
          <MirrorGlassPane
            width={frameW - 0.11}
            height={mirrorH - 0.11}
            zOffset={0.01}
            lightingMood={lightingMood}
            screenGlow={screenGlow}
            grad3={grad3}
          />
        </group>
      </group>
    );
  }

  if (variant === 'framed-tall') {
    const mirrorH = h * 0.95;
    const frameMetal = mixHex(METAL_DARK, color, 0.25);

    return (
      <group>
        {/* Minimalist floor sled support feet */}
        {[-1, 1].map((sx) => (
          <ToonBox
            key={sx}
            pos={[sx * (frameW * 0.36), 0.014, 0]}
            size={[0.026, 0.024, d * 0.82]}
            color={frameMetal}
            grad={grad3}
          />
        ))}
        {propStand(frameMetal)}
        <group position={[0, mirrorH * 0.5 + 0.02, frontZ]} rotation={[tilt, 0, 0]}>
          {/* Crisp slender rectangular frame */}
          <ToonBox
            pos={[0, 0, -0.008]}
            size={[frameW, mirrorH, 0.026]}
            color={frameMetal}
            grad={grad3}
            ink={inkColor}
            edges
          />
          <MirrorGlassPane
            width={frameW - 0.044}
            height={mirrorH - 0.044}
            zOffset={0.008}
            lightingMood={lightingMood}
            screenGlow={screenGlow}
            grad3={grad3}
          />
          {/* Cozy polaroid snapshot tucked into lower-right corner */}
          <ToonBox
            pos={[frameW * 0.3, -mirrorH * 0.3, 0.017]}
            size={[0.075, 0.092, 0.004]}
            color="#FFFDF7"
            grad={grad3}
            rot={[0, 0, 0.14]}
            castShadow={false}
          />
          <ToonBox
            pos={[frameW * 0.3, -mirrorH * 0.292, 0.02]}
            size={[0.06, 0.06, 0.003]}
            color="#E89B72"
            grad={grad3}
            rot={[0, 0, 0.14]}
            castShadow={false}
          />
        </group>
      </group>
    );
  }

  // Default: 'arched-oak'
  const wood = mixHex(WOOD_OAK, color, 0.35);
  const archR = frameW * 0.5;
  const rectH = Math.max(0.55, h * 0.94 - archR);
  const glassArchR = archR - 0.034;

  return (
    <group>
      {propStand(tintHex(wood, -0.08))}
      <group position={[0, 0.02, frontZ]} rotation={[tilt, 0, 0]}>
        {/* Lower rectangular solid oak back & bezel */}
        <ToonBox
          pos={[0, rectH / 2, -0.008]}
          size={[frameW, rectH, frameT]}
          color={wood}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Semicircular arched oak top backing (exact 180-deg upper half disc) */}
        <mesh position={[0, rectH, -0.008]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[archR, archR, frameT, 22, 1, false, Math.PI / 2, Math.PI]} />
          <meshToonMaterial color={wood} gradientMap={grad3} />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        {/* Sculpted rounded arch trim rim */}
        <mesh position={[0, rectH, 0.008]} castShadow>
          <torusGeometry args={[archR - 0.016, 0.018, 8, 22, Math.PI]} />
          <meshToonMaterial color={tintHex(wood, 0.06)} gradientMap={grad3} />
        </mesh>
        {/* Rectangular lower glass + shine bars */}
        <group position={[0, rectH / 2 + 0.016, 0]}>
          <MirrorGlassPane
            width={frameW - 0.068}
            height={rectH - 0.032}
            zOffset={0.013}
            lightingMood={lightingMood}
            screenGlow={screenGlow}
            grad3={grad3}
          />
        </group>
        {/* Matching semicircular top glass pane */}
        <mesh position={[0, rectH, 0.013]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[glassArchR, glassArchR, 0.008, 20, 1, false, Math.PI / 2, Math.PI]} />
          <meshToonMaterial
            color={lightingMood === 'night' ? '#A4BED8' : '#DCEEF8'}
            gradientMap={grad3}
            emissive={lightingMood === 'night' ? '#7FA6CC' : '#EAF6FD'}
            emissiveIntensity={0.14 + screenGlow * 0.24}
          />
        </mesh>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 3. BEANBAG ('plush-pear' | 'floor-poof' | 'tatami-zaisu')
// ---------------------------------------------------------------------------

function BeanbagMesh({ ctx }: { ctx: DecorMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;
  const r = Math.min(w, d) * 0.46;

  if (variant === 'floor-poof') {
    const poufH = Math.min(h * 0.66, 0.42);
    const ribCount = 12;

    return (
      <group>
        {/* Main plush drum core */}
        <mesh position={[0, poufH * 0.5, 0]} scale={[w / (2 * r), 1, d / (2 * r)]} castShadow receiveShadow>
          <cylinderGeometry args={[r * 0.88, r * 0.92, poufH * 0.94, 20]} />
          <meshToonMaterial color={color} gradientMap={grad4} />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        {/* Soft knitted vertical rib bolsters around circumference */}
        {Array.from({ length: ribCount }).map((_, idx) => {
          const angle = (idx / ribCount) * Math.PI * 2;
          const rx = Math.cos(angle) * (w * 0.37);
          const rz = Math.sin(angle) * (d * 0.37);
          return (
            <mesh
              key={idx}
              position={[rx, poufH * 0.5, rz]}
              scale={[1, poufH * 0.5 / (r * 0.26), 1]}
              castShadow
              receiveShadow
            >
              <sphereGeometry args={[r * 0.26, 10, 8]} />
              <meshToonMaterial
                color={idx % 2 === 0 ? color : tintHex(color, 0.06)}
                gradientMap={grad4}
              />
            </mesh>
          );
        })}
        {/* Soft domed top cushion & cream button tuft */}
        <mesh position={[0, poufH * 0.92, 0]} scale={[w * 0.41 / r, 0.22, d * 0.41 / r]} castShadow receiveShadow>
          <sphereGeometry args={[r, 16, 10]} />
          <meshToonMaterial color={tintHex(color, 0.1)} gradientMap={grad4} />
        </mesh>
        <mesh position={[0, poufH * 1.03, 0]} castShadow>
          <cylinderGeometry args={[0.036, 0.036, 0.018, 12]} />
          <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
        </mesh>
      </group>
    );
  }

  if (variant === 'tatami-zaisu') {
    const seatW = w * 0.84;
    const seatD = d * 0.8;
    const backH = Math.max(0.38, h * 0.88);
    const wood = WOOD_HONEY;

    return (
      <group>
        {/* Bent plywood Japanese floor frame */}
        <ToonBox
          pos={[0, 0.022, 0.04]}
          size={[seatW, 0.034, seatD]}
          color={wood}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Reclined curved timber backrest */}
        <ToonBox
          pos={[0, backH * 0.48 + 0.02, -seatD * 0.42]}
          size={[seatW, backH, 0.034]}
          color={wood}
          grad={grad3}
          rot={[-0.22, 0, 0]}
          ink={inkColor}
          edges
        />
        {/* Side wooden gusset curves */}
        {[-1, 1].map((sx) => (
          <ToonBox
            key={sx}
            pos={[sx * (seatW * 0.47), 0.12, -seatD * 0.24]}
            size={[0.026, 0.16, 0.18]}
            color={tintHex(wood, -0.06)}
            grad={grad3}
            rot={[-0.22, 0, 0]}
          />
        ))}
        {/* Thick tufted zabuton floor seat cushion */}
        <ToonBox
          pos={[0, 0.082, 0.05]}
          size={[seatW - 0.06, 0.095, seatD - 0.08]}
          color={color}
          grad={grad4}
          ink={inkColor}
          edges
        />
        {/* Plush backrest cushion pad */}
        <ToonBox
          pos={[0, backH * 0.48 + 0.04, -seatD * 0.35]}
          size={[seatW - 0.08, backH * 0.78, 0.085]}
          color={tintHex(color, 0.06)}
          grad={grad4}
          rot={[-0.22, 0, 0]}
          ink={inkColor}
          edges
        />
        {/* Cozy cream lumbar accent pillow */}
        <mesh position={[0, 0.2, -seatD * 0.2]} rotation={[-0.2, 0, 0]} scale={[1.4, 0.72, 0.5]} castShadow>
          <sphereGeometry args={[0.13, 12, 10]} />
          <meshToonMaterial color={LINEN_CREAM} gradientMap={grad4} />
        </mesh>
      </group>
    );
  }

  // Default: 'plush-pear' (plump tear-drop beanbag lounger)
  const bellyH = h * 0.56;
  return (
    <group>
      {/* Wide squashy lower beanbag belly */}
      <mesh
        position={[0, bellyH * 0.46, d * 0.04]}
        scale={[w * 0.48 / r, bellyH * 0.52 / r, d * 0.48 / r]}
        castShadow
        receiveShadow
      >
        <sphereGeometry args={[r, 20, 14]} />
        <meshToonMaterial color={color} gradientMap={grad4} />
        <Edges threshold={34} color={inkColor} scale={1.003} />
      </mesh>
      {/* Sculpted upright rear backrest mound */}
      <mesh
        position={[0, h * 0.52, -d * 0.14]}
        rotation={[-0.28, 0, 0]}
        scale={[0.88, 1.15, 0.78]}
        castShadow
        receiveShadow
      >
        <sphereGeometry args={[r * 0.76, 18, 14]} />
        <meshToonMaterial color={tintHex(color, -0.04)} gradientMap={grad4} />
      </mesh>
      {/* Pinched top crown & fabric carry handle loop */}
      <mesh position={[0, h * 0.88, -d * 0.23]} rotation={[-0.36, 0, 0]} castShadow>
        <coneGeometry args={[r * 0.34, h * 0.24, 14]} />
        <meshToonMaterial color={tintHex(color, -0.08)} gradientMap={grad4} />
      </mesh>
      <mesh position={[0, h * 0.98, -d * 0.27]} rotation={[0.3, Math.PI / 2, 0]} castShadow>
        <torusGeometry args={[0.036, 0.01, 6, 14, Math.PI]} />
        <meshToonMaterial color={tintHex(color, -0.22)} gradientMap={grad3} />
      </mesh>
      {/* Soft seat dimple cushion highlight on front (+Z) */}
      <mesh
        position={[0, bellyH * 0.78, d * 0.14]}
        rotation={[0.22, 0, 0]}
        scale={[1.15, 0.32, 0.95]}
        receiveShadow
      >
        <sphereGeometry args={[r * 0.56, 14, 10]} />
        <meshToonMaterial color={tintHex(color, 0.14)} gradientMap={grad4} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 4. PLANT STAND ('tiered-wood' | 'hanging-rack' | 'cactus-trio')
// ---------------------------------------------------------------------------

function PlantStandMesh({ ctx }: { ctx: DecorMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;
  const leafTint = mixHex(LEAF_MID, color, 0.25);

  if (variant === 'hanging-rack') {
    const postX = w * 0.42;
    const topY = h * 0.94;
    const baseY = 0.06;

    return (
      <group>
        {/* Base wooden slatted tray */}
        <ToonBox
          pos={[0, baseY, 0]}
          size={[w * 0.94, 0.04, d * 0.88]}
          color={WOOD_HONEY}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {[-1, 1].map((sx) =>
          [-1, 1].map((sz) => (
            <ToonBox
              key={`${sx}-${sz}`}
              pos={[sx * (w * 0.42), 0.025, sz * (d * 0.36)]}
              size={[0.03, 0.05, 0.03]}
              color={WOOD_WALNUT}
              grad={grad3}
            />
          ))
        )}
        {/* Twin tall oak uprights + top hanging bar */}
        {[-1, 1].map((sx) => (
          <ToonBox
            key={sx}
            pos={[sx * postX, topY / 2, 0]}
            size={[0.034, topY, 0.034]}
            color={WOOD_HONEY}
            grad={grad3}
            ink={inkColor}
            edges
          />
        ))}
        <mesh position={[0, topY - 0.02, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.015, 0.015, w * 0.92, 10]} />
          <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
        </mesh>

        {/* 2 suspended macrame hanging planters with trailing vines */}
        {(
          [
            { px: -w * 0.2, py: h * 0.62, potCol: '#EFE6D5', vineLen: 0.22 },
            { px: w * 0.19, py: h * 0.52, potCol: TERRACOTTA, vineLen: 0.18 },
          ] as const
        ).map((hp, idx) => (
          <group key={idx} position={[hp.px, 0, 0]}>
            {/* Hanging cords */}
            {[-0.045, 0.045].map((cx, ci) => (
              <mesh key={ci} position={[cx, (topY + hp.py) / 2, 0]} castShadow>
                <cylinderGeometry args={[0.004, 0.004, topY - hp.py - 0.02, 6]} />
                <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
              </mesh>
            ))}
            {/* Hanging ceramic pot */}
            <mesh position={[0, hp.py, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.068, 0.048, 0.095, 14]} />
              <meshToonMaterial color={hp.potCol} gradientMap={grad3} />
              <Edges threshold={28} color={inkColor} scale={1.004} />
            </mesh>
            {/* Bushy foliage crown */}
            <mesh position={[0, hp.py + 0.065, 0]} castShadow>
              <dodecahedronGeometry args={[0.078, 1]} />
              <meshToonMaterial color={idx === 0 ? leafTint : LEAF_LIGHT} gradientMap={grad4} />
            </mesh>
            {/* Cascading trailing anime vine droplets */}
            {[0, 1, 2, 3].map((vi) => {
              const ang = (vi / 4) * Math.PI * 2 + idx * 0.7;
              return (
                <group key={vi} rotation={[0, ang, 0]}>
                  <mesh position={[0.068, hp.py - hp.vineLen * 0.25, 0]} castShadow>
                    <sphereGeometry args={[0.026, 8, 6]} />
                    <meshToonMaterial color={LEAF_DARK} gradientMap={grad4} />
                  </mesh>
                  <mesh position={[0.074, hp.py - hp.vineLen * 0.65, 0.01]} castShadow>
                    <sphereGeometry args={[0.022, 8, 6]} />
                    <meshToonMaterial color={LEAF_LIGHT} gradientMap={grad4} />
                  </mesh>
                </group>
              );
            })}
          </group>
        ))}

        {/* 2 potted plants on base tray */}
        {(
          [
            { px: -w * 0.22, potCol: '#7B938B', hLeaf: 0.22 },
            { px: w * 0.21, potCol: '#E5D8C3', hLeaf: 0.17 },
          ] as const
        ).map((bp, i) => (
          <group key={i} position={[bp.px, baseY + 0.02, 0.02]}>
            <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.068, 0.052, 0.12, 12]} />
              <meshToonMaterial color={bp.potCol} gradientMap={grad3} />
            </mesh>
            <mesh position={[0, 0.12 + bp.hLeaf * 0.45, 0]} castShadow>
              <dodecahedronGeometry args={[0.085, 1]} />
              <meshToonMaterial color={i === 0 ? LEAF_DARK : leafTint} gradientMap={grad4} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  if (variant === 'cactus-trio') {
    const stands = [
      { x: -w * 0.28, z: 0.02, sh: h * 0.34, r: 0.085 },
      { x: 0, z: -0.02, sh: h * 0.5, r: 0.095 },
      { x: w * 0.28, z: 0.03, sh: h * 0.24, r: 0.082 },
    ] as const;

    return (
      <group>
        {/* 3 stepped wooden plant stool pedestals */}
        {stands.map((st, idx) => (
          <group key={idx} position={[st.x, 0, st.z]}>
            {[0, 1, 2].map((li) => {
              const ang = (li / 3) * Math.PI * 2 + 0.4;
              return (
                <mesh
                  key={li}
                  position={[Math.cos(ang) * st.r * 0.72, st.sh / 2, Math.sin(ang) * st.r * 0.72]}
                  castShadow
                >
                  <cylinderGeometry args={[0.012, 0.01, st.sh, 8]} />
                  <meshToonMaterial color={WOOD_HONEY} gradientMap={grad3} />
                </mesh>
              );
            })}
            <mesh position={[0, st.sh, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[st.r, st.r, 0.026, 14]} />
              <meshToonMaterial color={WOOD_OAK} gradientMap={grad3} />
              <Edges threshold={28} color={inkColor} scale={1.003} />
            </mesh>
          </group>
        ))}

        {/* Left: Striped terracotta pot + rosette echeveria succulent */}
        <group position={[stands[0].x, stands[0].sh + 0.013, stands[0].z]}>
          <mesh position={[0, 0.055, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.068, 0.052, 0.11, 14]} />
            <meshToonMaterial color={TERRACOTTA} gradientMap={grad3} />
          </mesh>
          {[0, 1, 2, 3, 4, 5].map((pi) => {
            const ang = (pi / 6) * Math.PI * 2;
            return (
              <mesh
                key={pi}
                position={[Math.cos(ang) * 0.04, 0.125, Math.sin(ang) * 0.04]}
                rotation={[Math.sin(ang) * 0.4, ang, -Math.cos(ang) * 0.4]}
                scale={[1.1, 0.45, 0.7]}
                castShadow
              >
                <sphereGeometry args={[0.036, 8, 6]} />
                <meshToonMaterial color={pi % 2 === 0 ? '#79A58C' : '#96BEA3'} gradientMap={grad4} />
              </mesh>
            );
          })}
        </group>

        {/* Center: Tall classic saguaro cactus with twin arms & pink blossom */}
        <group position={[stands[1].x, stands[1].sh + 0.013, stands[1].z]}>
          <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.075, 0.058, 0.12, 14]} />
            <meshToonMaterial color="#EFE6D5" gradientMap={grad3} />
            <Edges threshold={28} color={inkColor} scale={1.003} />
          </mesh>
          <mesh position={[0, 0.25, 0]} castShadow>
            <cylinderGeometry args={[0.042, 0.046, 0.28, 12]} />
            <meshToonMaterial color={LEAF_MID} gradientMap={grad4} />
          </mesh>
          <mesh position={[0, 0.39, 0]} castShadow>
            <sphereGeometry args={[0.042, 10, 8]} />
            <meshToonMaterial color={LEAF_MID} gradientMap={grad4} />
          </mesh>
          {/* Left & right cactus arms */}
          <mesh position={[-0.064, 0.26, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.022, 0.024, 0.05, 8]} />
            <meshToonMaterial color={LEAF_MID} gradientMap={grad4} />
          </mesh>
          <mesh position={[-0.086, 0.31, 0]} castShadow>
            <cylinderGeometry args={[0.022, 0.024, 0.11, 8]} />
            <meshToonMaterial color={LEAF_MID} gradientMap={grad4} />
          </mesh>
          <mesh position={[0.06, 0.22, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.02, 0.022, 0.046, 8]} />
            <meshToonMaterial color={LEAF_DARK} gradientMap={grad4} />
          </mesh>
          <mesh position={[0.08, 0.265, 0]} castShadow>
            <cylinderGeometry args={[0.02, 0.022, 0.09, 8]} />
            <meshToonMaterial color={LEAF_DARK} gradientMap={grad4} />
          </mesh>
          {/* Cute pink desert blossom */}
          <mesh position={[0, 0.435, 0]} castShadow>
            <sphereGeometry args={[0.018, 8, 8]} />
            <meshToonMaterial color="#EB899D" gradientMap={grad3} />
          </mesh>
        </group>

        {/* Right: Round golden barrel cactus with tiny yellow crown flower */}
        <group position={[stands[2].x, stands[2].sh + 0.013, stands[2].z]}>
          <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.068, 0.052, 0.1, 14]} />
            <meshToonMaterial color="#D88E68" gradientMap={grad3} />
          </mesh>
          <mesh position={[0, 0.155, 0]} scale={[1, 0.92, 1]} castShadow>
            <sphereGeometry args={[0.065, 12, 10]} />
            <meshToonMaterial color={LEAF_LIGHT} gradientMap={grad4} />
          </mesh>
          <mesh position={[0, 0.218, 0]} castShadow>
            <sphereGeometry args={[0.016, 8, 8]} />
            <meshToonMaterial color="#F4C95D" gradientMap={grad3} />
          </mesh>
        </group>
      </group>
    );
  }

  // Default: 'tiered-wood' (2-tier honey-oak A-frame ladder stand with 4 plants & copper watering can)
  const lowY = h * 0.34;
  const highY = h * 0.7;

  return (
    <group>
      {/* Twin A-frame honey-oak side ladders */}
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * (w * 0.44), 0, 0]}>
          <ToonBox
            pos={[0, h * 0.47, -d * 0.24]}
            size={[0.028, h * 0.96, 0.028]}
            color={WOOD_HONEY}
            grad={grad3}
            rot={[0.14, 0, 0]}
          />
          <ToonBox
            pos={[0, h * 0.47, d * 0.24]}
            size={[0.028, h * 0.96, 0.028]}
            color={WOOD_HONEY}
            grad={grad3}
            rot={[-0.14, 0, 0]}
          />
        </group>
      ))}
      {/* Lower & upper slatted wooden shelves */}
      <ToonBox
        pos={[0, lowY, 0]}
        size={[w * 0.94, 0.032, d * 0.88]}
        color={WOOD_OAK}
        grad={grad3}
        ink={inkColor}
        edges
      />
      <ToonBox
        pos={[0, highY, 0]}
        size={[w * 0.88, 0.032, d * 0.68]}
        color={WOOD_OAK}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Upper-left terracotta pot with trailing ivy vines */}
      <group position={[-w * 0.22, highY + 0.016, 0]}>
        <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.068, 0.052, 0.12, 12]} />
          <meshToonMaterial color={TERRACOTTA} gradientMap={grad3} />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        <mesh position={[0, 0.15, 0]} castShadow>
          <dodecahedronGeometry args={[0.088, 1]} />
          <meshToonMaterial color={leafTint} gradientMap={grad4} />
        </mesh>
        {[0, 1, 2].map((vi) => (
          <mesh key={vi} position={[-0.04 + vi * 0.035, 0.07 - vi * 0.055, d * 0.24]} castShadow>
            <sphereGeometry args={[0.028, 8, 6]} />
            <meshToonMaterial color={vi % 2 === 0 ? LEAF_LIGHT : LEAF_DARK} gradientMap={grad4} />
          </mesh>
        ))}
      </group>
      {/* Upper-right cream ceramic pot with starburst foliage */}
      <group position={[w * 0.21, highY + 0.016, 0]}>
        <mesh position={[0, 0.055, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.062, 0.05, 0.11, 12]} />
          <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
        </mesh>
        {[0, 1, 2, 3, 4].map((li) => {
          const ang = (li / 5) * Math.PI * 2;
          return (
            <mesh
              key={li}
              position={[Math.cos(ang) * 0.055, 0.17, Math.sin(ang) * 0.055]}
              rotation={[Math.sin(ang) * 0.5, ang, -Math.cos(ang) * 0.5]}
              scale={[1.1, 0.18, 0.55]}
              castShadow
            >
              <sphereGeometry args={[0.065, 8, 6]} />
              <meshToonMaterial color={li % 2 === 0 ? LEAF_DARK : LEAF_LIGHT} gradientMap={grad4} />
            </mesh>
          );
        })}
      </group>
      {/* Lower-left sage pot with plump leafy shrub */}
      <group position={[-w * 0.23, lowY + 0.016, 0.02]}>
        <mesh position={[0, 0.065, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.072, 0.056, 0.13, 12]} />
          <meshToonMaterial color="#7C9684" gradientMap={grad3} />
        </mesh>
        <mesh position={[0, 0.18, 0]} castShadow>
          <dodecahedronGeometry args={[0.095, 1]} />
          <meshToonMaterial color={LEAF_DARK} gradientMap={grad4} />
        </mesh>
        <mesh position={[0.04, 0.22, 0.02]} castShadow>
          <dodecahedronGeometry args={[0.065, 1]} />
          <meshToonMaterial color={LEAF_LIGHT} gradientMap={grad4} />
        </mesh>
      </group>
      {/* Lower-right vintage copper watering can */}
      <group position={[w * 0.2, lowY + 0.016, 0.02]} rotation={[0, -0.45, 0]}>
        <mesh position={[0, 0.06, 0]} castShadow>
          <cylinderGeometry args={[0.048, 0.056, 0.12, 12]} />
          <meshToonMaterial color="#C97D4F" gradientMap={grad3} />
        </mesh>
        <mesh position={[0.07, 0.085, 0]} rotation={[0, 0, -0.78]} castShadow>
          <cylinderGeometry args={[0.009, 0.016, 0.11, 8]} />
          <meshToonMaterial color="#C97D4F" gradientMap={grad3} />
        </mesh>
        <mesh position={[-0.052, 0.07, 0]} castShadow>
          <torusGeometry args={[0.036, 0.008, 6, 12, Math.PI * 1.4]} />
          <meshToonMaterial color="#C97D4F" gradientMap={grad3} />
        </mesh>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 5. VINYL CONSOLE ('turntable-wood' | 'hifi-tower' | 'cassette-shelf')
// ---------------------------------------------------------------------------

function VinylConsoleMesh({ ctx }: { ctx: DecorMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4, lampGlow } = ctx;
  const wood = mixHex(WOOD_WALNUT, color, 0.45);

  if (variant === 'hifi-tower') {
    const legH = 0.05;
    const bodyH = h - legH;
    const wooferR = Math.min(w * 0.26, bodyH * 0.24);
    const midR = wooferR * 0.55;

    return (
      <group>
        {/* Brass acoustic isolation feet */}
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
            position={[sx * (w * 0.38), legH / 2, sz * (d * 0.36)]}
            castShadow
          >
            <cylinderGeometry args={[0.024, 0.012, legH, 10]} />
            <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
          </mesh>
        ))}
        {/* Solid vintage walnut speaker enclosure */}
        <ToonBox
          pos={[0, legH + bodyH / 2, 0]}
          size={[w * 0.92, bodyH, d * 0.9]}
          color={wood}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Recessed matte-charcoal acoustic front baffle */}
        <ToonBox
          pos={[0, legH + bodyH * 0.46, d * 0.44]}
          size={[w * 0.8, bodyH * 0.78, 0.02]}
          color="#2C2B38"
          grad={grad3}
        />
        {/* Left & right or stacked acoustic drivers */}
        <group position={[-w * 0.16, legH + bodyH * 0.34, d * 0.46]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[wooferR, wooferR * 0.92, 0.022, 20]} />
            <meshToonMaterial color="#1F1F29" gradientMap={grad3} />
          </mesh>
          <mesh position={[0, 0, 0.012]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[wooferR * 0.34, wooferR * 0.34, 0.014, 14]} />
            <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
          </mesh>
          <mesh position={[0, 0, 0.012]}>
            <torusGeometry args={[wooferR * 0.95, 0.01, 8, 22]} />
            <meshToonMaterial color="#59576B" gradientMap={grad3} />
          </mesh>
        </group>
        {/* Midrange & tweeter on right */}
        <group position={[w * 0.2, legH + bodyH * 0.48, d * 0.46]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[midR, midR * 0.92, 0.02, 16]} />
            <meshToonMaterial color="#252432" gradientMap={grad3} />
          </mesh>
          <mesh position={[0, 0, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[midR * 0.35, midR * 0.35, 0.01, 12]} />
            <meshToonMaterial color={METAL_CHROME} gradientMap={grad3} />
          </mesh>
          <mesh position={[0, -midR * 1.55, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[midR * 0.52, midR * 0.52, 0.016, 14]} />
            <meshToonMaterial color="#3B3A49" gradientMap={grad3} />
          </mesh>
        </group>
        {/* Upper brushed-silver vintage amp faceplate with warm glowing VU meter */}
        <ToonBox
          pos={[0, legH + bodyH * 0.9, d * 0.445]}
          size={[w * 0.8, bodyH * 0.14, 0.024]}
          color="#D5D0C5"
          grad={grad3}
        />
        <ToonBox
          pos={[-w * 0.14, legH + bodyH * 0.9, d * 0.462]}
          size={[w * 0.34, bodyH * 0.07, 0.008]}
          color="#FFE3A8"
          grad={grad3}
          emissive="#FFB14A"
          emissiveIntensity={0.45 + lampGlow * 0.95}
        />
        {[0, 1, 2].map((ki) => (
          <mesh
            key={ki}
            position={[w * (0.14 + ki * 0.095), legH + bodyH * 0.9, d * 0.465]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[0.018, 0.018, 0.022, 12]} />
            <meshToonMaterial color={METAL_DARK} gradientMap={grad3} />
          </mesh>
        ))}
      </group>
    );
  }

  if (variant === 'cassette-shelf') {
    const legH = 0.12;
    const shelfH = h - legH;
    const shelfWood = mixHex(WOOD_BIRCH, color, 0.3);

    return (
      <group>
        {/* 4 tapered wooden legs */}
        {(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ] as const
        ).map(([sx, sz], i) => (
          <mesh key={i} position={[sx * (w * 0.42), legH / 2, sz * (d * 0.38)]} castShadow>
            <cylinderGeometry args={[0.02, 0.014, legH, 10]} />
            <meshToonMaterial color={WOOD_HONEY} gradientMap={grad3} />
          </mesh>
        ))}
        {/* Open 2-tier wooden media shelf */}
        <ToonBox pos={[0, legH + 0.018, 0]} size={[w, 0.032, d]} color={shelfWood} grad={grad3} ink={inkColor} edges />
        <ToonBox pos={[0, legH + shelfH * 0.52, 0]} size={[w, 0.03, d]} color={shelfWood} grad={grad3} ink={inkColor} edges />
        <ToonBox pos={[0, h - 0.018, 0]} size={[w, 0.032, d]} color={shelfWood} grad={grad3} ink={inkColor} edges />
        {[-1, 1].map((sx) => (
          <ToonBox
            key={sx}
            pos={[sx * (w / 2 - 0.018), legH + shelfH / 2, 0]}
            size={[0.032, shelfH, d]}
            color={shelfWood}
            grad={grad3}
            ink={inkColor}
            edges
          />
        ))}
        {/* Retro lofi boombox / cassette deck on top */}
        <group position={[0, h, 0]}>
          <ToonBox
            pos={[0, 0.1, 0]}
            size={[w * 0.64, 0.18, d * 0.54]}
            color="#EFE6D6"
            grad={grad3}
            ink={inkColor}
            edges
          />
          {/* Left & right circular speaker grilles */}
          {[-1, 1].map((sx) => (
            <mesh
              key={sx}
              position={[sx * (w * 0.2), 0.095, d * 0.275]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <cylinderGeometry args={[0.056, 0.056, 0.012, 16]} />
              <meshToonMaterial color={METAL_DARK} gradientMap={grad3} />
            </mesh>
          ))}
          {/* Center cassette tape window + glowing green tuner strip */}
          <ToonBox
            pos={[0, 0.085, d * 0.275]}
            size={[w * 0.16, 0.075, 0.012]}
            color="#2F2F3D"
            grad={grad3}
          />
          <ToonBox
            pos={[0, 0.15, d * 0.275]}
            size={[w * 0.18, 0.024, 0.01]}
            color="#9BF2C8"
            grad={grad3}
            emissive="#5EEAD4"
            emissiveIntensity={0.35 + lampGlow * 0.9}
          />
          {/* Top carry handle & angled chrome antenna */}
          <ToonBox pos={[0, 0.22, 0]} size={[w * 0.44, 0.018, 0.02]} color={METAL_CHROME} grad={grad3} />
          <mesh position={[w * 0.26, 0.25, -d * 0.18]} rotation={[0, 0, -0.35]}>
            <cylinderGeometry args={[0.004, 0.005, 0.22, 6]} />
            <meshToonMaterial color={METAL_CHROME} gradientMap={grad3} />
          </mesh>
        </group>
        {/* Colorful stacked cassette cases & art books inside shelves */}
        {Array.from({ length: 6 }).map((_, i) => (
          <ToonBox
            key={i}
            pos={[-w * 0.34 + i * (w * 0.11), legH + 0.11, 0.02]}
            size={[0.045, 0.16 + (i % 3) * 0.02, d * 0.65]}
            color={RECORD_COLORS[i % RECORD_COLORS.length] ?? '#C25438'}
            grad={grad3}
          />
        ))}
        {/* Studio headphones resting on middle shelf */}
        <mesh position={[w * 0.22, legH + shelfH * 0.54 + 0.07, 0.02]} castShadow>
          <torusGeometry args={[0.068, 0.014, 8, 16, Math.PI]} />
          <meshToonMaterial color={METAL_DARK} gradientMap={grad3} />
        </mesh>
      </group>
    );
  }

  // Default: 'turntable-wood' (wooden credenza + spinning vinyl turntable + stacked records)
  const legH = 0.18;
  const cabH = Math.max(0.42, h - legH - 0.14);
  const topY = legH + cabH;
  const recordCount = 10;

  return (
    <group>
      {/* 4 splayed mid-century walnut legs */}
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
          position={[sx * (w * 0.42), legH / 2, sz * (d * 0.36)]}
          rotation={[sz * 0.08, 0, -sx * 0.08]}
          castShadow
        >
          <cylinderGeometry args={[0.02, 0.013, legH, 10]} />
          <meshToonMaterial color={tintHex(wood, -0.1)} gradientMap={grad3} />
        </mesh>
      ))}
      {/* Main credenza shell */}
      <ToonBox pos={[0, legH + 0.018, 0]} size={[w, 0.036, d]} color={wood} grad={grad3} ink={inkColor} edges />
      <ToonBox pos={[0, topY - 0.018, 0]} size={[w, 0.036, d]} color={tintHex(wood, 0.06)} grad={grad3} ink={inkColor} edges />
      <ToonBox pos={[0, legH + cabH / 2, -d / 2 + 0.015]} size={[w - 0.03, cabH, 0.026]} color={tintHex(wood, -0.12)} grad={grad3} />
      {[-1, 1].map((sx) => (
        <ToonBox
          key={sx}
          pos={[sx * (w / 2 - 0.018), legH + cabH / 2, 0]}
          size={[0.036, cabH, d]}
          color={wood}
          grad={grad3}
          ink={inkColor}
          edges
        />
      ))}
      {/* Center divider */}
      <ToonBox
        pos={[w * 0.16, legH + cabH / 2, 0]}
        size={[0.026, cabH - 0.04, d - 0.04]}
        color={tintHex(wood, -0.05)}
        grad={grad3}
      />
      {/* Right closed drawer / door with brass knob */}
      <ToonBox
        pos={[w * 0.33, legH + cabH / 2, d / 2 - 0.022]}
        size={[w * 0.3, cabH - 0.06, 0.024]}
        color={tintHex(wood, 0.1)}
        grad={grad3}
        ink={inkColor}
        edges
      />
      <mesh position={[w * 0.24, legH + cabH / 2, d / 2 + 0.006]} castShadow>
        <sphereGeometry args={[0.016, 10, 8]} />
        <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
      </mesh>
      {/* Colorful upright & gently leaning vinyl record sleeves in left cubby */}
      {Array.from({ length: recordCount }).map((_, idx) => {
        const spanW = w * 0.56;
        const rx = -w * 0.42 + (idx / Math.max(1, recordCount - 1)) * spanW;
        const lean = idx === recordCount - 1 ? -0.16 : 0;
        return (
          <ToonBox
            key={idx}
            pos={[rx, legH + 0.04 + (cabH - 0.12) / 2, 0.02]}
            size={[0.018, cabH - 0.12, d * 0.76]}
            color={RECORD_COLORS[idx % RECORD_COLORS.length] ?? '#C25438'}
            grad={grad3}
            rot={[0, 0, lean]}
          />
        );
      })}
      {/* Turntable deck on top left/center */}
      <group position={[-w * 0.1, topY, 0.01]}>
        <ToonBox
          pos={[0, 0.032, 0]}
          size={[Math.min(w * 0.58, 0.44), 0.056, Math.min(d * 0.82, 0.34)]}
          color={WOOD_HONEY}
          grad={grad3}
          ink={inkColor}
          edges
        />
        {/* Metallic platter & black vinyl LP disc */}
        <mesh position={[-0.03, 0.068, 0]} castShadow>
          <cylinderGeometry args={[0.135, 0.138, 0.014, 22]} />
          <meshToonMaterial color={METAL_CHROME} gradientMap={grad3} />
        </mesh>
        <mesh position={[-0.03, 0.078, 0]} castShadow>
          <cylinderGeometry args={[0.128, 0.128, 0.008, 22]} />
          <meshToonMaterial color="#1E1D27" gradientMap={grad3} />
        </mesh>
        {/* Warm coral center record label */}
        <mesh position={[-0.03, 0.084, 0]}>
          <cylinderGeometry args={[0.042, 0.042, 0.004, 14]} />
          <meshToonMaterial color="#D96846" gradientMap={grad3} />
        </mesh>
        {/* Silver tonearm & gimbal pivot */}
        <mesh position={[0.14, 0.078, -0.09]} castShadow>
          <cylinderGeometry args={[0.018, 0.02, 0.032, 10]} />
          <meshToonMaterial color={METAL_CHROME} gradientMap={grad3} />
        </mesh>
        <ToonBox
          pos={[0.1, 0.092, -0.005]}
          size={[0.01, 0.008, 0.18]}
          color={METAL_CHROME}
          grad={grad3}
          rot={[0, 0.34, 0]}
        />
        {/* Translucent propped acrylic dust lid */}
        <ToonBox
          pos={[0, 0.15, -0.14]}
          size={[Math.min(w * 0.56, 0.42), 0.2, 0.008]}
          color="#F5FAFF"
          grad={grad3}
          transparent
          opacity={0.28}
          rot={[-0.42, 0, 0]}
          castShadow={false}
        />
      </group>
      {/* "Now Playing" record sleeve leaning on right top */}
      <ToonBox
        pos={[w * 0.32, topY + 0.11, -0.02]}
        size={[0.2, 0.21, 0.012]}
        color="#E5A25D"
        grad={grad4}
        rot={[-0.18, -0.22, 0]}
        ink={inkColor}
        edges
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 6. GUITAR STAND ('acoustic-wood' | 'electric-indie' | 'ukulele-duo')
// ---------------------------------------------------------------------------

function GuitarStandMesh({ ctx }: { ctx: DecorMeshContext }) {
  const { w, h, color, variant, inkColor, grad3, grad4, lampGlow } = ctx;

  if (variant === 'electric-indie') {
    const bodyCol = mixHex(color, '#92C7B8', 0.22);
    return (
      <group>
        {/* Left: Electric guitar on compact stand */}
        <group position={[-w * 0.16, 0, 0.02]}>
          {/* Matte-black A-frame cradle */}
          {[-1, 1].map((sx) => (
            <ToonBox
              key={sx}
              pos={[sx * 0.085, 0.18, -0.02]}
              size={[0.016, 0.36, 0.016]}
              color={METAL_DARK}
              grad={grad3}
              rot={[0.22, 0, -sx * 0.15]}
            />
          ))}
          <ToonBox pos={[0, 0.08, 0.04]} size={[0.16, 0.016, 0.09]} color={METAL_DARK} grad={grad3} />
          {/* Tilted solid-body indie electric guitar */}
          <group position={[0, 0.09, 0.01]} rotation={[-0.14, 0.08, 0]}>
            {/* Offset twin-cutaway body */}
            <mesh position={[0, 0.19, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1.02, 1, 1.18]} castShadow receiveShadow>
              <cylinderGeometry args={[0.135, 0.135, 0.042, 18]} />
              <meshToonMaterial color={bodyCol} gradientMap={grad4} />
              <Edges threshold={28} color={inkColor} scale={1.004} />
            </mesh>
            <mesh position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[0.92, 1, 0.95]} castShadow>
              <cylinderGeometry args={[0.105, 0.105, 0.04, 16]} />
              <meshToonMaterial color={bodyCol} gradientMap={grad4} />
            </mesh>
            {/* Cream pickguard */}
            <mesh position={[0.022, 0.24, 0.023]} rotation={[Math.PI / 2, 0, 0]} scale={[0.8, 1, 1.1]}>
              <cylinderGeometry args={[0.085, 0.085, 0.005, 16]} />
              <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
            </mesh>
            {/* 3 single-coil pickups & chrome bridge */}
            {[0.17, 0.23, 0.29].map((py, pi) => (
              <ToonBox key={pi} pos={[0, py, 0.028]} size={[0.068, 0.016, 0.008]} color="#FFFDF7" grad={grad3} />
            ))}
            <ToonBox pos={[0, 0.125, 0.027]} size={[0.072, 0.026, 0.008]} color={METAL_CHROME} grad={grad3} />
            {/* Maple neck & fretboard */}
            <ToonBox pos={[0, 0.62, 0.006]} size={[0.046, 0.46, 0.022]} color={WOOD_BIRCH} grad={grad3} ink={inkColor} edges />
            <ToonBox pos={[0, 0.62, 0.018]} size={[0.042, 0.44, 0.006]} color={WOOD_WALNUT} grad={grad3} />
            {/* Asymmetrical headstock + 6 inline tuners */}
            <ToonBox pos={[0.008, 0.9, 0.004]} size={[0.068, 0.14, 0.018]} color={WOOD_BIRCH} grad={grad3} rot={[0, 0, -0.06]} />
            {[0, 1, 2, 3, 4, 5].map((ti) => (
              <mesh key={ti} position={[-0.032, 0.85 + ti * 0.02, 0.004]}>
                <sphereGeometry args={[0.008, 6, 6]} />
                <meshToonMaterial color={METAL_CHROME} gradientMap={grad3} />
              </mesh>
            ))}
          </group>
        </group>

        {/* Right: Compact vintage tweed mini practice amp */}
        <group position={[w * 0.24, 0, -0.02]} rotation={[0, -0.24, 0]}>
          <ToonBox
            pos={[0, 0.15, 0]}
            size={[0.21, 0.26, 0.15]}
            color="#D7BE92"
            grad={grad3}
            ink={inkColor}
            edges
          />
          <ToonBox pos={[0, 0.13, 0.077]} size={[0.175, 0.17, 0.008]} color="#7D6248" grad={grad3} />
          <ToonBox pos={[0, 0.24, 0.077]} size={[0.175, 0.036, 0.008]} color={METAL_DARK} grad={grad3} />
          {/* Glowing amber-red power pilot LED */}
          <mesh position={[-0.065, 0.24, 0.084]}>
            <sphereGeometry args={[0.008, 8, 8]} />
            <meshToonMaterial
              color="#FF6B57"
              gradientMap={grad3}
              emissive="#FF5533"
              emissiveIntensity={0.6 + lampGlow * 1.2}
            />
          </mesh>
          {/* Top leather carry strap */}
          <ToonBox pos={[0, 0.292, 0]} size={[0.09, 0.014, 0.024]} color={WOOD_WALNUT} grad={grad3} />
        </group>
      </group>
    );
  }

  if (variant === 'ukulele-duo') {
    const stoolH = Math.min(h * 0.45, 0.46);
    const wood = mixHex(WOOD_HONEY, color, 0.35);

    return (
      <group>
        {/* Left: Compact parlor guitar / baritone ukulele on wooden stand */}
        <group position={[-w * 0.2, 0, 0]}>
          <ToonBox pos={[0, 0.12, -0.03]} size={[0.14, 0.24, 0.018]} color={WOOD_WALNUT} grad={grad3} rot={[0.25, 0, 0]} />
          <group position={[0, 0.06, 0.02]} rotation={[-0.14, 0.14, 0]}>
            <mesh position={[0, 0.16, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.115, 0.115, 0.068, 18]} />
              <meshToonMaterial color={wood} gradientMap={grad4} />
              <Edges threshold={28} color={inkColor} scale={1.003} />
            </mesh>
            <mesh position={[0, 0.3, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.088, 0.088, 0.066, 16]} />
              <meshToonMaterial color={wood} gradientMap={grad4} />
            </mesh>
            <mesh position={[0, 0.26, 0.036]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.036, 0.036, 0.005, 14]} />
              <meshToonMaterial color="#2C211C" gradientMap={grad3} />
            </mesh>
            <ToonBox pos={[0, 0.56, 0.018]} size={[0.04, 0.36, 0.022]} color={WOOD_WALNUT} grad={grad3} />
            <ToonBox pos={[0, 0.77, 0.014]} size={[0.058, 0.095, 0.018]} color={WOOD_WALNUT} grad={grad3} />
          </group>
        </group>

        {/* Right: 3-legged round honey-oak musician stool with chord book */}
        <group position={[w * 0.22, 0, 0.02]}>
          {[0, 1, 2].map((li) => {
            const ang = (li / 3) * Math.PI * 2 + 0.3;
            return (
              <mesh
                key={li}
                position={[Math.cos(ang) * 0.085, stoolH / 2, Math.sin(ang) * 0.085]}
                rotation={[Math.sin(ang) * 0.1, 0, -Math.cos(ang) * 0.1]}
                castShadow
              >
                <cylinderGeometry args={[0.015, 0.012, stoolH, 8]} />
                <meshToonMaterial color={WOOD_HONEY} gradientMap={grad3} />
              </mesh>
            );
          })}
          <mesh position={[0, stoolH, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.125, 0.12, 0.034, 16]} />
            <meshToonMaterial color={WOOD_OAK} gradientMap={grad3} />
            <Edges threshold={26} color={inkColor} scale={1.003} />
          </mesh>
          <ToonBox
            pos={[0, stoolH + 0.025, 0]}
            size={[0.13, 0.018, 0.16]}
            color={LINEN_CREAM}
            grad={grad3}
            rot={[0, -0.25, 0]}
          />
        </group>
      </group>
    );
  }

  // Default: 'acoustic-wood' (figure-8 dreadnought acoustic guitar on A-frame stand)
  const topWood = mixHex('#E4BA82', color, 0.35);
  const sideWood = mixHex(WOOD_WALNUT, color, 0.2);

  return (
    <group>
      {/* Tubular matte-black A-frame stand */}
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <ToonBox
            pos={[sx * 0.11, 0.21, 0.02]}
            size={[0.018, 0.42, 0.018]}
            color={METAL_DARK}
            grad={grad3}
            rot={[-0.22, 0, -sx * 0.16]}
          />
          <ToonBox
            pos={[sx * 0.11, 0.21, -0.1]}
            size={[0.018, 0.42, 0.018]}
            color={METAL_DARK}
            grad={grad3}
            rot={[0.26, 0, -sx * 0.16]}
          />
          <ToonBox
            pos={[sx * 0.1, 0.065, 0.08]}
            size={[0.022, 0.022, 0.12]}
            color={METAL_DARK}
            grad={grad3}
          />
        </group>
      ))}

      {/* Curved figure-8 acoustic guitar resting gently tilted back */}
      <group position={[0, 0.075, 0.02]} rotation={[-0.15, 0, 0]}>
        {/* Lower bout (mahogany sides + spruce soundboard face) */}
        <mesh position={[0, 0.17, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.165, 0.165, 0.095, 22]} />
          <meshToonMaterial color={sideWood} gradientMap={grad4} />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        <mesh position={[0, 0.17, 0.048]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.156, 0.156, 0.006, 20]} />
          <meshToonMaterial color={topWood} gradientMap={grad4} />
        </mesh>
        {/* Upper bout */}
        <mesh position={[0, 0.36, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.126, 0.126, 0.092, 20]} />
          <meshToonMaterial color={sideWood} gradientMap={grad4} />
        </mesh>
        <mesh position={[0, 0.36, 0.047]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.118, 0.118, 0.006, 18]} />
          <meshToonMaterial color={topWood} gradientMap={grad4} />
        </mesh>
        {/* Dark circular soundhole + rosette ring + bridge + pickguard */}
        <mesh position={[0, 0.31, 0.052]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.048, 0.048, 0.005, 16]} />
          <meshToonMaterial color="#241B17" gradientMap={grad3} />
        </mesh>
        <mesh position={[0, 0.31, 0.054]}>
          <torusGeometry args={[0.055, 0.005, 6, 18]} />
          <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
        </mesh>
        <ToonBox pos={[0, 0.16, 0.054]} size={[0.11, 0.022, 0.01]} color={WOOD_WALNUT} grad={grad3} />
        <mesh position={[0.056, 0.25, 0.053]} scale={[0.65, 1.05, 0.2]}>
          <sphereGeometry args={[0.048, 10, 8]} />
          <meshToonMaterial color="#5E3524" gradientMap={grad3} />
        </mesh>
        {/* Slender neck, rosewood fretboard & headstock with 6 brass tuners */}
        <ToonBox pos={[0, 0.65, 0.026]} size={[0.048, 0.44, 0.024]} color={WOOD_WALNUT} grad={grad3} ink={inkColor} edges />
        <ToonBox pos={[0, 0.65, 0.04]} size={[0.042, 0.43, 0.006]} color="#3A2822" grad={grad3} />
        <ToonBox pos={[0, 0.91, 0.018]} size={[0.072, 0.13, 0.02]} color={WOOD_WALNUT} grad={grad3} rot={[-0.14, 0, 0]} />
        {[-1, 1].map((sx) =>
          [0, 1, 2].map((ti) => (
            <mesh key={`${sx}-${ti}`} position={[sx * 0.044, 0.87 + ti * 0.032, 0.018]}>
              <sphereGeometry args={[0.009, 6, 6]} />
              <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
            </mesh>
          ))
        )}
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 7. CAT TREE ('cozy-condo' | 'wood-perch')
// ---------------------------------------------------------------------------

function CatTreeMesh({ ctx }: { ctx: DecorMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;
  const sisal = '#C8AC7E';

  if (variant === 'wood-perch') {
    const midY = h * 0.5;
    const topY = h - 0.12;
    const cushionCol = mixHex('#D88C6F', color, 0.35);

    return (
      <group>
        {/* Solid birch floor plinth */}
        <ToonBox pos={[0, 0.022, 0]} size={[w * 0.94, 0.044, d * 0.94]} color={WOOD_BIRCH} grad={grad3} ink={inkColor} edges />
        {/* 2 oak & sisal vertical posts */}
        <mesh position={[-w * 0.25, topY / 2, -d * 0.15]} castShadow receiveShadow>
          <cylinderGeometry args={[0.042, 0.042, topY, 12]} />
          <meshToonMaterial color={sisal} gradientMap={grad3} />
        </mesh>
        <mesh position={[w * 0.25, midY / 2, d * 0.1]} castShadow receiveShadow>
          <cylinderGeometry args={[0.036, 0.036, midY, 12]} />
          <meshToonMaterial color={WOOD_OAK} gradientMap={grad3} />
        </mesh>
        {/* Curved linen cat hammock slung at mid-height */}
        <group position={[0, midY, 0]}>
          {[-1, 1].map((sz) => (
            <ToonBox
              key={sz}
              pos={[0, 0.02, sz * (d * 0.24)]}
              size={[w * 0.72, 0.028, 0.028]}
              color={WOOD_OAK}
              grad={grad3}
            />
          ))}
          <mesh position={[0, -0.02, 0]} scale={[w * 0.34 / 0.16, 0.42, d * 0.22 / 0.16]} castShadow receiveShadow>
            <sphereGeometry args={[0.16, 14, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55]} />
            <meshToonMaterial color={LINEN_CREAM} gradientMap={grad4} side={THREE.DoubleSide} />
          </mesh>
        </group>
        {/* Top wooden lookout platform + round washable cushion */}
        <mesh position={[-w * 0.12, topY, -d * 0.08]} castShadow receiveShadow>
          <cylinderGeometry args={[Math.min(w, d) * 0.38, Math.min(w, d) * 0.36, 0.034, 18]} />
          <meshToonMaterial color={WOOD_OAK} gradientMap={grad3} />
          <Edges threshold={26} color={inkColor} scale={1.003} />
        </mesh>
        <mesh position={[-w * 0.12, topY + 0.04, -d * 0.08]} castShadow receiveShadow>
          <cylinderGeometry args={[Math.min(w, d) * 0.34, Math.min(w, d) * 0.35, 0.05, 18]} />
          <meshToonMaterial color={cushionCol} gradientMap={grad4} />
        </mesh>
        {/* Tiny ceramic food bowl on base */}
        <mesh position={[w * 0.2, 0.068, -d * 0.22]} castShadow>
          <cylinderGeometry args={[0.056, 0.048, 0.046, 12]} />
          <meshToonMaterial color="#E6DDD0" gradientMap={grad3} />
        </mesh>
      </group>
    );
  }

  // Default: 'cozy-condo' (plush 2-tier condo + sisal posts + bolster top perch + dangling pom-pom)
  const fleece = mixHex('#EFE6D8', color, 0.4);
  const accentPad = tintHex(mixHex('#D4846A', color, 0.25), 0.05);
  const condoH = Math.min(h * 0.3, 0.38);
  const midY = h * 0.56;
  const topY = h - 0.14;
  const perchR = Math.min(w, d) * 0.36;

  return (
    <group>
      {/* Plush carpeted base platform */}
      <ToonBox pos={[0, 0.022, 0]} size={[w * 0.94, 0.044, d * 0.94]} color={fleece} grad={grad4} ink={inkColor} edges />
      {/* Cozy cat condo cubby box on lower-left */}
      <group position={[-w * 0.12, 0.044 + condoH / 2, -d * 0.08]}>
        <ToonBox
          pos={[0, 0, 0]}
          size={[w * 0.56, condoH, d * 0.54]}
          color={fleece}
          grad={grad4}
          ink={inkColor}
          edges
        />
        {/* Dark round cat entrance cutout on +Z */}
        <mesh position={[0, -0.02, d * 0.274]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[condoH * 0.28, condoH * 0.28, 0.008, 16]} />
          <meshToonMaterial color="#342C36" gradientMap={grad3} />
        </mesh>
        {/* Cute plush cat ears crowning cubby roof */}
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[sx * 0.08, condoH / 2 + 0.032, d * 0.18]} castShadow>
            <coneGeometry args={[0.036, 0.068, 4]} />
            <meshToonMaterial color={fleece} gradientMap={grad4} />
          </mesh>
        ))}
      </group>
      {/* Sisal-wrapped scratching posts */}
      <mesh position={[w * 0.24, midY / 2, d * 0.14]} castShadow receiveShadow>
        <cylinderGeometry args={[0.046, 0.046, midY, 14]} />
        <meshToonMaterial color={sisal} gradientMap={grad3} />
      </mesh>
      <mesh position={[-w * 0.14, (condoH + topY) / 2, -d * 0.08]} castShadow receiveShadow>
        <cylinderGeometry args={[0.048, 0.048, topY - condoH, 14]} />
        <meshToonMaterial color={sisal} gradientMap={grad3} />
      </mesh>
      {/* Mid-level jumping shelf */}
      <ToonBox
        pos={[w * 0.16, midY, d * 0.1]}
        size={[w * 0.46, 0.034, d * 0.46]}
        color={fleece}
        grad={grad4}
        ink={inkColor}
        edges
      />
      {/* Top perch platform + plush bolster donut rim */}
      <mesh position={[-w * 0.14, topY, -d * 0.08]} castShadow receiveShadow>
        <cylinderGeometry args={[perchR, perchR * 0.96, 0.036, 18]} />
        <meshToonMaterial color={fleece} gradientMap={grad4} />
        <Edges threshold={26} color={inkColor} scale={1.003} />
      </mesh>
      <mesh position={[-w * 0.14, topY + 0.055, -d * 0.08]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <torusGeometry args={[perchR * 0.84, 0.048, 10, 20]} />
        <meshToonMaterial color={fleece} gradientMap={grad4} />
      </mesh>
      <mesh position={[-w * 0.14, topY + 0.035, -d * 0.08]} receiveShadow>
        <cylinderGeometry args={[perchR * 0.72, perchR * 0.72, 0.032, 16]} />
        <meshToonMaterial color={accentPad} gradientMap={grad4} />
      </mesh>
      {/* Dangling pom-pom toy ball */}
      <mesh position={[-w * 0.14 + perchR * 0.78, topY - 0.11, -d * 0.08 + perchR * 0.45]}>
        <cylinderGeometry args={[0.004, 0.004, 0.18, 6]} />
        <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
      </mesh>
      <mesh position={[-w * 0.14 + perchR * 0.78, topY - 0.21, -d * 0.08 + perchR * 0.45]} castShadow>
        <sphereGeometry args={[0.032, 10, 8]} />
        <meshToonMaterial color={accentPad} gradientMap={grad4} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 8. ART EASEL ('studio-canvas' | 'gallery-lean')
// ---------------------------------------------------------------------------

function ArtEaselMesh({ ctx }: { ctx: DecorMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4, lampGlow } = ctx;
  const wood = mixHex(WOOD_HONEY, color, 0.3);

  if (variant === 'gallery-lean') {
    const frameW = w * 0.88;
    const frameH = h * 0.88;
    const tilt = -0.14;

    return (
      <group>
        {/* Discrete wooden floor wedge prop behind canvas */}
        <ToonBox pos={[0, 0.14, -d * 0.22]} size={[frameW * 0.55, 0.28, 0.026]} color={WOOD_OAK} grad={grad3} rot={[0.35, 0, 0]} />
        {/* Large oversized framed statement canvas leaning casually */}
        <group position={[0, frameH / 2 + 0.01, d * 0.06]} rotation={[tilt, 0, 0]}>
          <ToonBox pos={[0, 0, 0]} size={[frameW, frameH, 0.036]} color={wood} grad={grad3} ink={inkColor} edges />
          {/* Warm cream gallery canvas */}
          <ToonBox pos={[0, 0, 0.018]} size={[frameW - 0.07, frameH - 0.07, 0.01]} color="#FBF6EB" grad={grad3} />
          {/* Mid-century botanical anime painting composition */}
          <ToonBox pos={[-frameW * 0.06, -frameH * 0.08, 0.025]} size={[frameW * 0.46, frameH * 0.48, 0.004]} color="#D67C5A" grad={grad4} castShadow={false} />
          <mesh position={[frameW * 0.12, frameH * 0.18, 0.026]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[frameW * 0.16, frameW * 0.16, 0.004, 18]} />
            <meshToonMaterial color="#EBB85E" gradientMap={grad3} />
          </mesh>
          <mesh position={[-frameW * 0.12, frameH * 0.08, 0.027]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[frameW * 0.12, frameW * 0.12, 0.004, 16]} />
            <meshToonMaterial color="#3B4968" gradientMap={grad3} />
          </mesh>
          <ToonBox pos={[frameW * 0.16, -frameH * 0.14, 0.027]} size={[frameW * 0.2, frameH * 0.34, 0.004]} color="#6E9475" grad={grad4} rot={[0, 0, 0.14]} castShadow={false} />
        </group>
        {/* Floor sketchbook stack beside lower right */}
        <ToonBox pos={[w * 0.26, 0.022, d * 0.3]} size={[0.18, 0.04, 0.22]} color="#EAE0CE" grad={grad3} rot={[0, 0.18, 0]} />
        <ToonBox pos={[w * 0.25, 0.056, d * 0.3]} size={[0.16, 0.03, 0.2]} color="#C86141" grad={grad3} rot={[0, -0.1, 0]} />
      </group>
    );
  }

  // Default: 'studio-canvas' (A-frame tripod easel + Shinkai sunset anime canvas + paint palette tray)
  const ledgeY = h * 0.4;
  const canvasW = Math.min(w * 0.84, 0.54);
  const canvasH = Math.min(h * 0.46, 0.68);

  return (
    <group>
      {/* 2 splayed front A-frame oak legs */}
      {[-1, 1].map((sx) => (
        <ToonBox
          key={sx}
          pos={[sx * (w * 0.24), h * 0.48, d * 0.1]}
          size={[0.032, h * 0.98, 0.032]}
          color={wood}
          grad={grad3}
          rot={[-0.14, 0, sx * 0.14]}
          ink={inkColor}
          edges
        />
      ))}
      {/* Rear hinged support leg */}
      <ToonBox
        pos={[0, h * 0.46, -d * 0.2]}
        size={[0.03, h * 0.96, 0.03]}
        color={tintHex(wood, -0.08)}
        grad={grad3}
        rot={[0.3, 0, 0]}
      />
      {/* Center mast & top canvas clamp */}
      <ToonBox pos={[0, h * 0.56, d * 0.06]} size={[0.034, h * 0.78, 0.026]} color={wood} grad={grad3} rot={[-0.14, 0, 0]} />
      <ToonBox pos={[0, ledgeY + canvasH + 0.04, -0.02]} size={[0.1, 0.036, 0.048]} color={WOOD_WALNUT} grad={grad3} />

      {/* Horizontal paint ledge tray */}
      <ToonBox
        pos={[0, ledgeY, d * 0.16]}
        size={[w * 0.86, 0.03, 0.085]}
        color={WOOD_OAK}
        grad={grad3}
        ink={inkColor}
        edges
      />
      {/* Paint tubes & brush jar on ledge */}
      <ToonBox pos={[-w * 0.28, ledgeY + 0.026, d * 0.17]} size={[0.07, 0.02, 0.026]} color="#D95D39" grad={grad3} rot={[0, 0.25, 0]} />
      <ToonBox pos={[-w * 0.16, ledgeY + 0.026, d * 0.17]} size={[0.07, 0.02, 0.026]} color="#4B7DA3" grad={grad3} rot={[0, -0.2, 0]} />
      <mesh position={[w * 0.28, ledgeY + 0.055, d * 0.16]} castShadow>
        <cylinderGeometry args={[0.026, 0.022, 0.08, 10]} />
        <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
      </mesh>
      {[0, 1, 2].map((bi) => (
        <mesh key={bi} position={[w * 0.28 + (bi - 1) * 0.012, ledgeY + 0.12, d * 0.16]} rotation={[0, 0, (bi - 1) * 0.18]}>
          <cylinderGeometry args={[0.004, 0.004, 0.12, 6]} />
          <meshToonMaterial color={bi === 1 ? '#C2411D' : WOOD_WALNUT} gradientMap={grad3} />
        </mesh>
      ))}

      {/* Framed Makoto Shinkai / Ghibli sunset anime landscape canvas */}
      <group position={[0, ledgeY + canvasH * 0.5 + 0.02, d * 0.08]} rotation={[-0.14, 0, 0]}>
        <ToonBox pos={[0, 0, 0]} size={[canvasW, canvasH, 0.026]} color={WOOD_OAK} grad={grad3} ink={inkColor} edges />
        {/* Twilight upper sky */}
        <ToonBox pos={[0, canvasH * 0.24, 0.015]} size={[canvasW - 0.04, canvasH * 0.44, 0.004]} color="#6E8BC4" grad={grad3} castShadow={false} />
        {/* Golden apricot sunset horizon */}
        <ToonBox pos={[0, -canvasH * 0.04, 0.016]} size={[canvasW - 0.04, canvasH * 0.26, 0.004]} color="#F5B278" grad={grad3} castShadow={false} />
        {/* Glowing golden sun */}
        <mesh position={[canvasW * 0.12, canvasH * 0.04, 0.019]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[canvasW * 0.11, canvasW * 0.11, 0.004, 18]} />
          <meshToonMaterial
            color="#FFF2B8"
            gradientMap={grad3}
            emissive="#FFD076"
            emissiveIntensity={0.28 + lampGlow * 0.5}
          />
        </mesh>
        {/* Fluffy cream anime cloud puffs */}
        <mesh position={[-canvasW * 0.16, canvasH * 0.22, 0.019]} scale={[1.6, 0.55, 0.2]}>
          <sphereGeometry args={[0.048, 10, 8]} />
          <meshToonMaterial color="#FFF6E8" gradientMap={grad3} />
        </mesh>
        {/* Distant indigo mountain & foreground green hills */}
        <ToonBox pos={[-canvasW * 0.1, -canvasH * 0.19, 0.019]} size={[canvasW * 0.65, canvasH * 0.18, 0.004]} color="#4B5682" grad={grad3} rot={[0, 0, 0.1]} castShadow={false} />
        <ToonBox pos={[0, -canvasH * 0.32, 0.021]} size={[canvasW - 0.04, canvasH * 0.26, 0.004]} color="#55845E" grad={grad3} castShadow={false} />
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// 9. WOVEN BASKET ('blanket-basket' | 'plush-hamper' | 'magazine-rack')
// ---------------------------------------------------------------------------

function WovenBasketMesh({ ctx }: { ctx: DecorMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;
  const r = Math.min(w, d) * 0.44;

  if (variant === 'magazine-rack') {
    const rackW = w * 0.9;
    const rackD = d * 0.78;
    const rackH = h * 0.88;
    const wood = mixHex(WOOD_OAK, color, 0.3);

    return (
      <group>
        {/* Wooden base tray */}
        <ToonBox pos={[0, 0.02, 0]} size={[rackW, 0.032, rackD]} color={wood} grad={grad3} ink={inkColor} edges />
        {/* End uprights with top carry handle */}
        {[-1, 1].map((sx) => (
          <ToonBox
            key={sx}
            pos={[sx * (rackW / 2 - 0.016), rackH / 2, 0]}
            size={[0.028, rackH, rackD * 0.9]}
            color={wood}
            grad={grad3}
            ink={inkColor}
            edges
          />
        ))}
        <mesh position={[0, rackH - 0.02, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.014, 0.014, rackW, 10]} />
          <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
        </mesh>
        {/* Slatted front & back retaining rails */}
        {[-1, 1].map((sz) =>
          [0.32, 0.62].map((fy, fi) => (
            <ToonBox
              key={`${sz}-${fi}`}
              pos={[0, rackH * fy, sz * (rackD * 0.44)]}
              size={[rackW, 0.024, 0.018]}
              color={tintHex(wood, 0.06)}
              grad={grad3}
            />
          ))
        )}
        {/* 5 colorful standing magazines & art books */}
        {[0, 1, 2, 3, 4].map((mi) => (
          <ToonBox
            key={mi}
            pos={[-rackW * 0.32 + mi * (rackW * 0.16), rackH * 0.5 + (mi % 2) * 0.025, (mi % 2 - 0.5) * 0.04]}
            size={[0.022, rackH * 0.78 + (mi % 3) * 0.03, rackD * 0.66]}
            color={RECORD_COLORS[mi % RECORD_COLORS.length] ?? '#C25438'}
            grad={grad3}
            rot={[0, 0, (mi - 2) * 0.04]}
            ink={inkColor}
            edges
          />
        ))}
      </group>
    );
  }

  if (variant === 'plush-hamper') {
    const basketH = h * 0.72;
    return (
      <group>
        {/* Two-tone braided cotton rope hamper */}
        <mesh position={[0, basketH * 0.26, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[r * 0.96, r * 0.86, basketH * 0.52, 18]} />
          <meshToonMaterial color={color} gradientMap={grad4} />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        <mesh position={[0, basketH * 0.74, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[r * 1.02, r * 0.96, basketH * 0.48, 18]} />
          <meshToonMaterial color={LINEN_CREAM} gradientMap={grad4} />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        {/* Leather side tab handles */}
        {[-1, 1].map((sx) => (
          <ToonBox
            key={sx}
            pos={[sx * (r * 1.01), basketH * 0.84, 0]}
            size={[0.022, 0.055, 0.07]}
            color={WOOD_WALNUT}
            grad={grad3}
          />
        ))}
        {/* 2 fluffy accent pillows peeking out of hamper */}
        <mesh position={[-r * 0.24, basketH * 1.02, 0.02]} rotation={[0.18, 0.25, 0.24]} scale={[1.1, 0.85, 0.62]} castShadow>
          <sphereGeometry args={[r * 0.56, 12, 10]} />
          <meshToonMaterial color="#8AA68E" gradientMap={grad4} />
        </mesh>
        <mesh position={[r * 0.26, basketH * 1.06, -0.02]} rotation={[-0.14, -0.3, -0.22]} scale={[1.05, 0.88, 0.6]} castShadow>
          <sphereGeometry args={[r * 0.52, 12, 10]} />
          <meshToonMaterial color="#E6B288" gradientMap={grad4} />
        </mesh>
      </group>
    );
  }

  // Default: 'blanket-basket' (warm woven rattan basket with rolled cozy throw blankets)
  const basketH = h * 0.72;
  const rattan = mixHex('#C99B66', color, 0.35);

  return (
    <group>
      {/* Flared woven rattan basket body */}
      <mesh position={[0, basketH / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r * 1.02, r * 0.82, basketH, 18]} />
        <meshToonMaterial color={rattan} gradientMap={grad4} />
        <Edges threshold={28} color={inkColor} scale={1.003} />
      </mesh>
      {/* Woven braid relief rings */}
      {[0.25, 0.55, 0.85].map((f, i) => (
        <mesh key={i} position={[0, basketH * f, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[r * (0.84 + f * 0.18), 0.009, 6, 20]} />
          <meshToonMaterial color={tintHex(rattan, -0.14)} gradientMap={grad3} />
        </mesh>
      ))}
      {/* Twin arched rattan carry handles */}
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[sx * (r * 0.96), basketH + 0.015, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <torusGeometry args={[0.048, 0.011, 6, 14, Math.PI]} />
          <meshToonMaterial color={tintHex(rattan, -0.1)} gradientMap={grad3} />
        </mesh>
      ))}
      {/* 2 plump rolled throw blankets poking cheerfully out */}
      <mesh position={[-r * 0.28, basketH * 0.98, -0.02]} rotation={[0.18, 0, 0.28]} castShadow>
        <cylinderGeometry args={[r * 0.34, r * 0.34, basketH * 0.95, 14]} />
        <meshToonMaterial color={LINEN_CREAM} gradientMap={grad4} />
      </mesh>
      <mesh position={[r * 0.26, basketH * 0.94, 0.03]} rotation={[-0.22, 0, -0.24]} castShadow>
        <cylinderGeometry args={[r * 0.32, r * 0.32, basketH * 0.88, 14]} />
        <meshToonMaterial color="#D47E62" gradientMap={grad4} />
      </mesh>
      {/* Soft knit blanket corner draping over front rim */}
      <ToonBox
        pos={[0, basketH * 0.82, r * 0.98]}
        size={[r * 0.82, basketH * 0.42, 0.032]}
        color={LINEN_CREAM}
        grad={grad4}
        rot={[0.12, 0, 0]}
      />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 10. ROLLING CART ('pastel-trolley' | 'tea-bar')
// ---------------------------------------------------------------------------

function RollingCartMesh({ ctx }: { ctx: DecorMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4 } = ctx;
  const wheelR = 0.022;

  if (variant === 'tea-bar') {
    const lowY = h * 0.26;
    const highY = h * 0.78;
    const wood = mixHex(WOOD_WALNUT, color, 0.22);

    return (
      <group>
        {/* 4 brass caster wheels & tubular vertical frame */}
        {(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ] as const
        ).map(([sx, sz], i) => (
          <group key={i} position={[sx * (w * 0.44), 0, sz * (d * 0.42)]}>
            <mesh position={[0, wheelR, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[wheelR, wheelR, 0.016, 10]} />
              <meshToonMaterial color={METAL_DARK} gradientMap={grad3} />
            </mesh>
            <mesh position={[0, wheelR + (highY + 0.06) / 2, 0]} castShadow>
              <cylinderGeometry args={[0.01, 0.01, highY + 0.06, 8]} />
              <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
            </mesh>
          </group>
        ))}
        {/* Curved brass push-handle on left (-X) */}
        <mesh position={[-w * 0.44, highY + 0.08, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <torusGeometry args={[d * 0.42, 0.01, 8, 16, Math.PI]} />
          <meshToonMaterial color={METAL_BRASS} gradientMap={grad3} />
        </mesh>
        {/* Lower & upper walnut serving trays + brass guard rails */}
        {[lowY, highY].map((ty, idx) => (
          <group key={idx} position={[0, ty, 0]}>
            <ToonBox pos={[0, 0, 0]} size={[w * 0.9, 0.03, d * 0.86]} color={wood} grad={grad3} ink={inkColor} edges />
            {[-1, 1].map((sz) => (
              <ToonBox key={sz} pos={[0, 0.05, sz * (d * 0.42)]} size={[w * 0.88, 0.01, 0.01]} color={METAL_BRASS} grad={grad3} />
            ))}
          </group>
        ))}
        {/* Top tea service: ceramic teapot + 2 porcelain teacups + matcha tin */}
        <group position={[-w * 0.14, highY + 0.015, 0]}>
          <mesh position={[0, 0.058, 0]} scale={[1, 0.84, 1]} castShadow>
            <sphereGeometry args={[0.064, 14, 10]} />
            <meshToonMaterial color={LINEN_CREAM} gradientMap={grad4} />
          </mesh>
          <mesh position={[0, 0.115, 0]} castShadow>
            <sphereGeometry args={[0.016, 8, 8]} />
            <meshToonMaterial color={WOOD_HONEY} gradientMap={grad3} />
          </mesh>
          <mesh position={[0.068, 0.072, 0]} rotation={[0, 0, -0.75]} castShadow>
            <cylinderGeometry args={[0.008, 0.014, 0.065, 8]} />
            <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
          </mesh>
          <mesh position={[-0.058, 0.062, 0]} castShadow>
            <torusGeometry args={[0.032, 0.007, 6, 12, Math.PI * 1.4]} />
            <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
          </mesh>
        </group>
        {[0, 1].map((ci) => (
          <group key={ci} position={[w * (0.14 + ci * 0.14), highY + 0.015, ci === 0 ? -0.05 : 0.06]}>
            <mesh position={[0, 0.006, 0]}>
              <cylinderGeometry args={[0.036, 0.03, 0.008, 12]} />
              <meshToonMaterial color="#EAE0CE" gradientMap={grad3} />
            </mesh>
            <mesh position={[0, 0.028, 0]} castShadow>
              <cylinderGeometry args={[0.024, 0.02, 0.038, 12]} />
              <meshToonMaterial color={ci === 0 ? '#79997E' : '#D9876C'} gradientMap={grad3} />
            </mesh>
          </group>
        ))}
        {/* Bottom shelf carafe & stacked plates */}
        <mesh position={[-w * 0.2, lowY + 0.11, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.044, 0.18, 12]} />
          <meshToonMaterial color="#CFE6F2" gradientMap={grad3} transparent opacity={0.85} />
        </mesh>
        <mesh position={[w * 0.18, lowY + 0.036, 0]} castShadow>
          <cylinderGeometry args={[0.075, 0.07, 0.04, 14]} />
          <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
        </mesh>
      </group>
    );
  }

  // Default: 'pastel-trolley' (3-tier pastel metal utility cart with curved handles & cozy clutter)
  const tier0 = h * 0.18;
  const tier1 = h * 0.48;
  const tier2 = h * 0.78;
  const tiers = [tier0, tier1, tier2] as const;
  const trayH = 0.068;

  return (
    <group>
      {/* 4 caster wheels + twin arched tubular side frames */}
      {[-1, 1].map((sx) => (
        <group key={sx} position={[sx * (w * 0.45), 0, 0]}>
          {[-1, 1].map((sz) => (
            <group key={sz} position={[0, 0, sz * (d * 0.38)]}>
              <mesh position={[0, wheelR, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[wheelR, wheelR, 0.016, 10]} />
                <meshToonMaterial color={METAL_DARK} gradientMap={grad3} />
              </mesh>
              <mesh position={[0, wheelR + (h * 0.84) / 2, 0]} castShadow>
                <cylinderGeometry args={[0.011, 0.011, h * 0.84, 8]} />
                <meshToonMaterial color={tintHex(color, -0.1)} gradientMap={grad3} />
              </mesh>
            </group>
          ))}
          {/* Curved top push-handle arch */}
          <mesh position={[0, h * 0.84 + wheelR, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
            <torusGeometry args={[d * 0.38, 0.011, 8, 16, Math.PI]} />
            <meshToonMaterial color={tintHex(color, -0.1)} gradientMap={grad3} />
          </mesh>
        </group>
      ))}

      {/* 3 deep pastel tray baskets */}
      {tiers.map((ty, idx) => (
        <group key={idx} position={[0, ty, 0]}>
          <ToonBox
            pos={[0, 0, 0]}
            size={[w * 0.88, trayH, d * 0.86]}
            color={color}
            grad={grad3}
            ink={inkColor}
            edges
          />
          <ToonBox
            pos={[0, trayH * 0.25, 0]}
            size={[w * 0.8, trayH * 0.55, d * 0.78]}
            color={tintHex(color, -0.14)}
            grad={grad3}
          />
        </group>
      ))}

      {/* Top tray items: skincare bottle, ceramic jar, tiny succulent */}
      <mesh position={[-w * 0.22, tier2 + 0.085, 0]} castShadow>
        <cylinderGeometry args={[0.026, 0.028, 0.11, 10]} />
        <meshToonMaterial color={LINEN_CREAM} gradientMap={grad3} />
      </mesh>
      <mesh position={[0, tier2 + 0.065, -0.02]} castShadow>
        <cylinderGeometry args={[0.036, 0.034, 0.07, 10]} />
        <meshToonMaterial color="#E6BA8A" gradientMap={grad3} />
      </mesh>
      <group position={[w * 0.22, tier2 + 0.04, 0.02]}>
        <mesh position={[0, 0.026, 0]} castShadow>
          <cylinderGeometry args={[0.032, 0.026, 0.052, 10]} />
          <meshToonMaterial color={TERRACOTTA} gradientMap={grad3} />
        </mesh>
        <mesh position={[0, 0.065, 0]} castShadow>
          <dodecahedronGeometry args={[0.036, 1]} />
          <meshToonMaterial color={LEAF_LIGHT} gradientMap={grad4} />
        </mesh>
      </group>

      {/* Middle tray: standing pastel notebooks */}
      {[0, 1, 2, 3].map((bi) => (
        <ToonBox
          key={bi}
          pos={[-w * 0.24 + bi * 0.052, tier1 + 0.075, 0]}
          size={[0.032, 0.12, d * 0.56]}
          color={RECORD_COLORS[bi % RECORD_COLORS.length] ?? '#C25438'}
          grad={grad3}
        />
      ))}

      {/* Bottom tray: rolled cozy towel & storage caddy */}
      <mesh position={[-w * 0.12, tier0 + 0.06, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.044, 0.044, w * 0.42, 12]} />
        <meshToonMaterial color={LINEN_CREAM} gradientMap={grad4} />
      </mesh>
      <ToonBox pos={[w * 0.22, tier0 + 0.065, 0]} size={[w * 0.26, 0.09, d * 0.58]} color="#DDD2C0" grad={grad3} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// 11. ROOM DIVIDER ('shoji-wood' | 'rattan-arch' | 'slatted-oak')
// ---------------------------------------------------------------------------

function RoomDividerMesh({ ctx }: { ctx: DecorMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4, lampGlow } = ctx;
  const foldAngle = 0.24;
  const panelW = w / (1 + 2 * Math.cos(foldAngle));
  const panelT = Math.min(0.032, d * 0.25);
  const footH = 0.035;
  const panelH = h - footH;
  const zOffset = Math.sin(foldAngle) * panelW * 0.25;

  const panels = [
    { key: 'left', x: -(panelW * 0.5 + Math.cos(foldAngle) * panelW * 0.5), z: zOffset, rotY: foldAngle },
    { key: 'center', x: 0, z: -zOffset, rotY: -foldAngle * 0.25 },
    { key: 'right', x: panelW * 0.5 + Math.cos(foldAngle) * panelW * 0.5, z: zOffset, rotY: -foldAngle },
  ] as const;

  if (variant === 'rattan-arch') {
    const wood = mixHex(WOOD_OAK, color, 0.2);
    const rattan = mixHex('#D8B584', color, 0.25);
    const archR = panelW * 0.42;

    return (
      <group>
        {panels.map((p) => (
          <group key={p.key} position={[p.x, 0, p.z]} rotation={[0, p.rotY, 0]}>
            {/* Outer stiles & bottom rail */}
            {[-1, 1].map((sx) => (
              <ToonBox
                key={sx}
                pos={[sx * (panelW / 2 - 0.018), (panelH - archR * 0.5) / 2 + footH, 0]}
                size={[0.032, panelH - archR * 0.5, panelT]}
                color={wood}
                grad={grad3}
                ink={inkColor}
                edges
              />
            ))}
            <ToonBox pos={[0, footH + 0.04, 0]} size={[panelW, 0.075, panelT]} color={wood} grad={grad3} />
            {/* Arched top frame */}
            <mesh position={[0, footH + panelH - archR, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[panelW * 0.49, panelW * 0.49, panelT, 18, 1, false, Math.PI / 2, Math.PI]} />
              <meshToonMaterial color={wood} gradientMap={grad3} />
            </mesh>
            {/* Woven honey-cane rattan center infill */}
            <ToonBox
              pos={[0, footH + (panelH - archR) * 0.52, 0]}
              size={[panelW - 0.064, panelH - archR - 0.06, panelT * 0.52]}
              color={rattan}
              grad={grad4}
            />
            <mesh position={[0, footH + panelH - archR, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[archR, archR, panelT * 0.56, 16, 1, false, Math.PI / 2, Math.PI]} />
              <meshToonMaterial color={rattan} gradientMap={grad4} />
            </mesh>
            {/* Subtle horizontal rattan weave accent bands */}
            {[0.28, 0.52, 0.74].map((fy, fi) => (
              <ToonBox
                key={fi}
                pos={[0, footH + panelH * fy, 0]}
                size={[panelW - 0.06, 0.018, panelT * 0.72]}
                color={tintHex(wood, -0.06)}
                grad={grad3}
              />
            ))}
          </group>
        ))}
      </group>
    );
  }

  if (variant === 'slatted-oak') {
    const wood = mixHex(WOOD_OAK, color, 0.25);
    const slatCount = 6;

    return (
      <group>
        {panels.map((p) => (
          <group key={p.key} position={[p.x, 0, p.z]} rotation={[0, p.rotY, 0]}>
            {/* Outer perimeter frame */}
            {[-1, 1].map((sx) => (
              <ToonBox
                key={sx}
                pos={[sx * (panelW / 2 - 0.016), footH + panelH / 2, 0]}
                size={[0.032, panelH, panelT]}
                color={wood}
                grad={grad3}
                ink={inkColor}
                edges
              />
            ))}
            <ToonBox pos={[0, footH + 0.025, 0]} size={[panelW, 0.045, panelT]} color={wood} grad={grad3} ink={inkColor} edges />
            <ToonBox pos={[0, h - 0.022, 0]} size={[panelW, 0.042, panelT]} color={wood} grad={grad3} ink={inkColor} edges />
            <ToonBox pos={[0, footH + panelH * 0.32, 0]} size={[panelW - 0.05, 0.026, panelT * 0.78]} color={tintHex(wood, -0.05)} grad={grad3} />
            {/* Airy vertical oak slats */}
            {Array.from({ length: slatCount }).map((_, si) => {
              const t = (si + 0.5) / slatCount - 0.5;
              return (
                <ToonBox
                  key={si}
                  pos={[t * (panelW - 0.09), footH + panelH / 2, 0]}
                  size={[0.024, panelH - 0.07, panelT * 0.65]}
                  color={tintHex(wood, si % 2 === 0 ? 0.04 : -0.04)}
                  grad={grad3}
                />
              );
            })}
          </group>
        ))}
      </group>
    );
  }

  // Default: 'shoji-wood' (3-panel Japanese kumiko shoji screen with translucent warm washi)
  const cedar = mixHex(WOOD_HONEY, color, 0.14);
  const washiColor = mixHex('#FCF5E5', color, 0.2);
  const kickH = panelH * 0.22;
  const paperH = panelH - kickH - 0.05;

  return (
    <group>
      {panels.map((p) => (
        <group key={p.key} position={[p.x, 0, p.z]} rotation={[0, p.rotY, 0]}>
          {/* Outer cedar frame */}
          {[-1, 1].map((sx) => (
            <ToonBox
              key={sx}
              pos={[sx * (panelW / 2 - 0.016), footH + panelH / 2, 0]}
              size={[0.032, panelH, panelT]}
              color={cedar}
              grad={grad3}
              ink={inkColor}
              edges
            />
          ))}
          <ToonBox pos={[0, h - 0.018, 0]} size={[panelW, 0.036, panelT]} color={cedar} grad={grad3} ink={inkColor} edges />
          {/* Solid lower wooden kickboard */}
          <ToonBox
            pos={[0, footH + kickH / 2, 0]}
            size={[panelW - 0.03, kickH, panelT * 0.9]}
            color={tintHex(cedar, -0.08)}
            grad={grad3}
            ink={inkColor}
            edges
          />
          {/* Translucent glowing warm washi paper pane */}
          <ToonBox
            pos={[0, footH + kickH + paperH / 2, 0]}
            size={[panelW - 0.06, paperH, 0.008]}
            color={washiColor}
            grad={grad3}
            emissive="#FFE1A8"
            emissiveIntensity={0.08 + lampGlow * 0.22}
            transparent
            opacity={0.86}
            castShadow={false}
          />
          {/* Shoji lattice muntins (2 vertical x 4 horizontal) */}
          {[-0.17, 0.17].map((fx, xi) => (
            <ToonBox
              key={`v-${xi}`}
              pos={[fx * panelW, footH + kickH + paperH / 2, 0]}
              size={[0.014, paperH, panelT * 0.62]}
              color={cedar}
              grad={grad3}
            />
          ))}
          {[0.2, 0.4, 0.6, 0.8].map((fy, yi) => (
            <ToonBox
              key={`h-${yi}`}
              pos={[0, footH + kickH + paperH * fy, 0]}
              size={[panelW - 0.056, 0.014, panelT * 0.62]}
              color={cedar}
              grad={grad3}
            />
          ))}
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// 12. AIR COMFORT ('retro-fan' | 'air-purifier' | 'warm-heater')
// ---------------------------------------------------------------------------

function AirComfortMesh({ ctx }: { ctx: DecorMeshContext }) {
  const { w, d, h, color, variant, inkColor, grad3, grad4, lampGlow } = ctx;
  const r = Math.min(w, d) * 0.45;

  if (variant === 'air-purifier') {
    const towerH = Math.min(h * 0.72, 0.74);
    const towerR = Math.min(r * 0.88, 0.17);
    const bodyColor = mixHex('#F6F2E9', color, 0.28);

    return (
      <group>
        {/* Lower 360-degree dark intake grille cylinder */}
        <mesh position={[0, towerH * 0.22, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[towerR * 0.96, towerR * 0.98, towerH * 0.44, 22]} />
          <meshToonMaterial color="#464556" gradientMap={grad3} />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        {/* Smooth minimalist matte-cream upper purifier shell */}
        <mesh position={[0, towerH * 0.72, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[towerR * 0.94, towerR * 0.96, towerH * 0.56, 22]} />
          <meshToonMaterial color={bodyColor} gradientMap={grad4} />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        {/* Recessed dark top exhaust grille */}
        <mesh position={[0, towerH + 0.002, 0]}>
          <cylinderGeometry args={[towerR * 0.76, towerR * 0.76, 0.008, 18]} />
          <meshToonMaterial color="#353445" gradientMap={grad3} />
        </mesh>
        {/* Subtle glowing air-quality ring LED */}
        <mesh position={[0, towerH - 0.032, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[towerR * 0.955, 0.007, 8, 24]} />
          <meshToonMaterial
            color="#8CF5CA"
            gradientMap={grad3}
            emissive="#4ADE80"
            emissiveIntensity={0.55 + lampGlow * 1.05}
          />
        </mesh>
      </group>
    );
  }

  if (variant === 'warm-heater') {
    const bodyH = Math.min(h * 0.52, 0.54);
    const bodyW = Math.min(w * 0.86, 0.36);
    const bodyD = Math.min(d * 0.64, 0.24);
    const footH = 0.045;
    const shellColor = mixHex('#EFE5D5', color, 0.4);

    return (
      <group>
        {/* 4 stubby wooden feet */}
        {(
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ] as const
        ).map(([sx, sz], i) => (
          <mesh key={i} position={[sx * (bodyW * 0.36), footH / 2, sz * (bodyD * 0.34)]} castShadow>
            <cylinderGeometry args={[0.02, 0.016, footH, 10]} />
            <meshToonMaterial color={WOOD_WALNUT} gradientMap={grad3} />
          </mesh>
        ))}
        {/* Retro compact stove-style ceramic heater body */}
        <ToonBox
          pos={[0, footH + bodyH / 2, 0]}
          size={[bodyW, bodyH, bodyD]}
          color={shellColor}
          grad={grad4}
          ink={inkColor}
          edges
        />
        {/* Recessed front heating reflector bay */}
        <ToonBox
          pos={[0, footH + bodyH * 0.46, bodyD / 2 - 0.004]}
          size={[bodyW * 0.76, bodyH * 0.58, 0.02]}
          color="#2B2429"
          grad={grad3}
        />
        {/* 2 glowing warm amber quartz heating coils */}
        {[-0.06, 0.06].map((cy, ci) => (
          <mesh
            key={ci}
            position={[0, footH + bodyH * 0.46 + cy, bodyD / 2 + 0.008]}
            rotation={[0, 0, Math.PI / 2]}
          >
            <cylinderGeometry args={[0.013, 0.013, bodyW * 0.64, 10]} />
            <meshToonMaterial
              color="#FFB067"
              gradientMap={grad3}
              emissive="#FF6B24"
              emissiveIntensity={0.55 + lampGlow * 1.45}
            />
          </mesh>
        ))}
        {/* Horizontal protective chrome grille bars */}
        {[-0.09, -0.03, 0.03, 0.09].map((gy, gi) => (
          <ToonBox
            key={gi}
            pos={[0, footH + bodyH * 0.46 + gy, bodyD / 2 + 0.02]}
            size={[bodyW * 0.74, 0.006, 0.006]}
            color={METAL_CHROME}
            grad={grad3}
            castShadow={false}
          />
        ))}
        {/* Top control dial & carry handle */}
        <mesh position={[bodyW * 0.24, footH + bodyH + 0.015, 0]} castShadow>
          <cylinderGeometry args={[0.022, 0.024, 0.024, 12]} />
          <meshToonMaterial color={METAL_DARK} gradientMap={grad3} />
        </mesh>
        <mesh position={[-bodyW * 0.08, footH + bodyH + 0.01, 0]} castShadow>
          <torusGeometry args={[0.065, 0.01, 6, 14, Math.PI]} />
          <meshToonMaterial color={WOOD_HONEY} gradientMap={grad3} />
        </mesh>
      </group>
    );
  }

  // Default: 'retro-fan' (nostalgic Japanese summer retro standing pedestal fan)
  const baseR = Math.min(r * 0.92, 0.175);
  const headY = h * 0.76;
  const cageR = Math.min(r * 0.96, 0.195);
  const fanBody = mixHex('#E8E1D3', color, 0.35);
  const bladeColor = '#8CC2B4';

  return (
    <group>
      {/* Weighted rounded retro pedestal base */}
      <mesh position={[0, 0.032, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[baseR * 0.82, baseR, 0.064, 18]} />
        <meshToonMaterial color={fanBody} gradientMap={grad3} />
        <Edges threshold={26} color={inkColor} scale={1.003} />
      </mesh>
      {/* Tactile retro speed push-buttons on front of base */}
      {[-0.048, -0.016, 0.016, 0.048].map((bx, bi) => (
        <ToonBox
          key={bi}
          pos={[bx, 0.068, baseR * 0.56]}
          size={[0.02, 0.014, 0.028]}
          color={bi === 0 ? '#D95D39' : bi === 3 ? '#6BA8A9' : LINEN_CREAM}
          grad={grad3}
        />
      ))}
      {/* Telescoping lower & chrome upper stem */}
      <mesh position={[0, headY * 0.3, 0]} castShadow>
        <cylinderGeometry args={[0.022, 0.028, headY * 0.52, 12]} />
        <meshToonMaterial color={fanBody} gradientMap={grad3} />
      </mesh>
      <mesh position={[0, headY * 0.72, 0]} castShadow>
        <cylinderGeometry args={[0.014, 0.016, headY * 0.52, 10]} />
        <meshToonMaterial color={METAL_CHROME} gradientMap={grad3} />
      </mesh>
      {/* Fan motor housing & oscillating knob behind head (-Z) */}
      <group position={[0, headY, 0]}>
        <mesh position={[0, 0, -0.065]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.056, 0.044, 0.11, 14]} />
          <meshToonMaterial color={fanBody} gradientMap={grad3} />
          <Edges threshold={28} color={inkColor} scale={1.003} />
        </mesh>
        <mesh position={[0, 0.068, -0.08]}>
          <cylinderGeometry args={[0.01, 0.008, 0.032, 8]} />
          <meshToonMaterial color={METAL_DARK} gradientMap={grad3} />
        </mesh>
        {/* Circular protective wire cage facing +Z */}
        <mesh position={[0, 0, 0.028]} castShadow>
          <torusGeometry args={[cageR, 0.009, 8, 24]} />
          <meshToonMaterial color={METAL_CHROME} gradientMap={grad3} />
        </mesh>
        <mesh position={[0, 0, 0.062]}>
          <torusGeometry args={[cageR * 0.62, 0.005, 6, 20]} />
          <meshToonMaterial color={METAL_CHROME} gradientMap={grad3} />
        </mesh>
        {/* Crossed front guard wires */}
        {[0, 1, 2, 3].map((wi) => (
          <mesh key={wi} position={[0, 0, 0.06]} rotation={[0, 0, (wi * Math.PI) / 4]}>
            <boxGeometry args={[cageR * 1.94, 0.004, 0.004]} />
            <meshToonMaterial color={METAL_CHROME} gradientMap={grad3} />
          </mesh>
        ))}
        {/* Center nose cone & 4 sculpted retro mint fan blades */}
        <mesh position={[0, 0, 0.035]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.032, 0.038, 0.038, 12]} />
          <meshToonMaterial color={METAL_CHROME} gradientMap={grad3} />
        </mesh>
        {[0, 1, 2, 3].map((bi) => {
          const ang = (bi / 4) * Math.PI * 2 + 0.35;
          return (
            <group key={bi} rotation={[0, 0, ang]}>
              <mesh
                position={[0, cageR * 0.48, 0.032]}
                rotation={[0, 0.32, 0]}
                scale={[0.55, 1, 0.14]}
                castShadow
              >
                <sphereGeometry args={[cageR * 0.42, 10, 8]} />
                <meshToonMaterial color={bladeColor} gradientMap={grad4} />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Public Dispatcher
// ---------------------------------------------------------------------------

export function renderDecorFurnitureMesh(
  svgKind: string,
  ctx: DecorMeshContext
): ReactNode | null {
  switch (svgKind) {
    case 'floor-lamp':
      return <FloorLampMesh ctx={ctx} />;
    case 'standing-mirror':
      return <StandingMirrorMesh ctx={ctx} />;
    case 'beanbag':
      return <BeanbagMesh ctx={ctx} />;
    case 'plant-stand':
      return <PlantStandMesh ctx={ctx} />;
    case 'vinyl-console':
      return <VinylConsoleMesh ctx={ctx} />;
    case 'guitar-stand':
      return <GuitarStandMesh ctx={ctx} />;
    case 'cat-tree':
      return <CatTreeMesh ctx={ctx} />;
    case 'art-easel':
      return <ArtEaselMesh ctx={ctx} />;
    case 'woven-basket':
      return <WovenBasketMesh ctx={ctx} />;
    case 'rolling-cart':
      return <RollingCartMesh ctx={ctx} />;
    case 'room-divider':
      return <RoomDividerMesh ctx={ctx} />;
    case 'air-comfort':
      return <AirComfortMesh ctx={ctx} />;
    default:
      return null;
  }
}
