'use client';

import { useMemo, useRef } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Box,
  CheckCircle2,
  Eye,
  Focus,
  Grid3x3,
  LayoutGrid,
  Move,
  Orbit,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import type { CameraPreset, SpatialIssue } from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import { type SceneTool, useUiStore } from '@/store/useUiStore';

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

const SCENE_TOOL_ITEMS: ReadonlyArray<{
  id: SceneTool;
  icon: typeof Move;
}> = [
  { id: 'arrange', icon: Move },
  { id: 'orbit', icon: Orbit },
];

export function SceneControlsHUD({
  issues,
  onJumpToIssue,
}: SceneControlsHUDProps) {
  const locale = useUiStore((s) => s.locale);
  const cameraPreset = useUiStore((s) => s.cameraPreset);
  const sceneTool = useUiStore((s) => s.sceneTool);
  const showGrid = useUiStore((s) => s.showGrid);
  const showIssues = useUiStore((s) => s.showIssues);
  const isDragging3D = useUiStore((s) => s.isDragging3D);
  const leftDrawerOpen = useUiStore((s) => s.leftDrawerOpen);
  const setCameraPreset = useUiStore((s) => s.setCameraPreset);
  const setSceneTool = useUiStore((s) => s.setSceneTool);
  const toggleSceneTool = useUiStore((s) => s.toggleSceneTool);
  const orbitCameraBy = useUiStore((s) => s.orbitCameraBy);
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

  const handleCyclePreset = () => {
    const currentIdx = CAMERA_PRESET_ITEMS.findIndex((p) => p.id === cameraPreset);
    const nextPreset =
      CAMERA_PRESET_ITEMS[(currentIdx + 1) % CAMERA_PRESET_ITEMS.length];
    if (nextPreset) {
      setCameraPreset(nextPreset.id);
    }
  };

  const activePresetItem =
    CAMERA_PRESET_ITEMS.find((p) => p.id === cameraPreset) ?? CAMERA_PRESET_ITEMS[0];
  const ActivePresetIcon = activePresetItem ? activePresetItem.icon : Box;
  const activePresetLabel = tr.scene3d.cameraPresets[cameraPreset];
  const activeToolLabel = tr.scene3d.tools[sceneTool];

  return (
    <div
      className={`pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-1.5 px-2 sm:px-3 lg:bottom-4 ${
        leftDrawerOpen ? 'lg:pl-[316px] lg:pr-3' : 'lg:px-3'
      }`}
    >
      <div
        role="toolbar"
        aria-label={tr.scene3d.cameraLabel}
        className="hud-surface no-scrollbar pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[var(--radius-panel)] p-1 sm:gap-1 sm:p-1.5"
      >
        {/* Mobile compact Move / Orbit mode toggle (single 44x44 tap target below sm) */}
        <button
          type="button"
          onClick={toggleSceneTool}
          aria-pressed={sceneTool === 'orbit'}
          aria-label={activeToolLabel}
          title={activeToolLabel}
          className={`ui-press ui-ease flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[var(--radius-control)] transition-[background-color,color,transform] sm:hidden ${
            sceneTool === 'orbit'
              ? 'bg-accent-soft text-accent'
              : 'bg-surface text-ink'
          }`}
        >
          {sceneTool === 'orbit' ? (
            <Orbit className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Move className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {/* Connected segmented Move / Orbit Mode Radio Group (sm and above) */}
        <div
          role="radiogroup"
          aria-label={`${tr.scene3d.tools.arrange} / ${tr.scene3d.tools.orbit}`}
          className="hidden shrink-0 items-center rounded-[var(--radius-control)] bg-surface p-0.5 sm:flex"
        >
          {SCENE_TOOL_ITEMS.map(({ id, icon: Icon }) => {
            const active = sceneTool === id;
            const label = tr.scene3d.tools[id];
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={label}
                title={label}
                onClick={() => setSceneTool(id)}
                className={`ui-press ui-ease flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color,transform] lg:min-h-[34px] lg:min-w-0 lg:gap-1 lg:px-2 ${
                  active
                    ? 'bg-panel text-accent shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden whitespace-nowrap lg:inline">{label}</span>
              </button>
            );
          })}
        </div>

        {/* 1-click 90-degree corner orbit controls */}
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => orbitCameraBy(-90)}
            aria-label={tr.scene3d.orbitLeft90}
            title={tr.scene3d.orbitLeft90}
            className="ui-press ui-ease flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-control)] text-muted transition-[background-color,color,transform] hover:bg-surface-hover hover:text-ink lg:min-h-[34px] lg:min-w-[34px]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => orbitCameraBy(90)}
            aria-label={tr.scene3d.orbitRight90}
            title={tr.scene3d.orbitRight90}
            className="ui-press ui-ease flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-control)] text-muted transition-[background-color,color,transform] hover:bg-surface-hover hover:text-ink lg:min-h-[34px] lg:min-w-[34px]"
          >
            <RotateCw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border-subtle sm:mx-0.5" />

        {/* Mobile compact Camera Preset cycler (fits 375px with zero clipping) */}
        <button
          type="button"
          onClick={handleCyclePreset}
          aria-label={`${tr.scene3d.cameraLabel}: ${activePresetLabel}`}
          title={`${tr.scene3d.cameraLabel}: ${activePresetLabel}`}
          className="ui-press ui-ease flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-surface text-accent transition-[background-color,color,transform] sm:hidden"
        >
          <ActivePresetIcon className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Connected segmented Camera Preset Radio Group (sm and above) */}
        <div
          role="radiogroup"
          aria-label={tr.scene3d.cameraLabel}
          className="hidden shrink-0 items-center rounded-[var(--radius-control)] bg-surface p-0.5 sm:flex"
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
                className={`ui-press ui-ease flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color,transform] lg:min-h-[34px] lg:min-w-0 lg:gap-1 lg:px-2 ${
                  active
                    ? 'bg-panel text-accent shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden whitespace-nowrap lg:inline">{label}</span>
              </button>
            );
          })}
        </div>

        <span aria-hidden="true" className="hidden mx-0.5 h-5 w-px shrink-0 bg-border-subtle sm:block" />

        {/* Reset camera view */}
        <button
          type="button"
          onClick={requestCameraReset}
          aria-label={tr.scene3d.resetCamera}
          title={tr.scene3d.resetCamera}
          className="ui-press ui-ease flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted transition-[background-color,color,transform] hover:bg-surface-hover hover:text-ink lg:min-h-[34px] lg:min-w-[34px]"
        >
          <Focus className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Floor grid toggle */}
        <button
          type="button"
          onClick={toggleGrid}
          aria-pressed={showGrid}
          aria-label={tr.canvas.toggleGrid}
          title={tr.canvas.toggleGrid}
          className={`ui-press ui-ease flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[var(--radius-control)] transition-[background-color,color,transform] lg:min-h-[34px] lg:min-w-[34px] ${
            showGrid
              ? 'bg-accent-soft text-accent'
              : 'text-muted hover:bg-surface-hover hover:text-ink'
          }`}
        >
          <Grid3x3 className="h-4 w-4" aria-hidden="true" />
        </button>

        <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border-subtle sm:mx-0.5" />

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
          className={`ui-press ui-ease flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-[var(--radius-control)] px-2 text-[0.8125rem] font-semibold tabular-nums transition-[background-color,color,transform] sm:gap-1.5 sm:px-2.5 lg:min-h-[34px] lg:min-w-0 lg:px-2 ${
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
              <span className="sm:hidden">{issues.length}</span>
              <span className="hidden sm:inline">{errorCount}</span>
              {warningCount > 0 && (
                <>
                  <AlertTriangle
                    className="ml-0.5 hidden h-3.5 w-3.5 shrink-0 text-status-warning-text sm:inline"
                    aria-hidden="true"
                  />
                  <span className="hidden text-status-warning-text sm:inline">
                    {warningCount}
                  </span>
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
              <span className="hidden lg:inline">{tr.scene3d.toggleIssues}</span>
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
