'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { AlertCircle, CheckCircle2, Info, Loader2, X } from 'lucide-react';
import { BudgetSummaryModal } from '@/components/BudgetSummaryModal';
import { CatalogDrawer } from '@/components/CatalogDrawer';
import { ExportModal } from '@/components/ExportModal';
import { MobileInspectorSheet } from '@/components/MobileInspectorSheet';
import { QuickSwapDock } from '@/components/QuickSwapDock';
import { RoomConfigModal } from '@/components/RoomConfigModal';
import { TemplatePickerModal } from '@/components/TemplatePickerModal';
import { TopBar } from '@/components/TopBar';
import type { Room3DSceneHandle } from '@/components/scene/Room3DScene';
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
  DEFAULT_ROOM_STYLE,
  getActiveVariant,
  loadPersistedProject,
  useLayoutStore,
} from '@/store/useLayoutStore';
import { useUiStore } from '@/store/useUiStore';

const TOAST_AUTO_DISMISS_MS = 2800;

function SceneLoadingFallback() {
  const locale = useUiStore((s) => s.locale);
  const tr = getTranslations(locale);

  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-canvas px-6 text-center">
      <div className="flex items-center gap-2.5 rounded-[var(--radius-panel)] border border-border-subtle bg-panel px-5 py-3.5 shadow-[var(--shadow-panel)]">
        <Loader2
          className="h-4 w-4 animate-spin text-accent"
          aria-hidden="true"
        />
        <div className="text-left">
          <p className="text-[0.875rem] font-semibold text-ink">
            {tr.scene3d.loadingTitle}
          </p>
          <p className="text-[0.8125rem] text-muted">
            {tr.scene3d.loadingHint}
          </p>
        </div>
      </div>
    </div>
  );
}

const Room3DScene = dynamic(() => import('@/components/scene/Room3DScene'), {
  ssr: false,
  loading: () => <SceneLoadingFallback />,
});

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

  const kind = toast?.kind ?? 'info';

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-0 top-[66px] z-50 flex justify-center px-4 lg:top-[76px]"
    >
      {toast && (
        <div
          role="status"
          className={`pointer-events-auto flex max-w-md items-center gap-2.5 rounded-[var(--radius-panel)] border bg-panel px-3.5 py-2.5 shadow-[var(--shadow-panel)] transition-[opacity,transform] ui-ease ${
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
            {toast.message}
          </span>

          <button
            type="button"
            onClick={() => clearToast(toast.id)}
            aria-label={tr.common.close}
            className="ui-press -my-2 -mr-2 ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-surface hover:text-ink lg:my-0 lg:mr-0 lg:h-6 lg:w-6"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function HomePage() {
  useKeyboardShortcuts();

  const project = useLayoutStore((s) => s.project);
  const hydrated = useLayoutStore((s) => s.hydrated);
  const locale = useUiStore((s) => s.locale);
  const syncThemeFromLightingMood = useUiStore(
    (s) => s.syncThemeFromLightingMood,
  );

  const sceneHandleRef = useRef<Room3DSceneHandle | null>(null);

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
        ui.requestCameraReset();
        ui.showToast(tr.toasts.hashLoaded, 'success');
      } else {
        const fallback =
          loadPersistedProject() ??
          createProjectFromTemplate(DEFAULT_TEMPLATE_ID, currentLocale);
        layout.loadProject(fallback, {
          resetHistory: true,
          markHydrated: true,
        });
        ui.clearSelection();
        ui.requestCameraReset();
        ui.showToast(tr.toasts.hashInvalid, 'error');
      }
    } else {
      const persisted = loadPersistedProject();
      if (persisted) {
        layout.loadProject(persisted, {
          resetHistory: true,
          markHydrated: true,
        });
      } else {
        const starter = createProjectFromTemplate(
          DEFAULT_TEMPLATE_ID,
          currentLocale,
        );
        layout.loadProject(starter, {
          resetHistory: true,
          markHydrated: true,
        });
      }
      ui.requestCameraReset();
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
        latestUi.requestCameraReset();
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
  const activeLightingMood =
    activeVariant.roomStyle?.lightingMood ?? DEFAULT_ROOM_STYLE.lightingMood;

  // Keep HUD Daylight / Twilight theme synchronized with active 3D lighting mood
  useEffect(() => {
    if (!hydrated) return;
    syncThemeFromLightingMood(activeLightingMood);
  }, [hydrated, activeLightingMood, syncThemeFromLightingMood]);

  // Skip full-room O(n^2) spatial analysis mid-drag; DragController3D already validates live placement.
  const isDragging3D = useUiStore((s) => s.isDragging3D);
  const pendingSnapshot = useLayoutStore((s) => s.pendingSnapshot);
  const analysisProject = isDragging3D && pendingSnapshot ? pendingSnapshot : project;
  const analysisVariant = useMemo(
    () => getActiveVariant({ project: analysisProject }),
    [analysisProject],
  );
  const issues = useMemo(
    () => analyzeSpatialIssues(analysisVariant, analysisProject.mode),
    [analysisVariant, analysisProject.mode],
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

  const captureCanvasDataUrl = useCallback(
    () => sceneHandleRef.current?.captureCanvasDataUrl() ?? null,
    [],
  );

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-canvas text-ink">
      {/* 100% Full-Viewport 3D Anime Stage */}
      <main className="absolute inset-0 h-full w-full">
        <Room3DScene
          issues={issues}
          sceneHandleRef={sceneHandleRef}
          onJumpToIssue={handleJumpToIssue}
        />
      </main>

      {/* Floating Anime Studio HUD Overlays */}
      <TopBar />
      <CatalogDrawer />
      <QuickSwapDock issues={issues} onJumpToIssue={handleJumpToIssue} />

      {/* Modals, Mobile Bottom Sheet & Toast */}
      <RoomConfigModal />
      <BudgetSummaryModal />
      <TemplatePickerModal />
      <ExportModal captureCanvasDataUrl={captureCanvasDataUrl} />
      <MobileInspectorSheet
        issues={issues}
        onJumpToIssue={handleJumpToIssue}
      />
      <ToastBanner />
    </div>
  );
}
