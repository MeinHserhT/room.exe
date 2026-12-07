'use client';

import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { Edges } from '@react-three/drei';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { LightingMood, PlacedItem } from '@/lib/geometry/types';
import { getCustomModelUrl } from '@/lib/custom-models';
import {
  getAnimeInkColor,
  getCrateLabelTexture,
  getDefaultHeightCm,
  getToonGradientMap,
  tintHex,
} from './toonMaterials';

export interface CustomGlbMeshProps {
  item: PlacedItem;
  svgKind?: string;
  lightingMood: LightingMood;
  isSelected?: boolean;
  issueSeverity?: 'error' | 'warning' | null;
}

interface LoadedModelState {
  status: 'loading' | 'ready' | 'missing' | 'error';
  scene: THREE.Group | null;
  rawSize: THREE.Vector3;
  rawCenter: THREE.Vector3;
  rawMinY: number;
}

function disposeSceneResources(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of materials) {
        if (!mat) continue;
        if ('map' in mat && mat.map instanceof THREE.Texture) mat.map.dispose();
        if ('normalMap' in mat && mat.normalMap instanceof THREE.Texture) mat.normalMap.dispose();
        if ('roughnessMap' in mat && mat.roughnessMap instanceof THREE.Texture) {
          mat.roughnessMap.dispose();
        }
        if ('metalnessMap' in mat && mat.metalnessMap instanceof THREE.Texture) {
          mat.metalnessMap.dispose();
        }
        if ('emissiveMap' in mat && mat.emissiveMap instanceof THREE.Texture) {
          mat.emissiveMap.dispose();
        }
        mat.dispose();
      }
    }
  });
}

function resolveOutlineColor(
  lightingMood: LightingMood,
  isSelected?: boolean,
  issueSeverity?: 'error' | 'warning' | null
): string {
  const isNight = lightingMood === 'night';
  if (issueSeverity === 'error') return isNight ? '#FB7185' : '#C81E3A';
  if (issueSeverity === 'warning') return isNight ? '#FBBF24' : '#9A4A06';
  if (isSelected) return isNight ? '#FF8E63' : '#C2411D';
  return getAnimeInkColor(lightingMood);
}

