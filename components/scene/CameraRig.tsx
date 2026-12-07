'use client';

import { type ComponentRef, useCallback, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { BoundaryShape, CameraPreset } from '@/lib/geometry/types';
import type { CameraOrbitStep } from '@/store/useUiStore';
import { createRoomCoordSystem, type RoomCoordSystem } from './AnimeRoomShell';

const Y_AXIS = new THREE.Vector3(0, 1, 0);

export interface CameraFocusTarget {
  xCm: number;
  yCm: number;
  nonce: number;
}

export interface CameraRigProps {
  boundary: BoundaryShape;
  cameraPreset: CameraPreset;
  cameraResetCount: number;
  cameraOrbitStep?: CameraOrbitStep | null;
  isDragging3D: boolean;
  focusTarget?: CameraFocusTarget | null;
}

interface OrbitArcState {
  radius: number;
  yOffset: number;
  currentAngle: number;
  targetAngle: number;
}

interface CameraGoal {
  position: THREE.Vector3;
  target: THREE.Vector3;
  orbit?: OrbitArcState;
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
  cameraOrbitStep,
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

  // Smoothly orbit 90 degrees around the room center/target keeping elevation and distance intact
  const prevOrbitNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!cameraOrbitStep || cameraOrbitStep.nonce === prevOrbitNonceRef.current) {
      return;
    }
    prevOrbitNonceRef.current = cameraOrbitStep.nonce;

    const rad = (cameraOrbitStep.deltaDeg * Math.PI) / 180;
    const existingGoal = goalRef.current;

    if (existingGoal?.orbit) {
      const nextTargetAngle = existingGoal.orbit.targetAngle + rad;
      const { radius, yOffset, currentAngle } = existingGoal.orbit;
      const target = existingGoal.target.clone();
      const position = new THREE.Vector3(
        target.x + Math.sin(nextTargetAngle) * radius,
        target.y + yOffset,
        target.z + Math.cos(nextTargetAngle) * radius,
      );
      goalRef.current = {
        position,
        target,
        orbit: {
          radius,
          yOffset,
          currentAngle,
          targetAngle: nextTargetAngle,
        },
      };
      return;
    }

    const baseTarget = existingGoal
      ? existingGoal.target.clone()
      : controlsRef.current
        ? controlsRef.current.target.clone()
        : new THREE.Vector3(0, 0.52, 0);
    const basePosition = existingGoal
      ? existingGoal.position.clone()
      : camera.position.clone();
    const offset = basePosition.clone().sub(baseTarget);
    const radius = Math.hypot(offset.x, offset.z);
    const yOffset = offset.y;
    const startAngle = Math.atan2(offset.x, offset.z);
    const targetAngle = startAngle + rad;

    offset.applyAxisAngle(Y_AXIS, rad);
    const nextPosition = baseTarget.clone().add(offset);

    if (!existingGoal && radius > 0.05) {
      goalRef.current = {
        position: nextPosition,
        target: baseTarget,
        orbit: {
          radius,
          yOffset,
          currentAngle: startAngle,
          targetAngle,
        },
      };
    } else {
      goalRef.current = {
        position: nextPosition,
        target: baseTarget,
      };
    }
  }, [cameraOrbitStep, camera]);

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

  // Cancel preset or 90-degree orbit animation the moment the user manually grabs the camera
  const handleControlsStart = useCallback(() => {
    goalRef.current = null;
  }, []);

  useFrame((_, delta) => {
    const goal = goalRef.current;
    const controls = controlsRef.current;
    if (!goal || !controls) return;

    const dt = Math.min(delta, 0.1);
    const alpha = 1 - Math.exp(-dt * 7.5);

    if (goal.orbit) {
      goal.orbit.currentAngle += (goal.orbit.targetAngle - goal.orbit.currentAngle) * alpha;
      controls.target.lerp(goal.target, alpha);
      camera.position.set(
        controls.target.x + Math.sin(goal.orbit.currentAngle) * goal.orbit.radius,
        controls.target.y + goal.orbit.yOffset,
        controls.target.z + Math.cos(goal.orbit.currentAngle) * goal.orbit.radius,
      );
      controls.update();

      if (
        Math.abs(goal.orbit.targetAngle - goal.orbit.currentAngle) < 0.004 &&
        controls.target.distanceTo(goal.target) < 0.015
      ) {
        camera.position.copy(goal.position);
        controls.target.copy(goal.target);
        controls.update();
        goalRef.current = null;
      }
      return;
    }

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
      onStart={handleControlsStart}
      enableRotate
      enablePan
      enableZoom
      screenSpacePanning
      touches={{
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      }}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.78}
      panSpeed={0.82}
      zoomSpeed={0.92}
      minPolarAngle={0.18}
      maxPolarAngle={Math.PI / 2 - 0.06}
      minAzimuthAngle={-Infinity}
      maxAzimuthAngle={Infinity}
      minDistance={minDistance}
      maxDistance={maxDistance}
    />
  );
}
