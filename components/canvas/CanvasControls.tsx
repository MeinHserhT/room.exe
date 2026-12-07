'use client';

import React, { useMemo } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Grid3X3,
  Maximize2,
  Minus,
  Plus,
  Ruler,
  ShieldAlert,
  SquareDashed,
} from 'lucide-react';
import type { SpatialIssue } from '@/lib/geometry/types';
import { t } from '@/lib/i18n';
import { MAX_ZOOM, MIN_ZOOM, useUiStore } from '@/store/useUiStore';

export interface CanvasControlsProps {
  issues: SpatialIssue[];
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitToScreen: () => void;
  onCycleIssue: () => void;
}

export function CanvasControls({
  issues,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitToScreen,
  onCycleIssue,
}: CanvasControlsProps) {
  const zoom = useUiStore((s) => s.zoom);
  const showGrid = useUiStore((s) => s.showGrid);
  const showClearance = useUiStore((s) => s.showClearance);
  const showMeasurements = useUiStore((s) => s.showMeasurements);
  const showIssues = useUiStore((s) => s.showIssues);
  const locale = useUiStore((s) => s.locale);

  const toggleGrid = useUiStore((s) => s.toggleGrid);
  const toggleClearance = useUiStore((s) => s.toggleClearance);
  const toggleMeasurements = useUiStore((s) => s.toggleMeasurements);
  const toggleIssues = useUiStore((s) => s.toggleIssues);

  const copy = t(locale);
  const zoomPercent = Math.round(zoom * 100);
  const canZoomOut = zoom > MIN_ZOOM + 0.005;
  const canZoomIn = zoom < MAX_ZOOM - 0.005;

  const { errorCount, warningCount } = useMemo(() => {
    let errors = 0;
    let warnings = 0;
    for (const issue of issues) {
      if (issue.severity === 'error') errors += 1;
      else warnings += 1;
    }
    return { errorCount: errors, warningCount: warnings };
  }, [issues]);

  const iconBtnClass =
    'ui-ease ui-press inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-inner)] text-[var(--text-primary)] hover:bg-[var(--bg-surface)] disabled:opacity-40 disabled:cursor-not-allowed';

  const toggleBtnBase =
    'ui-ease ui-press inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-inner)] px-1.5 sm:px-2 text-[13px] font-medium whitespace-nowrap';

  return (
    <div
      role="toolbar"
      aria-label={copy.canvas.fitToScreen}
      className="no-scrollbar pointer-events-auto absolute bottom-3 left-1/2 z-20 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-[var(--radius-panel)] border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1.5 shadow-[var(--shadow-panel)]"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Zoom controls */}
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={onZoomOut}
          disabled={!canZoomOut}
          aria-label={copy.canvas.zoomOut}
          title={copy.canvas.zoomOut}
          className={iconBtnClass}
        >
          <Minus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onResetZoom}
          aria-label={`${zoomPercent}% (100%)`}
          title="100%"
          className="ui-ease ui-press inline-flex h-8 min-w-[44px] sm:min-w-[50px] items-center justify-center rounded-[var(--radius-inner)] px-1 sm:px-1.5 font-mono text-[13px] font-medium tabular-nums text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
        >
          {zoomPercent}%
        </button>

        <button
          type="button"
          onClick={onZoomIn}
          disabled={!canZoomIn}
          aria-label={copy.canvas.zoomIn}
          title={copy.canvas.zoomIn}
          className={iconBtnClass}
        >
          <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onFitToScreen}
          aria-label={copy.canvas.fitToScreen}
          title={`${copy.canvas.fitToScreen} (0)`}
          className={iconBtnClass}
        >
          <Maximize2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>

      <div
        aria-hidden="true"
        className="mx-0.5 h-5 w-px shrink-0 bg-[var(--border-subtle)]"
      />

      {/* Layer toggles */}
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={toggleGrid}
          aria-pressed={showGrid}
          aria-label={copy.canvas.toggleGrid}
          title={copy.canvas.toggleGrid}
          className={`${toggleBtnBase} ${
            showGrid
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Grid3X3 className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden md:inline">{copy.canvas.toggleGrid}</span>
        </button>

        <button
          type="button"
          onClick={toggleClearance}
          aria-pressed={showClearance}
          aria-label={copy.canvas.toggleClearance}
          title={copy.canvas.toggleClearance}
          className={`${toggleBtnBase} ${
            showClearance
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
          }`}
        >
          <SquareDashed className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden md:inline">{copy.canvas.toggleClearance}</span>
        </button>

        <button
          type="button"
          onClick={toggleMeasurements}
          aria-pressed={showMeasurements}
          aria-label={copy.canvas.toggleMeasurements}
          title={copy.canvas.toggleMeasurements}
          className={`${toggleBtnBase} ${
            showMeasurements
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Ruler className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden md:inline">
            {copy.canvas.toggleMeasurements}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleIssues}
          aria-pressed={showIssues}
          aria-label={copy.canvas.toggleIssues}
          title={copy.canvas.toggleIssues}
          className={`${toggleBtnBase} ${
            showIssues
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
          }`}
        >
          <ShieldAlert className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden md:inline">{copy.canvas.toggleIssues}</span>
        </button>
      </div>

      {/* Spatial issues jump button (shown only when real spatial issues exist) */}
      {issues.length > 0 && (
        <>
          <div
            aria-hidden="true"
            className="mx-0.5 h-5 w-px shrink-0 bg-[var(--border-subtle)]"
          />

          <button
            type="button"
            onClick={onCycleIssue}
            aria-label={copy.canvas.issuesCountAria}
            title={copy.canvas.issuesCountAria}
            className={`ui-ease ui-press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[var(--radius-inner)] px-2 text-[13px] font-semibold tabular-nums ${
              errorCount > 0
                ? 'bg-[var(--status-error-soft)] text-[var(--status-error-text)] hover:opacity-90'
                : 'bg-[var(--status-warning-soft)] text-[var(--status-warning-text)] hover:opacity-90'
            }`}
          >
            {errorCount > 0 ? (
              <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span className="flex items-center gap-1.5 font-mono text-[13px]">
              {errorCount > 0 && <span>{errorCount}</span>}
              {errorCount > 0 && warningCount > 0 && (
                <span aria-hidden="true" className="opacity-50">
                  /
                </span>
              )}
              {warningCount > 0 && (
                <span
                  className={
                    errorCount > 0
                      ? 'text-[var(--status-warning-text)]'
                      : undefined
                  }
                >
                  {warningCount}
                </span>
              )}
            </span>
          </button>
        </>
      )}
    </div>
  );
}