export function CustomGlbMesh({
  item,
  svgKind = 'custom',
  lightingMood,
  isSelected,
  issueSeverity,
}: CustomGlbMeshProps) {
  const customModelId = item.customModelId;
  const targetW = Math.max(0.08, item.width / 100);
  const targetD = Math.max(0.08, item.depth / 100);
  const targetH = Math.max(0.08, (item.height ?? getDefaultHeightCm(svgKind)) / 100);

  const [modelState, setModelState] = useState<LoadedModelState>(() => ({
    status: customModelId ? 'loading' : 'missing',
    scene: null,
    rawSize: new THREE.Vector3(1, 1, 1),
    rawCenter: new THREE.Vector3(0, 0.5, 0),
    rawMinY: 0,
  }));

  useEffect(() => {
    if (!customModelId) {
      setModelState({
        status: 'missing',
        scene: null,
        rawSize: new THREE.Vector3(1, 1, 1),
        rawCenter: new THREE.Vector3(0, 0.5, 0),
        rawMinY: 0,
      });
      return;
    }

    let cancelled = false;
    let loadedRoot: THREE.Group | null = null;

    setModelState((prev) => ({
      ...prev,
      status: 'loading',
      scene: null,
    }));

    getCustomModelUrl(customModelId)
      .then((url) => {
        if (cancelled) return;
        if (!url) {
          setModelState({
            status: 'missing',
            scene: null,
            rawSize: new THREE.Vector3(1, 1, 1),
            rawCenter: new THREE.Vector3(0, 0.5, 0),
            rawMinY: 0,
          });
          return;
        }

        const loader = new GLTFLoader();
        loader.load(
          url,
          (gltf) => {
            if (cancelled) {
              disposeSceneResources(gltf.scene);
              return;
            }

            const root = gltf.scene;
            root.updateMatrixWorld(true);
            root.traverse((node) => {
              if (node instanceof THREE.Mesh) {
                node.castShadow = true;
                node.receiveShadow = true;
              }
            });

            const box = new THREE.Box3().setFromObject(root);
            const rawSize = new THREE.Vector3();
            const rawCenter = new THREE.Vector3();
            if (box.isEmpty()) {
              rawSize.set(1, 1, 1);
              rawCenter.set(0, 0.5, 0);
            } else {
              box.getSize(rawSize);
              box.getCenter(rawCenter);
            }

            loadedRoot = root;
            setModelState({
              status: 'ready',
              scene: root,
              rawSize,
              rawCenter,
              rawMinY: box.isEmpty() ? 0 : box.min.y,
            });
          },
          undefined,
          () => {
            if (cancelled) return;
            setModelState({
              status: 'error',
              scene: null,
              rawSize: new THREE.Vector3(1, 1, 1),
              rawCenter: new THREE.Vector3(0, 0.5, 0),
              rawMinY: 0,
            });
          }
        );
      })
      .catch(() => {
        if (cancelled) return;
        setModelState({
          status: 'error',
          scene: null,
          rawSize: new THREE.Vector3(1, 1, 1),
          rawCenter: new THREE.Vector3(0, 0.5, 0),
          rawMinY: 0,
        });
      });

    return () => {
      cancelled = true;
      if (loadedRoot) {
        disposeSceneResources(loadedRoot);
        loadedRoot = null;
      }
    };
  }, [customModelId]);

  const normalizedTransform = useMemo(() => {
    const sx = modelState.rawSize.x > 1e-4 ? targetW / modelState.rawSize.x : 1;
    const sy = modelState.rawSize.y > 1e-4 ? targetH / modelState.rawSize.y : 1;
    const sz = modelState.rawSize.z > 1e-4 ? targetD / modelState.rawSize.z : 1;
    // Uniform scale keeps real 3D model proportions faithful while fitting inside cm bounds
    const uniformScale = Math.max(1e-4, Math.min(sx, sy, sz));

    const offsetX = -modelState.rawCenter.x * uniformScale;
    const offsetY = -modelState.rawMinY * uniformScale;
    const offsetZ = -modelState.rawCenter.z * uniformScale;

    return {
      scale: [uniformScale, uniformScale, uniformScale] as [number, number, number],
      position: [offsetX, offsetY, offsetZ] as [number, number, number],
    };
  }, [modelState.rawCenter, modelState.rawMinY, modelState.rawSize, targetW, targetH, targetD]);

  const inkColor = resolveOutlineColor(lightingMood, isSelected, issueSeverity);
  const grad3 = useMemo(() => getToonGradientMap(3), []);
  const crateLabel = useMemo(
    () => getCrateLabelTexture(item.customModelName || item.label || 'Custom 3D'),
    [item.customModelName, item.label]
  );

  if (modelState.status === 'ready' && modelState.scene) {
    return (
      <group>
        <group position={normalizedTransform.position} scale={normalizedTransform.scale}>
          <primitive object={modelState.scene} />
        </group>
        {(isSelected || issueSeverity) && (
          <mesh position={[0, targetH / 2, 0]}>
            <boxGeometry args={[targetW, targetH, targetD]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            <Edges threshold={15} color={inkColor} scale={1.01} />
          </mesh>
        )}
      </group>
    );
  }

  if (modelState.status === 'loading') {
    return (
      <group>
        <mesh position={[0, targetH / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[targetW, targetH, targetD]} />
          <meshToonMaterial
            color="#E8DFD3"
            gradientMap={grad3}
            transparent
            opacity={0.42}
          />
          <Edges threshold={15} color={inkColor} scale={1.005} />
        </mesh>
        <mesh position={[0, targetH / 2, 0]}>
          <octahedronGeometry args={[Math.min(targetW, targetH, targetD) * 0.22, 0]} />
          <meshToonMaterial color="#C2411D" gradientMap={grad3} />
          <Edges threshold={20} color={inkColor} />
        </mesh>
      </group>
    );
  }

  // Warm anime wooden shipping crate fallback (e.g. shared URL opened on another device)
  const crateWood = '#D7B284';
  const crateTrim = tintHex(crateWood, -0.18);
  const frameT = Math.min(0.045, Math.min(targetW, targetH, targetD) * 0.14);
  const labelW = Math.min(targetW * 0.72, 0.56);
  const labelH = Math.min(targetH * 0.45, labelW * 0.62);

  return (
    <group>
      {/* Main crate body */}
      <mesh position={[0, targetH / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[targetW - frameT * 0.4, targetH - frameT * 0.4, targetD - frameT * 0.4]} />
        <meshToonMaterial color={crateWood} gradientMap={grad3} />
        <Edges threshold={22} color={inkColor} scale={1.002} />
      </mesh>

      {/* Top & bottom wooden framing rails */}
      <mesh position={[0, frameT / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[targetW, frameT, targetD]} />
        <meshToonMaterial color={crateTrim} gradientMap={grad3} />
        <Edges threshold={22} color={inkColor} scale={1.002} />
      </mesh>
      <mesh position={[0, targetH - frameT / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[targetW, frameT, targetD]} />
        <meshToonMaterial color={crateTrim} gradientMap={grad3} />
        <Edges threshold={22} color={inkColor} scale={1.002} />
      </mesh>

      {/* Four corner posts */}
      {(
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const
      ).map(([sx, sz], idx) => (
        <mesh
          key={idx}
          position={[
            sx * (targetW / 2 - frameT / 2),
            targetH / 2,
            sz * (targetD / 2 - frameT / 2),
          ]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[frameT, targetH, frameT]} />
          <meshToonMaterial color={crateTrim} gradientMap={grad3} />
        </mesh>
      ))}

      {/* Front (+Z) stenciled shipping label */}
      <mesh position={[0, targetH * 0.54, targetD / 2 - frameT * 0.15 + 0.004]}>
        <planeGeometry args={[labelW, labelH]} />
        <meshToonMaterial map={crateLabel} gradientMap={grad3} />
      </mesh>
    </group>
  );
}
