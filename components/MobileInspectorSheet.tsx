'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  DoorOpen,
  Package,
  Plug,
  SlidersHorizontal,
  SquareSplitHorizontal,
  X,
} from 'lucide-react';
import { CatalogContent } from '@/components/CatalogSidebar';
import { InspectorContent } from '@/components/InspectorPanel';
import type { SpatialIssue } from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import { formatDimensions, formatLength } from '@/lib/units';
import { getActiveVariant, useLayoutStore } from '@/store/useLayoutStore';
import { useUiStore } from '@/store/useUiStore';

export interface MobileInspectorSheetProps {
  issues: SpatialIssue[];
  onJumpToIssue?: (issue: SpatialIssue) => void;
}

export function MobileInspectorSheet({
  issues,
  onJumpToIssue,
}: MobileInspectorSheetProps) {
  const project = useLayoutStore((s) => s.project);

  const locale = useUiStore((s) => s.locale);
  const mobileSheet = useUiStore((s) => s.mobileSheet);
  const selectedItemId = useUiStore((s) => s.selectedItemId);
  const selectedOpeningId = useUiStore((s) => s.selectedOpeningId);
  const setMobileSheet = useUiStore((s) => s.setMobileSheet);
  const clearSelection = useUiStore((s) => s.clearSelection);

  const tr = getTranslations(locale);
  const activeVariant = useMemo(() => getActiveVariant({ project }), [project]);

  const [lastTab, setLastTab] = useState<'catalog' | 'inspector'>('catalog');

  useEffect(() => {
    if (mobileSheet === 'catalog' || mobileSheet === 'inspector') {
      setLastTab(mobileSheet);
    }
  }, [mobileSheet]);

  const selectedItem = useMemo(
    () =>
      selectedItemId
        ? activeVariant.items.find((item) => item.id === selectedItemId) ?? null
        : null,
    [activeVariant.items, selectedItemId],
  );

  const selectedOpening = useMemo(
    () =>
      selectedOpeningId
        ? activeVariant.openings.find((op) => op.id === selectedOpeningId) ??
          null
        : null,
    [activeVariant.openings, selectedOpeningId],
  );

  const isSheetOpen = mobileSheet !== null;
  const activeTab = mobileSheet ?? lastTab;
  const showSelectionBar =
    mobileSheet === null && (selectedItem !== null || selectedOpening !== null);

  const selectionTitle = selectedItem
    ? selectedItem.label
    : selectedOpening
      ? tr.inspector.openingKindNames[selectedOpening.kind]
      : '';

  const selectionMeta = selectedItem
    ? formatDimensions(selectedItem.width, selectedItem.depth, project.unit)
    : selectedOpening
      ? formatLength(selectedOpening.width, project.unit)
      : '';

  return (
    <div className="lg:hidden">
      {/* Compact floating selection bar above CanvasControls when sheet is closed */}
      <div
        aria-hidden={!showSelectionBar}
        inert={!showSelectionBar || undefined}
        className={`pointer-events-none fixed inset-x-3 bottom-[68px] z-30 flex justify-center transition-[opacity,transform] ui-ease ${
          showSelectionBar
            ? 'translate-y-0 opacity-100'
            : 'translate-y-2 opacity-0'
        }`}
      >
        <div
          className={`flex min-h-[44px] w-full max-w-md items-center justify-between gap-2 overflow-hidden rounded-[var(--radius-panel)] border border-border-strong bg-panel pl-3 pr-1.5 shadow-[var(--shadow-panel)] ${
            showSelectionBar ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2.5 py-1.5">
            {selectedItem ? (
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 rounded-[4px] border border-border-strong"
                style={{ backgroundColor: selectedItem.color }}
              />
            ) : selectedOpening?.kind === 'door' ? (
              <DoorOpen
                className="h-4 w-4 shrink-0 text-muted"
                aria-hidden="true"
              />
            ) : selectedOpening?.kind === 'window' ? (
              <SquareSplitHorizontal
                className="h-4 w-4 shrink-0 text-muted"
                aria-hidden="true"
              />
            ) : selectedOpening ? (
              <Plug
                className="h-4 w-4 shrink-0 text-muted"
                aria-hidden="true"
              />
            ) : null}

            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.875rem] font-semibold leading-tight text-ink">
                {selectionTitle}
              </p>
              {selectionMeta && (
                <p className="truncate font-mono text-[0.8125rem] tabular-nums leading-tight text-muted">
                  {selectionMeta}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setMobileSheet('inspector')}
              className="ui-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-control)] bg-accent-soft px-3 text-[0.875rem] font-semibold text-accent hover:opacity-90"
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tr.common.edit}</span>
            </button>

            <button
              type="button"
              onClick={clearSelection}
              aria-label={tr.common.close}
              className="ui-press flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted hover:bg-surface hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Mounted Backdrop */}
      <div
        aria-hidden={!isSheetOpen}
        inert={!isSheetOpen || undefined}
        onClick={() => setMobileSheet(null)}
        style={{ transitionDuration: '300ms' }}
        className={`fixed inset-0 z-40 bg-[#0F172A]/45 transition-opacity ui-ease ${
          isSheetOpen
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Mounted Slide-Up Bottom Sheet */}
      <section
        role="dialog"
        aria-modal="true"
        aria-label={
          activeTab === 'catalog'
            ? tr.mobile.catalogTab
            : tr.mobile.inspectorTab
        }
        aria-hidden={!isSheetOpen}
        inert={!isSheetOpen || undefined}
        style={{ transitionDuration: '380ms' }}
        className={`fixed inset-x-0 bottom-0 z-40 flex h-[78dvh] max-h-[84dvh] w-full max-w-full flex-col overflow-hidden rounded-t-[var(--radius-panel)] border-t border-border-subtle bg-panel shadow-[var(--shadow-modal)] transition-transform ui-ease ${
          isSheetOpen
            ? 'pointer-events-auto translate-y-0'
            : 'pointer-events-none translate-y-full'
        }`}
      >
        {/* Sheet Drag Visual Rule & Tab Header (min 44x44px tap targets) */}
        <div className="flex shrink-0 flex-col border-b border-border-subtle bg-panel px-3 pb-2 pt-2">
          <div
            aria-hidden="true"
            className="mx-auto mb-2 h-1 w-9 rounded-full bg-border-strong"
          />

          <div className="flex items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label={tr.inspector.title}
              className="grid min-w-0 flex-1 grid-cols-2 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'catalog'}
                onClick={() => setMobileSheet('catalog')}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-inner)] px-3 text-[0.875rem] font-medium transition-[background-color,color] ui-ease ${
                  activeTab === 'catalog'
                    ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Package className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{tr.mobile.catalogTab}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'inspector'}
                onClick={() => setMobileSheet('inspector')}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-inner)] px-3 text-[0.875rem] font-medium transition-[background-color,color] ui-ease ${
                  activeTab === 'inspector'
                    ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <SlidersHorizontal
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">{tr.mobile.inspectorTab}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMobileSheet(null)}
              aria-label={tr.mobile.closeSheet}
              className="ui-press flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted hover:bg-surface hover:text-ink"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Sheet Body reusing CatalogContent & InspectorContent */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {activeTab === 'catalog' ? (
            <CatalogContent onAfterAdd={() => setMobileSheet(null)} />
          ) : (
            <InspectorContent
              issues={issues}
              onJumpToIssue={onJumpToIssue}
              onCloseMobile={() => setMobileSheet(null)}
            />
          )}
        </div>
      </section>
    </div>
  );
}
