'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { BudgetSummaryModal } from '@/components/BudgetSummaryModal';
import { CatalogSidebar } from '@/components/CatalogSidebar';
import { ExportModal } from '@/components/ExportModal';
import { InspectorPanel } from '@/components/InspectorPanel';
import { MobileInspectorSheet } from '@/components/MobileInspectorSheet';
import { RoomConfigModal } from '@/components/RoomConfigModal';
import { TemplatePickerModal } from '@/components/TemplatePickerModal';
import { TopBar } from '@/components/TopBar';
import { FloorCanvas } from '@/components/canvas/FloorCanvas';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { analyzeSpatialIssues } from '@/lib/geometry';
import type { SpatialIssue } from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import { decodeProjectFromHash } from '@/lib/share';
import {
  DEFAULT_TEMPLATE_ID,
  createProjectFromTemplate,
} from '@/lib/templates';
import {
  getActiveVariant,
  loadPersistedProject,
  useLayoutStore,
} from '@/store/useLayoutStore';
import { useUiStore } from '@/store/useUiStore';

const TOAST_AUTO_DISMISS_MS = 2800;

function ToastBanner() {
  const toast = useUiStore((s) => s.toast);
  const locale = useUiStore((s) => s.locale);
  const clearToast = useUiStore((s) => s.clearToast);
  const tr = getTranslations(locale);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      clearToast(toast.id);
    }, TOAST_AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  const isVisible = toast !== null;
  const kind = toast?.kind ?? 'info';

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4"
    >
      <div
        role="status"
        className={`flex max-w-md items-center gap-2.5 rounded-[var(--radius-panel)] border bg-panel px-3.5 py-2.5 shadow-[var(--shadow-panel)] transition-[opacity,transform] ui-ease ${
          isVisible
            ? 'pointer-events-auto translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-2 opacity-0'
        } ${
          kind === 'success'
            ? 'border-status-success/40'
            : kind === 'error'
              ? 'border-status-error/50'
              : 'border-border-subtle'
        }`}
      >
        {kind === 'success' ? (
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-status-success"
            aria-hidden="true"
          />
        ) : kind === 'error' ? (
          <AlertCircle
            className="h-4 w-4 shrink-0 text-status-error-text"
            aria-hidden="true"
          />
        ) : (
          <Info className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
        )}

        <span className="text-[0.875rem] font-medium text-ink">
          {toast?.message ?? ''}
        </span>

        {isVisible && (
          <button
            type="button"
            onClick={() => clearToast(toast.id)}
            aria-label={tr.common.close}
            className="ui-press ml-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-surface hover:text-ink"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

export default function HomePage() {
  useKeyboardShortcuts();

  const project = useLayoutStore((s) => s.project);
  const locale = useUiStore((s) => s.locale);

  const canvasSvgRef = useRef<SVGSVGElement | null>(null);

  // Client-only initial hydration (URL hash -> localStorage -> default template)
  useEffect(() => {
    const ui = useUiStore.getState();
    ui.hydratePreferences();

    const currentLocale = useUiStore.getState().locale;
    const tr = getTranslations(currentLocale);
    const layout = useLayoutStore.getState();

    const rawHash = window.location.hash;
    if (rawHash && rawHash.startsWith('#s=')) {
      const decoded = decodeProjectFromHash(rawHash);
      if (decoded) {
        layout.loadProject(decoded, { resetHistory: true, markHydrated: true });
        ui.clearSelection();
        ui.requestFitToScreen();
        ui.showToast(tr.toasts.hashLoaded, 'success');
      } else {
        const fallback =
          loadPersistedProject() ??
          createProjectFromTemplate(DEFAULT_TEMPLATE_ID, currentLocale);
        layout.loadProject(fallback, { resetHistory: true, markHydrated: true });
        ui.clearSelection();
        ui.requestFitToScreen();
        ui.showToast(tr.toasts.hashInvalid, 'error');
      }
    } else {
      const persisted = loadPersistedProject();
      if (persisted) {
        layout.loadProject(persisted, { resetHistory: true, markHydrated: true });
      } else {
        const starter = createProjectFromTemplate(
          DEFAULT_TEMPLATE_ID,
          currentLocale,
        );
        layout.loadProject(starter, { resetHistory: true, markHydrated: true });
      }
      ui.requestFitToScreen();
    }

    const handleHashChange = () => {
      const nextHash = window.location.hash;
      if (!nextHash || !nextHash.startsWith('#s=')) return;
      const latestUi = useUiStore.getState();
      const latestTr = getTranslations(latestUi.locale);
      const decoded = decodeProjectFromHash(nextHash);
      if (decoded) {
        useLayoutStore
          .getState()
          .loadProject(decoded, { resetHistory: true, markHydrated: true });
        latestUi.clearSelection();
        latestUi.requestFitToScreen();
        latestUi.showToast(latestTr.toasts.hashLoaded, 'success');
      } else {
        latestUi.showToast(latestTr.toasts.hashInvalid, 'error');
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Keep browser tab title synced with active locale
  useEffect(() => {
    document.title = getTranslations(locale).app.pageTitle;
  }, [locale]);

  const activeVariant = useMemo(() => getActiveVariant({ project }), [project]);

  const issues = useMemo(
    () => analyzeSpatialIssues(activeVariant, project.mode),
    [activeVariant, project.mode],
  );

  const handleJumpToIssue = useCallback((issue: SpatialIssue) => {
    const ui = useUiStore.getState();
    ui.setFocusedIssueId(issue.id);
    if (issue.itemIds[0]) {
      ui.selectItem(issue.itemIds[0]);
    } else if (issue.openingId) {
      ui.selectOpening(issue.openingId);
    }
  }, []);

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-canvas text-ink">
      <TopBar />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <CatalogSidebar />

        <main className="relative flex min-w-0 flex-1 overflow-hidden bg-canvas">
          <FloorCanvas
            issues={issues}
            svgRef={canvasSvgRef}
            onJumpToIssue={handleJumpToIssue}
          />
        </main>

        <InspectorPanel issues={issues} onJumpToIssue={handleJumpToIssue} />
      </div>

      <RoomConfigModal />
      <BudgetSummaryModal />
      <TemplatePickerModal />
      <ExportModal issues={issues} />
      <MobileInspectorSheet
        issues={issues}
        onJumpToIssue={handleJumpToIssue}
      />
      <ToastBanner />
    </div>
  );
}
