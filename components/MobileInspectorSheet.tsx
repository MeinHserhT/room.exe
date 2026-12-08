'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  DoorOpen,
  LayoutGrid,
  Menu,
  Moon,
  Package,
  Plug,
  Plus,
  Receipt,
  Redo2,
  Ruler,
  Share2,
  SlidersHorizontal,
  SquareSplitHorizontal,
  Sun,
  Sunset,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { CatalogDrawerContent } from '@/components/CatalogDrawer';
import { QuickSwapContent } from '@/components/QuickSwapDock';
import type { LightingMood, SpatialIssue } from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import { encodeProjectToHash } from '@/lib/share';
import { formatDimensions, formatLength } from '@/lib/units';
import {
  DEFAULT_ROOM_STYLE,
  MAX_VARIANTS,
  getActiveVariant,
  useLayoutStore,
} from '@/store/useLayoutStore';
import { useUiStore } from '@/store/useUiStore';

export interface MobileInspectorSheetProps {
  issues: SpatialIssue[];
  onJumpToIssue?: (issue: SpatialIssue) => void;
}

type SheetTab = 'catalog' | 'inspector' | 'menu';

const LIGHTING_MOODS: LightingMood[] = ['morning', 'afternoon', 'night'];

function MobileMenuContent({ onClose }: { onClose: () => void }) {
  const project = useLayoutStore((s) => s.project);
  const canUndo = useLayoutStore((s) => s.past.length > 0);
  const canRedo = useLayoutStore((s) => s.future.length > 0);
  const setProjectName = useLayoutStore((s) => s.setProjectName);
  const setUnit = useLayoutStore((s) => s.setUnit);
  const updateRoomStyle = useLayoutStore((s) => s.updateRoomStyle);
  const switchVariant = useLayoutStore((s) => s.switchVariant);
  const duplicateActiveVariant = useLayoutStore(
    (s) => s.duplicateActiveVariant,
  );
  const deleteVariant = useLayoutStore((s) => s.deleteVariant);
  const undo = useLayoutStore((s) => s.undo);
  const redo = useLayoutStore((s) => s.redo);

  const locale = useUiStore((s) => s.locale);
  const setLocale = useUiStore((s) => s.setLocale);
  const setActiveModal = useUiStore((s) => s.setActiveModal);
  const clearSelection = useUiStore((s) => s.clearSelection);
  const showToast = useUiStore((s) => s.showToast);

  const tr = getTranslations(locale);
  const activeVariant = useMemo(() => getActiveVariant({ project }), [project]);
  const activeMood: LightingMood =
    activeVariant.roomStyle?.lightingMood ?? DEFAULT_ROOM_STYLE.lightingMood;

  const [nameDraft, setNameDraft] = useState(project.name);

  useEffect(() => {
    setNameDraft(project.name);
  }, [project.name]);

  const commitName = () => {
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameDraft(project.name);
      return;
    }
    if (trimmed !== project.name) {
      setProjectName(trimmed);
    }
  };

  const handleDuplicateVariant = () => {
    if (project.variants.length >= MAX_VARIANTS) {
      showToast(tr.toasts.maxVariantsReached, 'info');
      return;
    }
    const createdId = duplicateActiveVariant();
    if (createdId) {
      clearSelection();
      showToast(tr.toasts.variantDuplicated, 'success');
    }
  };

  const handleDeleteVariant = (id: string) => {
    if (project.variants.length <= 1) {
      showToast(tr.toasts.cannotDeleteLastVariant, 'info');
      return;
    }
    deleteVariant(id);
    clearSelection();
    showToast(tr.toasts.variantDeleted, 'info');
  };

  const handleShare = async () => {
    try {
      const hash = encodeProjectToHash(project);
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', hash);
        const fullUrl = `${window.location.origin}${window.location.pathname}${window.location.search}${hash}`;
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(fullUrl);
          showToast(tr.toasts.linkCopied, 'success');
          onClose();
          return;
        }
      }
      showToast(tr.toasts.linkCopyFailed, 'error');
    } catch {
      showToast(tr.toasts.linkCopyFailed, 'error');
    }
  };

  const atMaxVariants = project.variants.length >= MAX_VARIANTS;

  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
      {/* Project name */}
      <section>
        <label
          htmlFor="mobile-project-name"
          className="mb-1.5 block text-[0.8125rem] font-semibold text-muted"
        >
          {tr.topBar.projectNameLabel}
        </label>
        <input
          id="mobile-project-name"
          type="text"
          value={nameDraft}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              setNameDraft(project.name);
              e.currentTarget.blur();
            }
          }}
          placeholder={tr.topBar.projectNamePlaceholder}
          className="h-11 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-3 text-[0.875rem] font-medium text-ink transition-[background-color,border-color] ui-ease placeholder:text-muted focus:border-border-strong focus:bg-panel"
        />
      </section>

      {/* 3-Mood Lighting Switcher */}
      <section className="space-y-2 border-t border-border-subtle pt-4">
        <h3 className="text-[0.8125rem] font-semibold text-muted">
          {tr.scene3d.lightingMoodLabel}
        </h3>
        <div
          role="radiogroup"
          aria-label={tr.scene3d.lightingMoodLabel}
          className="grid grid-cols-3 gap-0.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-0.5"
        >
          {LIGHTING_MOODS.map((mood) => {
            const selected = activeMood === mood;
            const MoodIcon =
              mood === 'morning' ? Sun : mood === 'afternoon' ? Sunset : Moon;
            return (
              <button
                key={mood}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => updateRoomStyle({ lightingMood: mood })}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
                  selected
                    ? 'bg-panel text-accent shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <MoodIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tr.scene3d.lightingMoods[mood]}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Layout Variants */}
      <section className="space-y-2 border-t border-border-subtle pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[0.8125rem] font-semibold text-muted">
            {tr.topBar.variantsLabel}
          </h3>
          <button
            type="button"
            onClick={handleDuplicateVariant}
            disabled={atMaxVariants}
            className="ui-press inline-flex min-h-[44px] items-center gap-1 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-3 text-[0.8125rem] font-medium text-ink hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tr.common.duplicate}</span>
          </button>
        </div>

        <div className="space-y-1.5">
          {project.variants.map((variant) => {
            const isActive = variant.id === project.activeVariantId;
            return (
              <div
                key={variant.id}
                className={`flex min-h-[44px] items-center justify-between gap-2 rounded-[var(--radius-control)] border px-2 py-1 ${
                  isActive
                    ? 'border-accent bg-accent-soft'
                    : 'border-border-subtle bg-surface'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (!isActive) {
                      switchVariant(variant.id);
                      clearSelection();
                    }
                  }}
                  aria-pressed={isActive}
                  className={`flex min-h-[40px] min-w-0 flex-1 items-center justify-between gap-2 px-1.5 text-left text-[0.875rem] font-medium ${
                    isActive ? 'text-accent' : 'text-ink'
                  }`}
                >
                  <span className="truncate">{variant.label}</span>
                  <span className="shrink-0 font-mono text-[0.8125rem] tabular-nums text-muted">
                    {variant.items.length} {tr.common.items}
                  </span>
                </button>

                {project.variants.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteVariant(variant.id)}
                    aria-label={`${tr.topBar.deleteVariant} ${variant.label}`}
                    className="ui-press flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-status-error-soft hover:text-status-error-text"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Undo / Redo & Workspace Modals */}
      <section className="space-y-2 border-t border-border-subtle pt-4">
        <h3 className="text-[0.8125rem] font-semibold text-muted">
          {tr.mobile.toolsSection}
        </h3>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            className="ui-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.8125rem] font-medium leading-snug text-ink hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Undo2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tr.topBar.undo}</span>
          </button>

          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            className="ui-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.8125rem] font-medium leading-snug text-ink hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Redo2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tr.topBar.redo}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              setActiveModal('templates');
            }}
            className="ui-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.8125rem] font-medium leading-snug text-ink hover:bg-surface-hover"
          >
            <LayoutGrid
              className="h-4 w-4 shrink-0 text-muted"
              aria-hidden="true"
            />
            <span>{tr.topBar.templates}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              setActiveModal('room-config');
            }}
            className="ui-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.8125rem] font-medium leading-snug text-ink hover:bg-surface-hover"
          >
            <Ruler
              className="h-4 w-4 shrink-0 text-muted"
              aria-hidden="true"
            />
            <span>{tr.topBar.roomConfig}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              setActiveModal('budget');
            }}
            className="ui-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.8125rem] font-medium leading-snug text-ink hover:bg-surface-hover"
          >
            <Receipt
              className="h-4 w-4 shrink-0 text-muted"
              aria-hidden="true"
            />
            <span>{tr.topBar.budget}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="ui-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.8125rem] font-medium leading-snug text-ink hover:bg-surface-hover"
          >
            <Share2
              className="h-4 w-4 shrink-0 text-muted"
              aria-hidden="true"
            />
            <span>{tr.topBar.share}</span>
          </button>
        </div>
      </section>

      {/* Preferences: Units & Language */}
      <section className="space-y-3 border-t border-border-subtle pt-4">
        <h3 className="text-[0.8125rem] font-semibold text-muted">
          {tr.mobile.preferencesSection}
        </h3>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="mb-1.5 block text-[0.8125rem] font-medium text-muted">
              {tr.topBar.unitLabel}
            </span>
            <div
              role="radiogroup"
              aria-label={tr.topBar.unitLabel}
              className="grid grid-cols-2 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-0.5"
            >
              <button
                type="button"
                role="radio"
                aria-checked={project.unit === 'metric'}
                onClick={() => setUnit('metric')}
                className={`min-h-[44px] rounded-[var(--radius-inner)] text-[0.875rem] font-medium transition-[background-color,color] ui-ease ${
                  project.unit === 'metric'
                    ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {tr.topBar.unitMetric}
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={project.unit === 'imperial'}
                onClick={() => setUnit('imperial')}
                className={`min-h-[44px] rounded-[var(--radius-inner)] text-[0.875rem] font-medium transition-[background-color,color] ui-ease ${
                  project.unit === 'imperial'
                    ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {tr.topBar.unitImperial}
              </button>
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-[0.8125rem] font-medium text-muted">
              {tr.topBar.languageLabel}
            </span>
            <div
              role="radiogroup"
              aria-label={tr.topBar.languageLabel}
              className="grid grid-cols-2 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-0.5"
            >
              <button
                type="button"
                role="radio"
                aria-checked={locale === 'vi'}
                onClick={() => setLocale('vi')}
                className={`min-h-[44px] rounded-[var(--radius-inner)] text-[0.875rem] font-medium transition-[background-color,color] ui-ease ${
                  locale === 'vi'
                    ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                VI
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={locale === 'en'}
                onClick={() => setLocale('en')}
                className={`min-h-[44px] rounded-[var(--radius-inner)] text-[0.875rem] font-medium transition-[background-color,color] ui-ease ${
                  locale === 'en'
                    ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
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

  const [lastTab, setLastTab] = useState<SheetTab>('catalog');

  useEffect(() => {
    if (
      mobileSheet === 'catalog' ||
      mobileSheet === 'inspector' ||
      mobileSheet === 'menu'
    ) {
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
  const activeTab: SheetTab = mobileSheet ?? lastTab;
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

  const sheetAriaLabel =
    activeTab === 'catalog'
      ? tr.mobile.catalogTab
      : activeTab === 'inspector'
        ? tr.mobile.inspectorTab
        : tr.mobile.menuTab;

  return (
    <div className="lg:hidden">
      {/* Compact floating selection pill above SceneControlsHUD when sheet is closed */}
      <div
        aria-hidden={!showSelectionBar}
        inert={!showSelectionBar || undefined}
        className={`pointer-events-none fixed inset-x-3 bottom-[82px] z-30 flex justify-center transition-[opacity,transform] ui-ease ${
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
              <SlidersHorizontal
                className="h-4 w-4 shrink-0"
                aria-hidden="true"
              />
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
        className={`fixed inset-0 z-40 bg-[#121626]/55 transition-opacity ui-ease ${
          isSheetOpen
            ? 'pointer-events-auto opacity-100'
            : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Mounted Slide-Up Bottom Sheet */}
      <section
        role="dialog"
        aria-modal="true"
        aria-label={sheetAriaLabel}
        aria-hidden={!isSheetOpen}
        inert={!isSheetOpen || undefined}
        style={{ transitionDuration: '380ms' }}
        className={`fixed inset-x-0 bottom-0 z-40 flex w-full max-w-full flex-col overflow-hidden rounded-t-[var(--radius-panel)] border-t border-border-subtle bg-panel shadow-[var(--shadow-modal)] transition-transform ui-ease ${
          activeTab === 'catalog'
            ? 'max-h-[58dvh]'
            : 'h-[78dvh] max-h-[84dvh]'
        } ${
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
              className="grid min-w-0 flex-1 grid-cols-3 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'catalog'}
                onClick={() => setMobileSheet('catalog')}
                className={`flex min-h-[44px] items-center justify-center gap-1 rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
                  activeTab === 'catalog'
                    ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Package
                  className="hidden h-4 w-4 shrink-0 sm:block"
                  aria-hidden="true"
                />
                <span className="truncate">{tr.mobile.catalogTab}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'inspector'}
                onClick={() => setMobileSheet('inspector')}
                className={`flex min-h-[44px] items-center justify-center gap-1 rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
                  activeTab === 'inspector'
                    ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <SlidersHorizontal
                  className="hidden h-4 w-4 shrink-0 sm:block"
                  aria-hidden="true"
                />
                <span className="truncate">{tr.mobile.inspectorTab}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'menu'}
                onClick={() => setMobileSheet('menu')}
                className={`flex min-h-[44px] items-center justify-center gap-1 rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
                  activeTab === 'menu'
                    ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Menu
                  className="hidden h-4 w-4 shrink-0 sm:block"
                  aria-hidden="true"
                />
                <span className="truncate">{tr.mobile.menuTab}</span>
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

        {/* Sheet Body reusing CatalogDrawerContent, QuickSwapContent & MobileMenuContent */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {activeTab === 'catalog' ? (
            <CatalogDrawerContent onAfterAdd={() => setMobileSheet(null)} />
          ) : activeTab === 'inspector' ? (
            <QuickSwapContent
              issues={issues}
              onJumpToIssue={onJumpToIssue}
              onCloseMobile={() => setMobileSheet(null)}
              hideCloseButton
            />
          ) : (
            <MobileMenuContent onClose={() => setMobileSheet(null)} />
          )}
        </div>
      </section>
    </div>
  );
}
