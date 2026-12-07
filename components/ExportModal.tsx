'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Loader2,
  X,
} from 'lucide-react';
import {
  buildExportFilename,
  copyPngBlobToClipboard,
  downloadPngBlob,
  renderExportPng,
  type ExportOptions,
  type ExportPngResult,
  type ExportScale,
} from '@/lib/export-png';
import type { SpatialIssue } from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import { getActiveVariant, useLayoutStore } from '@/store/useLayoutStore';
import { useUiStore, type ThemeMode } from '@/store/useUiStore';

export interface ExportModalProps {
  issues: SpatialIssue[];
}

interface ExportSwitchRowProps {
  id: string;
  label: string;
  checked: boolean;
  onToggle: () => void;
}

function ExportSwitchRow({
  id,
  label,
  checked,
  onToggle,
}: ExportSwitchRowProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className="flex w-full items-center justify-between gap-3 rounded-[var(--radius-control)] px-2.5 py-2 text-left transition-[background-color] ui-ease hover:bg-surface"
    >
      <span className="text-[0.875rem] font-medium text-ink">{label}</span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-[background-color,border-color] ui-ease ${
          checked
            ? 'border-accent-solid bg-accent-solid'
            : 'border-border-strong bg-surface'
        }`}
      >
        <span
          className={`block h-3.5 w-3.5 rounded-full bg-panel shadow-[var(--shadow-sm)] transition-transform ui-ease ${
            checked ? 'translate-x-[17px]' : 'translate-x-[2px]'
          }`}
        />
      </span>
    </button>
  );
}

const PREVIEW_DEBOUNCE_MS = 140;

export function ExportModal({ issues }: ExportModalProps) {
  const project = useLayoutStore((s) => s.project);

  const activeModal = useUiStore((s) => s.activeModal);
  const locale = useUiStore((s) => s.locale);
  const appTheme = useUiStore((s) => s.theme);
  const showGrid = useUiStore((s) => s.showGrid);
  const showClearance = useUiStore((s) => s.showClearance);
  const setActiveModal = useUiStore((s) => s.setActiveModal);
  const showToast = useUiStore((s) => s.showToast);

  const isOpen = activeModal === 'export';
  const tr = getTranslations(locale);
  const activeVariant = useMemo(() => getActiveVariant({ project }), [project]);

  const [scale, setScale] = useState<ExportScale>(2);
  const [exportTheme, setExportTheme] = useState<ThemeMode>(appTheme);
  const [includeGrid, setIncludeGrid] = useState(true);
  const [includeClearance, setIncludeClearance] = useState(true);
  const [includeDimensions, setIncludeDimensions] = useState(true);
  const [includeLegend, setIncludeLegend] = useState(true);

  const [preview, setPreview] = useState<ExportPngResult | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [renderError, setRenderError] = useState(false);
  const [copiedJustNow, setCopiedJustNow] = useState(false);

  const wasOpenRef = useRef(false);
  const copyTimerRef = useRef<number | null>(null);

  // Sync defaults from current workspace theme/layer flags each time modal opens
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setExportTheme(appTheme);
      setIncludeGrid(showGrid);
      setIncludeClearance(showClearance);
      setRenderError(false);
      setCopiedJustNow(false);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, appTheme, showGrid, showClearance]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const options = useMemo<ExportOptions>(
    () => ({
      scale,
      theme: exportTheme,
      includeGrid,
      includeClearance,
      includeDoorSwings: includeClearance,
      includeDimensions,
      includeLegend,
    }),
    [
      scale,
      exportTheme,
      includeGrid,
      includeClearance,
      includeDimensions,
      includeLegend,
    ],
  );

  // Debounced live PNG preview generation while modal is open
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    setIsRendering(true);
    setRenderError(false);

    const timer = window.setTimeout(() => {
      renderExportPng(project, activeVariant, issues, options, locale)
        .then((result) => {
          if (cancelled) return;
          setPreview(result);
          setIsRendering(false);
        })
        .catch(() => {
          if (cancelled) return;
          setRenderError(true);
          setIsRendering(false);
        });
    }, PREVIEW_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, project, activeVariant, issues, options, locale]);

  const handleDownload = async () => {
    try {
      const target =
        preview ??
        (await renderExportPng(project, activeVariant, issues, options, locale));
      const filename = buildExportFilename(
        project.name,
        activeVariant.label,
        scale,
      );
      downloadPngBlob(target.blob, filename);
      showToast(tr.toasts.pngDownloaded, 'success');
    } catch {
      showToast(tr.toasts.pngExportFailed, 'error');
    }
  };

  const handleCopyImage = async () => {
    try {
      const target =
        preview ??
        (await renderExportPng(project, activeVariant, issues, options, locale));
      const status = await copyPngBlobToClipboard(target.blob);
      if (status === 'copied') {
        showToast(tr.toasts.pngCopied, 'success');
        setCopiedJustNow(true);
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
          setCopiedJustNow(false);
          copyTimerRef.current = null;
        }, 1600);
      } else if (status === 'unsupported') {
        showToast(tr.exportModal.copyNotSupported, 'info');
      } else {
        showToast(tr.toasts.pngCopyFailed, 'error');
      }
    } catch {
      showToast(tr.toasts.pngCopyFailed, 'error');
    }
  };

  const actionDisabled = isRendering || (!preview && renderError);

  return (
    <div
      aria-hidden={!isOpen}
      inert={!isOpen || undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setActiveModal(null);
        }
      }}
      className={`fixed inset-0 z-40 flex items-center justify-center bg-[#0F172A]/45 p-3 sm:p-4 transition-opacity ui-ease ${
        isOpen
          ? 'pointer-events-auto opacity-100'
          : 'pointer-events-none opacity-0'
      }`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-modal-title"
        className={`flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-[var(--radius-panel)] border border-border-subtle bg-panel shadow-[var(--shadow-modal)] transition-[opacity,transform] ui-ease ${
          isOpen
            ? 'scale-100 opacity-100'
            : 'scale-[var(--popover-scale)] opacity-0'
        }`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
          <div className="min-w-0">
            <h2
              id="export-modal-title"
              className="text-[1rem] font-semibold tracking-[-0.015em] text-ink"
            >
              {tr.exportModal.title}
            </h2>
            <p className="mt-0.5 text-[0.8125rem] text-muted">
              {tr.exportModal.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label={tr.common.close}
            className="ui-press flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted hover:bg-surface hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body: Live Preview + Options */}
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[minmax(0,1fr)_280px]">
          {/* Preview Stage */}
          <div className="flex min-h-[260px] flex-col items-center justify-center border-b border-border-subtle bg-canvas p-4 sm:p-5 md:border-b-0 md:border-r">
            <div className="relative flex w-full flex-1 items-center justify-center overflow-hidden rounded-[var(--radius-control)] border border-border-subtle bg-surface/60 p-3">
              {renderError ? (
                <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                  <AlertCircle
                    className="h-6 w-6 text-status-error-text"
                    aria-hidden="true"
                  />
                  <p className="text-[0.875rem] font-medium text-status-error-text">
                    {tr.toasts.pngExportFailed}
                  </p>
                </div>
              ) : preview ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={preview.dataUrl}
                    alt={tr.exportModal.previewAlt}
                    className={`max-h-[46dvh] w-auto max-w-full rounded-[var(--radius-inner)] object-contain shadow-[var(--shadow-sm)] transition-opacity ui-ease md:max-h-[54dvh] ${
                      isRendering ? 'opacity-55' : 'opacity-100'
                    }`}
                  />
                  <div
                    aria-hidden={!isRendering}
                    className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity ui-ease ${
                      isRendering ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    <div className="flex items-center gap-2 rounded-[var(--radius-control)] border border-border-strong bg-panel/95 px-3 py-1.5 text-[0.8125rem] font-medium text-ink shadow-[var(--shadow-panel)]">
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin text-accent"
                        aria-hidden="true"
                      />
                      <span>{tr.exportModal.exporting}</span>
                    </div>
                  </div>
                </>
              ) : (
                /* Matching layout skeleton on initial render */
                <div className="flex aspect-[4/3] w-full max-w-[540px] flex-col justify-between rounded-[var(--radius-inner)] border border-border-subtle bg-panel p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="h-5 w-40 rounded-[var(--radius-chip)] bg-surface" />
                    <div className="h-4 w-28 rounded-[var(--radius-chip)] bg-surface" />
                  </div>
                  <div className="my-4 flex flex-1 items-center justify-center rounded-[var(--radius-inner)] border border-dashed border-border-strong bg-canvas/70">
                    <div className="flex items-center gap-2 text-[0.8125rem] font-medium text-muted">
                      <Loader2
                        className="h-4 w-4 animate-spin text-accent"
                        aria-hidden="true"
                      />
                      <span>{tr.exportModal.exporting}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="h-4 rounded-[var(--radius-chip)] bg-surface" />
                    <div className="h-4 rounded-[var(--radius-chip)] bg-surface" />
                    <div className="h-4 rounded-[var(--radius-chip)] bg-surface" />
                  </div>
                </div>
              )}
            </div>

            {preview && !renderError && (
              <p className="mt-2.5 font-mono text-[0.8125rem] tabular-nums text-muted">
                {preview.width} × {preview.height} px · PNG
              </p>
            )}
          </div>

          {/* Options Column */}
          <div className="flex flex-col gap-5 bg-panel p-4 sm:p-5">
            {/* Resolution segmented control */}
            <section className="space-y-2">
              <span className="block text-[0.8125rem] font-semibold text-muted">
                {tr.exportModal.scaleLabel}
              </span>
              <div
                role="radiogroup"
                aria-label={tr.exportModal.scaleLabel}
                className="grid grid-cols-1 gap-1 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-0.5"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={scale === 2}
                  onClick={() => setScale(2)}
                  className={`flex h-9 items-center justify-between rounded-[var(--radius-inner)] px-3 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
                    scale === 2
                      ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <span>{tr.exportModal.scale2x}</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={scale === 3}
                  onClick={() => setScale(3)}
                  className={`flex h-9 items-center justify-between rounded-[var(--radius-inner)] px-3 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
                    scale === 3
                      ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <span>{tr.exportModal.scale3x}</span>
                </button>
              </div>
            </section>

            {/* Export theme segmented control */}
            <section className="space-y-2">
              <span className="block text-[0.8125rem] font-semibold text-muted">
                {tr.exportModal.themeLabel}
              </span>
              <div
                role="radiogroup"
                aria-label={tr.exportModal.themeLabel}
                className="grid grid-cols-2 gap-1 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-0.5"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={exportTheme === 'light'}
                  onClick={() => setExportTheme('light')}
                  className={`flex h-9 items-center justify-center rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
                    exportTheme === 'light'
                      ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <span className="truncate">{tr.exportModal.themeLight}</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={exportTheme === 'dark'}
                  onClick={() => setExportTheme('dark')}
                  className={`flex h-9 items-center justify-center rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
                    exportTheme === 'dark'
                      ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <span className="truncate">{tr.exportModal.themeDark}</span>
                </button>
              </div>
            </section>

            {/* Blueprint layer toggles */}
            <section className="space-y-1 border-t border-border-subtle pt-4">
              <ExportSwitchRow
                id="export-toggle-grid"
                label={tr.exportModal.includeGrid}
                checked={includeGrid}
                onToggle={() => setIncludeGrid((prev) => !prev)}
              />
              <ExportSwitchRow
                id="export-toggle-clearance"
                label={tr.exportModal.includeClearance}
                checked={includeClearance}
                onToggle={() => setIncludeClearance((prev) => !prev)}
              />
              <ExportSwitchRow
                id="export-toggle-dimensions"
                label={tr.exportModal.includeDimensions}
                checked={includeDimensions}
                onToggle={() => setIncludeDimensions((prev) => !prev)}
              />
              <ExportSwitchRow
                id="export-toggle-legend"
                label={tr.exportModal.includeLegend}
                checked={includeLegend}
                onToggle={() => setIncludeLegend((prev) => !prev)}
              />
            </section>
          </div>
        </div>

        {/* Footer: Secondary Copy image + Primary Cobalt Download PNG */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle px-5 py-3.5">
          <button
            type="button"
            disabled={actionDisabled}
            onClick={handleCopyImage}
            className="ui-press inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-4 text-[0.875rem] font-medium text-ink hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-45"
          >
            {copiedJustNow ? (
              <Check className="h-4 w-4 text-status-success" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {copiedJustNow ? tr.common.copied : tr.exportModal.copyImage}
            </span>
          </button>

          <button
            type="button"
            disabled={actionDisabled}
            onClick={handleDownload}
            className="ui-press inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent-solid px-4 text-[0.875rem] font-semibold text-accent-fg hover:bg-accent-solid-hover disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>{tr.exportModal.downloadPng}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
