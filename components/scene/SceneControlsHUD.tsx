'use client';

import { useMemo, useRef } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Box,
  CheckCircle2,
  Eye,
  Grid3x3,
  LayoutGrid,
  RotateCcw,
} from 'lucide-react';
import type { CameraPreset, SpatialIssue } from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import { useUiStore } from '@/store/useUiStore';

export interface SceneControlsHUDProps {
  issues: SpatialIssue[];
  onJumpToIssue?: (issue: SpatialIssue) => void;
}

const CAMERA_PRESET_ITEMS: ReadonlyArray<{
  id: CameraPreset;
  icon: typeof Box;
}> = [
  { id: 'diorama', icon: Box },
  { id: 'eye-level', icon: Eye },
  { id: 'top-down', icon: LayoutGrid },
];

export function SceneControlsHUD({
  issues,
  onJumpToIssue,
}: SceneControlsHUDProps) {
  const locale = useUiStore((s) => s.locale);
  const cameraPreset = useUiStore((s) => s.cameraPreset);
  const showGrid = useUiStore((s) => s.showGrid);
  const showIssues = useUiStore((s) => s.showIssues);
  const isDragging3D = useUiStore((s) => s.isDragging3D);
  const setCameraPreset = useUiStore((s) => s.setCameraPreset);
  const requestCameraReset = useUiStore((s) => s.requestCameraReset);
  const toggleGrid = useUiStore((s) => s.toggleGrid);
  const toggleIssues = useUiStore((s) => s.toggleIssues);

  const tr = getTranslations(locale);
  const cycleIndexRef = useRef(0);

  const { errorCount, warningCount } = useMemo(() => {
    let errors = 0;
    let warnings = 0;
    for (const issue of issues) {
      if (issue.severity === 'error') errors += 1;
      else warnings += 1;
    }
    return { errorCount: errors, warningCount: warnings };
  }, [issues]);

  const handleIssuesClick = () => {
    if (issues.length === 0) {
      toggleIssues();
      return;
    }
    if (!showIssues) {
      toggleIssues();
    }
    const nextIdx = cycleIndexRef.current % issues.length;
    cycleIndexRef.current = (nextIdx + 1) % issues.length;
    const targetIssue = issues[nextIdx];
    if (targetIssue && onJumpToIssue) {
      onJumpToIssue(targetIssue);
    }
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-1.5 px-3 lg:bottom-4">
      <div
        role="toolbar"
        aria-label={tr.scene3d.cameraLabel}
        className="hud-surface no-scrollbar pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-[var(--radius-panel)] p-1.5"
      >
        {/* Connected segmented Camera Preset Radio Group */}
        <div
          role="radiogroup"
          aria-label={tr.scene3d.cameraLabel}
          className="flex shrink-0 items-center rounded-[var(--radius-control)] bg-surface p-0.5"
        >
          {CAMERA_PRESET_ITEMS.map(({ id, icon: Icon }) => {
            const active = cameraPreset === id;
            const label = tr.scene3d.cameraPresets[id];
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={label}
                title={label}
                onClick={() => setCameraPreset(id)}
                className={`ui-press ui-ease flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-inner)] px-2.5 text-[0.8125rem] font-medium transition-[background-color,color,transform] lg:min-h-[34px] lg:min-w-0 lg:px-3 ${
                  active
                    ? 'bg-panel text-accent shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden whitespace-nowrap sm:inline">{label}</span>
              </button>
            );
          })}
        </div>

        <span aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 bg-border-subtle" />

        {/* Reset camera view */}
        <button
          type="button"
          onClick={requestCameraReset}
          aria-label={tr.scene3d.resetCamera}
          title={tr.scene3d.resetCamera}
          className="ui-press ui-ease flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-control)] text-muted transition-[background-color,color,transform] hover:bg-surface-hover hover:text-ink lg:min-h-[34px] lg:min-w-[34px]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Floor grid toggle */}
        <button
          type="button"
          onClick={toggleGrid}
          aria-pressed={showGrid}
          aria-label={tr.canvas.toggleGrid}
          title={tr.canvas.toggleGrid}
          className={`ui-press ui-ease flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-control)] transition-[background-color,color,transform] lg:min-h-[34px] lg:min-w-[34px] ${
            showGrid
              ? 'bg-accent-soft text-accent'
              : 'text-muted hover:bg-surface-hover hover:text-ink'
          }`}
        >
          <Grid3x3 className="h-4 w-4" aria-hidden="true" />
        </button>

        <span aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 bg-border-subtle" />

        {/* Spatial issues badge / cycler button */}
        <button
          type="button"
          onClick={handleIssuesClick}
          aria-pressed={issues.length === 0 ? showIssues : undefined}
          aria-label={
            issues.length > 0 ? tr.canvas.issuesCountAria : tr.scene3d.toggleIssues
          }
          title={
            issues.length > 0 ? tr.canvas.issuesCountAria : tr.scene3d.toggleIssues
          }
          className={`ui-press ui-ease flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 text-[0.8125rem] font-semibold tabular-nums transition-[background-color,color,transform] lg:min-h-[34px] ${
            errorCount > 0
              ? 'bg-status-error-soft text-status-error-text hover:opacity-90'
              : warningCount > 0
                ? 'bg-status-warning-soft text-status-warning-text hover:opacity-90'
                : showIssues
                  ? 'bg-status-success-soft text-status-success'
                  : 'text-muted hover:bg-surface-hover hover:text-ink'
          }`}
        >
          {errorCount > 0 ? (
            <>
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{errorCount}</span>
              {warningCount > 0 && (
                <>
                  <AlertTriangle
                    className="ml-0.5 h-3.5 w-3.5 shrink-0 text-status-warning-text"
                    aria-hidden="true"
                  />
                  <span className="text-status-warning-text">{warningCount}</span>
                </>
              )}
            </>
          ) : warningCount > 0 ? (
            <>
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{warningCount}</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{tr.scene3d.toggleIssues}</span>
            </>
          )}
        </button>
      </div>

      {/* Calm desktop interaction hint, hidden during active drag */}
      <p
        aria-hidden={isDragging3D}
        className={`hidden select-none rounded-full bg-panel/75 px-3 py-0.5 text-[0.8125rem] text-muted backdrop-blur-sm transition-opacity ui-ease lg:block ${
          isDragging3D ? 'opacity-0' : 'opacity-90'
        }`}
      >
        {tr.scene3d.dragHint}
      </p>
    </div>
  );
}
