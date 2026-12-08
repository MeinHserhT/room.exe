'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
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
import { GRID_STEP_OPTIONS } from '@/lib/geometry';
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
  const gridStepCm = useUiStore((s) => s.gridStepCm);
  const showIssues = useUiStore((s) => s.showIssues);
  const isDragging3D = useUiStore((s) => s.isDragging3D);
  const leftDrawerOpen = useUiStore((s) => s.leftDrawerOpen);
  const selectedItemId = useUiStore((s) => s.selectedItemId);
  const selectedOpeningId = useUiStore((s) => s.selectedOpeningId);
  const setCameraPreset = useUiStore((s) => s.setCameraPreset);
  const setSceneTool = useUiStore((s) => s.setSceneTool);
  const toggleSceneTool = useUiStore((s) => s.toggleSceneTool);
  const orbitCameraBy = useUiStore((s) => s.orbitCameraBy);
  const requestCameraReset = useUiStore((s) => s.requestCameraReset);
  const setGridStepCm = useUiStore((s) => s.setGridStepCm);
  const toggleGrid = useUiStore((s) => s.toggleGrid);
  const toggleIssues = useUiStore((s) => s.toggleIssues);

  const tr = getTranslations(locale);
  const cycleIndexRef = useRef(0);
  const gridTriggerRef = useRef<HTMLButtonElement | null>(null);
  const gridPopoverRef = useRef<HTMLDivElement | null>(null);
  const stepRadioRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [gridPopoverOpen, setGridPopoverOpen] = useState(false);

  const hasRightDock = Boolean(selectedItemId || selectedOpeningId);

  useEffect(() => {
    if (isDragging3D && gridPopoverOpen) {
      setGridPopoverOpen(false);
    }
  }, [isDragging3D, gridPopoverOpen]);

  useEffect(() => {
    if (!gridPopoverOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (
        gridPopoverRef.current?.contains(target) ||
        gridTriggerRef.current?.contains(target)
      ) {
        return;
      }
      setGridPopoverOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setGridPopoverOpen(false);
        gridTriggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [gridPopoverOpen]);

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

  const handleStepKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (
      e.key !== 'ArrowRight' &&
      e.key !== 'ArrowLeft' &&
      e.key !== 'ArrowUp' &&
      e.key !== 'ArrowDown'
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const nextIndex =
      (index + delta + GRID_STEP_OPTIONS.length) % GRID_STEP_OPTIONS.length;
    const nextStep = GRID_STEP_OPTIONS[nextIndex];
    if (nextStep !== undefined) {
      setGridStepCm(nextStep);
      stepRadioRefs.current[nextIndex]?.focus();
    }
  };

  const activePresetItem =
    CAMERA_PRESET_ITEMS.find((p) => p.id === cameraPreset) ?? CAMERA_PRESET_ITEMS[0];
  const ActivePresetIcon = activePresetItem ? activePresetItem.icon : Box;
  const activePresetLabel = tr.scene3d.cameraPresets[cameraPreset];
  const activeToolLabel = tr.scene3d.tools[sceneTool];

  const desktopPaddingClass = hasRightDock
    ? 'lg:pl-3 lg:pr-[324px]'
    : 'lg:px-3';

  return (
    <div
      className={`pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-1.5 px-2 transition-[transform] ui-ease sm:px-3 lg:bottom-4 ${
        leftDrawerOpen ? 'lg:-translate-y-[200px]' : 'lg:translate-y-0'
      } ${desktopPaddingClass}`}
    >
      {/* Relative wrapper keeps upward popover outside overflow-x-auto so it never clips */}
      <div className="relative max-w-full">
        {/* Upward-opening Grid Settings Popover */}
        <div
          ref={gridPopoverRef}
          id="grid-settings-popover"
          role="dialog"
          aria-label={tr.gridControls.popoverTitle}
          aria-hidden={!gridPopoverOpen}
          inert={!gridPopoverOpen || undefined}
          className={`hud-surface ui-ease absolute bottom-full right-0 z-30 mb-2 w-[236px] origin-bottom rounded-[var(--radius-panel)] p-3 transition-[opacity,transform] ${
            gridPopoverOpen
              ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
              : 'pointer-events-none translate-y-1 scale-[var(--popover-scale)] opacity-0'
          }`}
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[0.8125rem] font-semibold text-ink">
                {tr.gridControls.popoverTitle}
              </span>
              <kbd
                title={tr.gridControls.shortcutHint}
                className="inline-flex h-6 min-w-[24px] items-center justify-center rounded-[var(--radius-chip)] border border-border-subtle bg-surface px-1.5 font-mono text-[0.8125rem] font-medium leading-none text-muted"
              >
                G
              </kbd>
            </div>

            <div className="space-y-1.5">
              <span
                id="grid-step-group-label"
                className="block text-[0.8125rem] font-medium text-muted"
              >
                {tr.gridControls.stepLabel}
              </span>
              <div
                role="radiogroup"
                aria-labelledby="grid-step-group-label"
                className="grid grid-cols-3 gap-0.5 rounded-[var(--radius-control)] bg-surface p-0.5"
              >
                {GRID_STEP_OPTIONS.map((step, index) => {
                  const active = gridStepCm === step;
                  return (
                    <button
                      key={step}
                      ref={(el) => {
                        stepRadioRefs.current[index] = el;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setGridStepCm(step)}
                      onKeyDown={(e) => handleStepKeyDown(e, index)}
                      className={`ui-press ui-ease flex min-h-[44px] items-center justify-center rounded-[var(--radius-inner)] px-1.5 font-mono text-[0.8125rem] font-medium tabular-nums transition-[background-color,color,transform] lg:min-h-[34px] ${
                        active
                          ? 'bg-panel text-accent shadow-[var(--shadow-sm)]'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      {step} cm
                    </button>
                  );
                })}
              </div>
            </div>

            <div aria-hidden="true" className="h-px w-full bg-border-subtle" />

            <div className="space-y-1">
              <button
                type="button"
                role="switch"
                aria-checked={showGrid}
                onClick={toggleGrid}
                className="ui-ease flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[var(--radius-control)] px-1 py-1 text-left transition-[background-color] hover:bg-surface lg:min-h-[34px]"
              >
                <span className="text-[0.8125rem] font-medium text-ink">
                  {tr.gridControls.fullRoomLabel}
                </span>
                <span
                  aria-hidden="true"
                  className={`ui-ease relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-[background-color] ${
                    showGrid ? 'bg-accent-solid' : 'bg-border-strong'
                  }`}
                >
                  <span
                    className={`ui-ease block h-4 w-4 rounded-full bg-[#FCFBF8] shadow-[var(--shadow-sm)] transition-[transform] ${
                      showGrid ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
              <p className="px-1 text-[0.8125rem] leading-snug text-muted">
                {tr.gridControls.localOnlyHint}
              </p>
            </div>
          </div>
        </div>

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
                  className={`ui-press ui-ease flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color,transform] lg:min-h-[34px] lg:min-w-[34px] lg:gap-1 lg:px-2 ${
                    active
                      ? 'bg-panel text-accent shadow-[var(--shadow-sm)]'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span
                    className={`hidden whitespace-nowrap ${
                      hasRightDock ? 'xl:inline' : 'lg:inline'
                    }`}
                  >
                    {label}
                  </span>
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

          <span
            aria-hidden="true"
            className="h-5 w-px shrink-0 bg-border-subtle sm:mx-0.5"
          />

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
                  <span className="hidden whitespace-nowrap lg:inline">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>

          <span
            aria-hidden="true"
            className="mx-0.5 hidden h-5 w-px shrink-0 bg-border-subtle sm:block"
          />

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

          {/* Grid settings trigger button */}
          <button
            ref={gridTriggerRef}
            type="button"
            onClick={() => setGridPopoverOpen((open) => !open)}
            aria-expanded={gridPopoverOpen}
            aria-haspopup="dialog"
            aria-controls="grid-settings-popover"
            aria-label={`${tr.gridControls.buttonAria} (${gridStepCm} cm)`}
            title={`${tr.gridControls.popoverTitle} (${gridStepCm} cm) · ${tr.gridControls.shortcutHint}`}
            className={`ui-press ui-ease flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-[var(--radius-control)] px-2 transition-[background-color,color,transform] lg:min-h-[34px] lg:min-w-0 lg:px-2 ${
              showGrid || gridPopoverOpen
                ? 'bg-accent-soft text-accent'
                : 'text-muted hover:bg-surface-hover hover:text-ink'
            }`}
          >
            <Grid3x3 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="font-mono text-[0.8125rem] font-medium leading-none tabular-nums">
              {gridStepCm}cm
            </span>
          </button>

          <span
            aria-hidden="true"
            className="h-5 w-px shrink-0 bg-border-subtle sm:mx-0.5"
          />

          {/* Spatial issues badge / cycler button */}
          <button
            type="button"
            onClick={handleIssuesClick}
            aria-pressed={issues.length === 0 ? showIssues : undefined}
            aria-label={
              issues.length > 0
                ? tr.canvas.issuesCountAria
                : tr.scene3d.toggleIssues
            }
            title={
              issues.length > 0
                ? tr.canvas.issuesCountAria
                : tr.scene3d.toggleIssues
            }
            className={`ui-press ui-ease flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-[var(--radius-control)] px-2 text-[0.8125rem] font-semibold tabular-nums transition-[background-color,color,transform] sm:gap-1.5 sm:px-2.5 lg:min-h-[34px] lg:min-w-[34px] lg:px-2 ${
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
                <AlertTriangle
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{warningCount}</span>
              </>
            ) : (
              <>
                <CheckCircle2
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span
                  className={`hidden whitespace-nowrap ${
                    hasRightDock ? 'xl:inline' : 'lg:inline'
                  }`}
                >
                  {tr.scene3d.toggleIssues}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Calm desktop interaction hint, shown only when bottom dock is collapsed and not dragging */}
      {!leftDrawerOpen && (
        <p
          aria-hidden={isDragging3D}
          className={`hidden max-w-full truncate select-none rounded-full bg-panel/75 px-3 py-0.5 text-[0.8125rem] text-muted backdrop-blur-sm transition-opacity ui-ease lg:block ${
            isDragging3D ? 'opacity-0' : 'opacity-90'
          }`}
        >
          {tr.scene3d.dragHint}
        </p>
      )}
    </div>
  );
}
