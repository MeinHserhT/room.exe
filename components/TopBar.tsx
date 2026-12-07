'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Download,
  LayoutGrid,
  Menu,
  Moon,
  Package,
  Pencil,
  Plus,
  Receipt,
  Redo2,
  Ruler,
  Share2,
  SlidersHorizontal,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { getTranslations } from '@/lib/i18n';
import { encodeProjectToHash } from '@/lib/share';
import { MAX_VARIANTS, useLayoutStore } from '@/store/useLayoutStore';
import { useUiStore } from '@/store/useUiStore';

export function TopBar() {
  const project = useLayoutStore((s) => s.project);
  const canUndo = useLayoutStore((s) => s.past.length > 0);
  const canRedo = useLayoutStore((s) => s.future.length > 0);
  const setProjectName = useLayoutStore((s) => s.setProjectName);
  const setUnit = useLayoutStore((s) => s.setUnit);
  const switchVariant = useLayoutStore((s) => s.switchVariant);
  const duplicateActiveVariant = useLayoutStore((s) => s.duplicateActiveVariant);
  const renameVariant = useLayoutStore((s) => s.renameVariant);
  const deleteVariant = useLayoutStore((s) => s.deleteVariant);
  const undo = useLayoutStore((s) => s.undo);
  const redo = useLayoutStore((s) => s.redo);

  const locale = useUiStore((s) => s.locale);
  const theme = useUiStore((s) => s.theme);
  const mobileSheet = useUiStore((s) => s.mobileSheet);
  const setLocale = useUiStore((s) => s.setLocale);
  const toggleTheme = useUiStore((s) => s.toggleTheme);
  const setActiveModal = useUiStore((s) => s.setActiveModal);
  const setMobileSheet = useUiStore((s) => s.setMobileSheet);
  const clearSelection = useUiStore((s) => s.clearSelection);
  const showToast = useUiStore((s) => s.showToast);

  const tr = getTranslations(locale);

  const [nameDraft, setNameDraft] = useState(project.name);
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [variantDraft, setVariantDraft] = useState('');
  const variantInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setNameDraft(project.name);
  }, [project.name]);

  useEffect(() => {
    if (editingVariantId && variantInputRef.current) {
      variantInputRef.current.focus();
      variantInputRef.current.select();
    }
  }, [editingVariantId]);

  const commitProjectName = () => {
    const trimmed = nameDraft.trim();
    if (trimmed.length === 0) {
      setNameDraft(project.name);
      return;
    }
    if (trimmed !== project.name) {
      setProjectName(trimmed);
    }
  };

  const startRenamingVariant = (id: string, currentLabel: string) => {
    setEditingVariantId(id);
    setVariantDraft(currentLabel);
  };

  const commitVariantRename = () => {
    if (!editingVariantId) return;
    const trimmed = variantDraft.trim();
    if (trimmed.length > 0) {
      renameVariant(editingVariantId, trimmed);
    }
    setEditingVariantId(null);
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
          return;
        }
      }
      showToast(tr.toasts.linkCopyFailed, 'error');
    } catch {
      showToast(tr.toasts.linkCopyFailed, 'error');
    }
  };

  const isDark = theme === 'dark';
  const atMaxVariants = project.variants.length >= MAX_VARIANTS;

  return (
    <header className="flex h-[56px] shrink-0 items-center justify-between gap-2 border-b border-border-subtle bg-panel px-2.5 lg:h-[52px] lg:gap-3 lg:px-4">
      {/* Left: Brand wordmark, project name, desktop Templates & Room config */}
      <div className="flex shrink-0 items-center gap-2">
        <span className="shrink-0 select-none text-[1.0625rem] font-bold tracking-[-0.025em] text-ink">
          {tr.app.brand}
        </span>

        <span
          aria-hidden="true"
          className="hidden h-4 w-px shrink-0 bg-border-subtle sm:block"
        />

        <input
          type="text"
          value={nameDraft}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={commitProjectName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              setNameDraft(project.name);
              e.currentTarget.blur();
            }
          }}
          aria-label={tr.topBar.projectNameLabel}
          placeholder={tr.topBar.projectNamePlaceholder}
          className="hidden h-8 w-[140px] min-w-[136px] truncate rounded-[var(--radius-control)] border border-transparent bg-transparent px-2 text-[0.875rem] font-medium text-ink transition-[background-color,border-color] ui-ease placeholder:text-muted hover:bg-surface focus:border-border-strong focus:bg-panel sm:block xl:w-[168px] 2xl:w-[188px]"
        />

        <div className="hidden items-center gap-0.5 lg:flex">
          <button
            type="button"
            onClick={() => setActiveModal('templates')}
            aria-label={tr.topBar.templates}
            title={tr.topBar.templates}
            className="ui-press inline-flex h-8 w-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] text-[0.8125rem] font-medium text-muted hover:bg-surface hover:text-ink 2xl:w-auto 2xl:px-2.5"
          >
            <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden 2xl:inline">{tr.topBar.templates}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveModal('room-config')}
            aria-label={tr.topBar.roomConfig}
            title={tr.topBar.roomConfig}
            className="ui-press inline-flex h-8 w-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] text-[0.8125rem] font-medium text-muted hover:bg-surface hover:text-ink 2xl:w-auto 2xl:px-2.5"
          >
            <Ruler className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden 2xl:inline">{tr.topBar.roomConfig}</span>
          </button>
        </div>
      </div>

      {/* Center: Connected segmented variant switcher (desktop) */}
      <div className="hidden min-w-0 flex-1 items-center justify-center gap-1 lg:flex">
        <div
          role="tablist"
          aria-label={tr.topBar.variantsLabel}
          className="no-scrollbar flex max-w-full items-center overflow-x-auto rounded-[var(--radius-control)] border border-border-subtle bg-surface p-0.5"
        >
          {project.variants.map((variant) => {
            const isActive = variant.id === project.activeVariantId;
            const isEditing = editingVariantId === variant.id;

            return (
              <div
                key={variant.id}
                className={`flex h-7 shrink-0 items-center rounded-[var(--radius-inner)] transition-[background-color,color] ui-ease ${
                  isActive
                    ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {isEditing ? (
                  <input
                    ref={variantInputRef}
                    type="text"
                    value={variantDraft}
                    onChange={(e) => setVariantDraft(e.target.value)}
                    onBlur={commitVariantRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitVariantRename();
                      } else if (e.key === 'Escape') {
                        setEditingVariantId(null);
                      }
                    }}
                    aria-label={tr.topBar.renameVariant}
                    className="h-6 w-[112px] rounded-[var(--radius-inner)] border border-accent bg-panel px-2 text-[0.8125rem] font-medium text-ink"
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => {
                        if (!isActive) {
                          switchVariant(variant.id);
                          clearSelection();
                        }
                      }}
                      onDoubleClick={() =>
                        startRenamingVariant(variant.id, variant.label)
                      }
                      title={tr.topBar.renameVariant}
                      className="h-7 whitespace-nowrap px-2.5 text-[0.8125rem] font-medium"
                    >
                      {variant.label}
                    </button>

                    {isActive && (
                      <button
                        type="button"
                        onClick={() =>
                          startRenamingVariant(variant.id, variant.label)
                        }
                        aria-label={tr.topBar.renameVariant}
                        title={tr.topBar.renameVariant}
                        className="ui-press mr-0.5 flex h-5 w-5 items-center justify-center rounded-[4px] text-muted hover:bg-surface hover:text-ink"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}

                    {project.variants.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteVariant(variant.id)}
                        aria-label={`${tr.topBar.deleteVariant} ${variant.label}`}
                        title={tr.topBar.deleteVariant}
                        className="ui-press mr-1 flex h-5 w-5 items-center justify-center rounded-[4px] text-muted hover:bg-status-error-soft hover:text-status-error-text"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleDuplicateVariant}
          disabled={atMaxVariants}
          aria-label={tr.topBar.duplicateVariant}
          title={
            atMaxVariants
              ? tr.topBar.maxVariantsHint
              : tr.topBar.duplicateVariant
          }
          className="ui-press flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border-subtle bg-panel text-muted hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Right: Desktop actions & Mobile drawer triggers */}
      <div className="flex shrink-0 items-center gap-1 lg:gap-1.5">
        {/* Mobile drawer triggers (< lg, min 44px tap targets) */}
        <div className="flex items-center gap-1 lg:hidden">
          <button
            type="button"
            onClick={() =>
              setMobileSheet(mobileSheet === 'catalog' ? null : 'catalog')
            }
            aria-pressed={mobileSheet === 'catalog'}
            className={`ui-press inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] border px-2.5 text-[0.8125rem] font-medium ${
              mobileSheet === 'catalog'
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border-subtle bg-panel text-ink hover:bg-surface'
            }`}
          >
            <Package className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden="true" />
            <span>{tr.mobile.catalogTab}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setMobileSheet(mobileSheet === 'inspector' ? null : 'inspector')
            }
            aria-pressed={mobileSheet === 'inspector'}
            className={`ui-press inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] border px-2.5 text-[0.8125rem] font-medium ${
              mobileSheet === 'inspector'
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border-subtle bg-panel text-ink hover:bg-surface'
            }`}
          >
            <SlidersHorizontal
              className="hidden h-4 w-4 shrink-0 sm:block"
              aria-hidden="true"
            />
            <span>{tr.mobile.inspectorTab}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setMobileSheet(mobileSheet === 'menu' ? null : 'menu')
            }
            aria-pressed={mobileSheet === 'menu'}
            aria-label={tr.mobile.menuTab}
            title={tr.mobile.menuTab}
            className={`ui-press flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] border ${
              mobileSheet === 'menu'
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border-subtle bg-panel text-muted hover:bg-surface hover:text-ink'
            }`}
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Desktop controls (>= lg) */}
        <div className="hidden items-center gap-1 lg:flex">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            aria-label={tr.topBar.undo}
            title={tr.topBar.undo}
            className="ui-press flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] text-muted hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            aria-label={tr.topBar.redo}
            title={tr.topBar.redo}
            className="ui-press flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] text-muted hover:bg-surface hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Redo2 className="h-4 w-4" aria-hidden="true" />
          </button>

          {/* Connected Unit toggle (cm / in) */}
          <div
            role="radiogroup"
            aria-label={tr.topBar.unitLabel}
            className="flex items-center rounded-[var(--radius-control)] border border-border-subtle bg-surface p-0.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={project.unit === 'metric'}
              onClick={() => setUnit('metric')}
              className={`h-7 rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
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
              className={`h-7 rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
                project.unit === 'imperial'
                  ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {tr.topBar.unitImperial}
            </button>
          </div>

          {/* Connected Locale toggle (VI / EN) */}
          <div
            role="radiogroup"
            aria-label={tr.topBar.languageLabel}
            className="flex items-center rounded-[var(--radius-control)] border border-border-subtle bg-surface p-0.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={locale === 'vi'}
              onClick={() => setLocale('vi')}
              className={`h-7 rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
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
              className={`h-7 rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
                locale === 'en'
                  ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                  : 'text-muted hover:text-ink'
              }`}
            >
              EN
            </button>
          </div>
        </div>

        {/* Theme toggle (visible on sm+ tablets & desktop; also inside mobile menu on narrow phones) */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={tr.topBar.themeToggle}
          title={isDark ? tr.topBar.themeLight : tr.topBar.themeDark}
          className="ui-press relative hidden h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted hover:bg-surface hover:text-ink sm:flex lg:h-8 lg:w-8"
        >
          <span className="relative flex h-4 w-4 items-center justify-center">
            <Sun
              aria-hidden="true"
              className={`theme-icon absolute h-4 w-4 ${
                isDark
                  ? 'rotate-0 scale-100 opacity-100'
                  : '-rotate-90 scale-75 opacity-0'
              }`}
            />
            <Moon
              aria-hidden="true"
              className={`theme-icon absolute h-4 w-4 ${
                isDark
                  ? 'rotate-90 scale-75 opacity-0'
                  : 'rotate-0 scale-100 opacity-100'
              }`}
            />
          </span>
        </button>

        <span
          aria-hidden="true"
          className="hidden h-4 w-px shrink-0 bg-border-subtle lg:block"
        />

        {/* Desktop Budget & Share */}
        <div className="hidden items-center gap-0.5 lg:flex">
          <button
            type="button"
            onClick={() => setActiveModal('budget')}
            aria-label={tr.topBar.budget}
            title={tr.topBar.budget}
            className="ui-press inline-flex h-8 w-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] text-[0.8125rem] font-medium text-muted hover:bg-surface hover:text-ink 2xl:w-auto 2xl:px-2.5"
          >
            <Receipt className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden 2xl:inline">{tr.topBar.budget}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            aria-label={tr.topBar.share}
            title={tr.topBar.share}
            className="ui-press inline-flex h-8 w-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] text-[0.8125rem] font-medium text-muted hover:bg-surface hover:text-ink 2xl:w-auto 2xl:px-2.5"
          >
            <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden 2xl:inline">{tr.topBar.share}</span>
          </button>
        </div>

        {/* Primary Cobalt CTA: Export PNG */}
        <button
          type="button"
          onClick={() => setActiveModal('export')}
          aria-label={tr.topBar.exportPng}
          title={tr.topBar.exportPng}
          className="ui-press inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] bg-accent-solid text-[0.8125rem] font-semibold text-accent-fg hover:bg-accent-solid-hover lg:h-8 lg:w-auto lg:px-3"
        >
          <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="hidden lg:inline">{tr.topBar.exportPng}</span>
        </button>
      </div>
    </header>
  );
}
