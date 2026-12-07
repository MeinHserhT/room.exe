'use client';

import { type ComponentRef, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { BoundaryShape, CameraPreset } from '@/lib/geometry/types';
import { createRoomCoordSystem, type RoomCoordSystem } from './AnimeRoomShell';

export interface CameraFocusTarget {
  xCm: number;
  yCm: number;
  nonce: number;
}

export interface CameraRigProps {
  boundary: BoundaryShape;
  cameraPreset: CameraPreset;
  cameraResetCount: number;
  isDragging3D: boolean;
  focusTarget?: CameraFocusTarget | null;
}

interface CameraGoal {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

function computePresetPose(preset: CameraPreset, coord: RoomCoordSystem): CameraGoal {
  const { widthM, depthM, diagonalM } = coord;

  if (preset === 'eye-level') {
    // Cozy corner perspective looking warmly across the room interior
    return {
      position: new THREE.Vector3(widthM * 0.54 + 0.65, 1.62, depthM * 0.54 + 0.65),
      target: new THREE.Vector3(-widthM * 0.14, 0.84, -depthM * 0.14),
    };
  }

  if (preset === 'top-down') {
    const height = Math.max(5.0, Math.max(widthM, depthM) * 1.48);
    return {
      position: new THREE.Vector3(0, height, 0.35),
      target: new THREE.Vector3(0, 0, 0),
    };
  }

  // Default: 'diorama' 3/4 cozy anime miniature perspective
  const dist = Math.max(4.4, diagonalM * 1.12);
  return {
    position: new THREE.Vector3(dist * 0.68, dist * 0.62, dist * 0.72),
    target: new THREE.Vector3(0, 0.52, 0),
  };
}

export function CameraRig({
  boundary,
  cameraPreset,
  cameraResetCount,
  isDragging3D,
  focusTarget,
}: CameraRigProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const { camera } = useThree();
  const coord = useMemo(() => createRoomCoordSystem(boundary), [boundary]);

  const initializedRef = useRef(false);
  const goalRef = useRef<CameraGoal | null>(null);

  // Snap immediately on first mount so initial render opens cleanly on the diorama
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const initial = computePresetPose(cameraPreset, coord);
    camera.position.copy(initial.position);
    camera.lookAt(initial.target);
    if (controlsRef.current) {
      controlsRef.current.target.copy(initial.target);
      controlsRef.current.update();
    }
  }, [camera, cameraPreset, coord]);

  // Smoothly animate whenever preset changes or reset is requested
  const prevPresetRef = useRef(cameraPreset);
  const prevResetRef = useRef(cameraResetCount);

  useEffect(() => {
    if (
      prevPresetRef.current === cameraPreset &&
      prevResetRef.current === cameraResetCount
    ) {
      return;
    }
    prevPresetRef.current = cameraPreset;
    prevResetRef.current = cameraResetCount;
    goalRef.current = computePresetPose(cameraPreset, coord);
  }, [cameraPreset, cameraResetCount, coord]);

  // Gently frame a focused spatial issue item when user clicks an issue badge
  const prevFocusNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!focusTarget || focusTarget.nonce === prevFocusNonceRef.current) return;
    prevFocusNonceRef.current = focusTarget.nonce;

    const [wx, wz] = coord.cmToWorld(focusTarget.xCm, focusTarget.yCm);
    const target = new THREE.Vector3(wx, 0.45, wz);
    const currentOffset = camera.position
      .clone()
      .sub(controlsRef.current ? controlsRef.current.target : new THREE.Vector3(0, 0.45, 0));
    const currentLen = currentOffset.length();
    const desiredLen = Math.min(Math.max(currentLen, 3.0), Math.max(4.6, coord.diagonalM * 0.9));
    if (currentLen > 1e-4) {
      currentOffset.multiplyScalar(desiredLen / currentLen);
    } else {
      currentOffset.set(2.4, 2.2, 2.4);
    }
    const nextPos = target.clone().add(currentOffset);
    nextPos.y = Math.max(1.2, nextPos.y);

    goalRef.current = {
      position: nextPos,
      target,
    };
  }, [focusTarget, coord, camera]);

  // Cancel preset animation the moment the user manually grabs the camera
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const handleStart = () => {
      goalRef.current = null;
    };
    controls.addEventListener('start', handleStart);
    return () => {
      controls.removeEventListener('start', handleStart);
    };
  }, []);

  useFrame((_, delta) => {
    const goal = goalRef.current;
    const controls = controlsRef.current;
    if (!goal || !controls) return;

    const dt = Math.min(delta, 0.1);
    const alpha = 1 - Math.exp(-dt * 7.5);

    camera.position.lerp(goal.position, alpha);
    controls.target.lerp(goal.target, alpha);
    controls.update();

    if (
      camera.position.distanceTo(goal.position) < 0.015 &&
      controls.target.distanceTo(goal.target) < 0.015
    ) {
      camera.position.copy(goal.position);
      controls.target.copy(goal.target);
      controls.update();
      goalRef.current = null;
    }
  });

  const minDistance = Math.max(1.35, coord.diagonalM * 0.25);
  const maxDistance = Math.max(11.5, coord.diagonalM * 3.1);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={!isDragging3D}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.78}
      panSpeed={0.82}
      zoomSpeed={0.92}
      minPolarAngle={0.18}
      maxPolarAngle={Math.PI / 2 - 0.08}
      minDistance={minDistance}
      maxDistance={maxDistance}
    />
  );
}
