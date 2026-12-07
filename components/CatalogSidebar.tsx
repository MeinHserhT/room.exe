'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  DoorOpen,
  Plug,
  Plus,
  Search,
  SquareSplitHorizontal,
  X,
} from 'lucide-react';
import {
  DEFAULT_CUSTOM_COLOR,
  FURNITURE_COLOR_SWATCHES,
  ROOM_CATEGORIES,
  createPlacedItemFromPreset,
  searchPresets,
} from '@/lib/catalog';
import {
  clampOpeningOffset,
  computeSnappedPosition,
  getBoundaryRects,
  getWallSegments,
} from '@/lib/geometry';
import type { CatalogPreset, OpeningKind } from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import {
  cmToDisplayValue,
  displayValueToCm,
  formatDimensions,
  parseLengthInput,
} from '@/lib/units';
import { getActiveVariant, useLayoutStore } from '@/store/useLayoutStore';
import { useUiStore } from '@/store/useUiStore';

export interface CatalogContentProps {
  onAfterAdd?: () => void;
}

const MIN_CUSTOM_DIM_CM = 15;
const MAX_CUSTOM_DIM_CM = 600;

function parseSafeCustomCm(raw: string, unit: 'metric' | 'imperial'): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = parseLengthInput(trimmed, unit);
  if (parsed !== null) return parsed;
  const num = Number(trimmed.replace(',', '.'));
  if (!Number.isFinite(num)) return null;
  return displayValueToCm(num, unit);
}

function clampCustomDim(cm: number | null, fallback: number): number {
  if (cm === null || !Number.isFinite(cm) || cm <= 0) return fallback;
  return Math.min(MAX_CUSTOM_DIM_CM, Math.max(MIN_CUSTOM_DIM_CM, cm));
}

export function CatalogContent({ onAfterAdd }: CatalogContentProps) {
  const project = useLayoutStore((s) => s.project);
  const addItem = useLayoutStore((s) => s.addItem);
  const addOpening = useLayoutStore((s) => s.addOpening);

  const locale = useUiStore((s) => s.locale);
  const selectItem = useUiStore((s) => s.selectItem);
  const selectOpening = useUiStore((s) => s.selectOpening);
  const showToast = useUiStore((s) => s.showToast);

  const tr = getTranslations(locale);
  const activeVariant = useMemo(() => getActiveVariant({ project }), [project]);

  const [query, setQuery] = useState('');
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customWidthInput, setCustomWidthInput] = useState(() =>
    String(cmToDisplayValue(100, project.unit)),
  );
  const [customDepthInput, setCustomDepthInput] = useState(() =>
    String(cmToDisplayValue(50, project.unit)),
  );
  const [customColor, setCustomColor] = useState(DEFAULT_CUSTOM_COLOR);
  const prevUnitRef = useRef(project.unit);

  useEffect(() => {
    if (prevUnitRef.current === project.unit) return;
    const oldUnit = prevUnitRef.current;
    prevUnitRef.current = project.unit;

    setCustomWidthInput((prev) => {
      const cm = parseSafeCustomCm(prev, oldUnit);
      return String(cmToDisplayValue(clampCustomDim(cm, 100), project.unit));
    });
    setCustomDepthInput((prev) => {
      const cm = parseSafeCustomCm(prev, oldUnit);
      return String(cmToDisplayValue(clampCustomDim(cm, 50), project.unit));
    });
  }, [project.unit]);

  const filteredPresets = useMemo(
    () => searchPresets(project.mode, query, locale),
    [project.mode, query, locale],
  );

  const groupedPresets = useMemo(() => {
    const groups: Array<{
      id: string;
      label: string;
      presets: CatalogPreset[];
    }> = [];

    for (const cat of ROOM_CATEGORIES) {
      const items = filteredPresets.filter((p) => p.category === cat.id);
      if (items.length > 0) {
        groups.push({
          id: cat.id,
          label: cat.label[locale],
          presets: items,
        });
      }
    }

    return groups;
  }, [filteredPresets, locale]);

  const computeCenterPlacement = (width: number, depth: number) => {
    const rects = getBoundaryRects(activeVariant.boundary);
    const largest = rects.reduce((best, r) =>
      r.width * r.height > best.width * best.height ? r : best,
    );

    let rawX = largest.x + (largest.width - width) / 2;
    let rawY = largest.y + (largest.height - depth) / 2;

    // Slightly stagger if an existing item is already centered on the same spot
    let attempts = 0;
    while (
      attempts < 6 &&
      activeVariant.items.some(
        (existing) =>
          Math.abs(existing.x - rawX) < 10 && Math.abs(existing.y - rawY) < 10,
      )
    ) {
      rawX += 15;
      rawY += 15;
      attempts += 1;
    }

    const probeItem = {
      id: 'draft',
      presetId: 'custom',
      category: 'custom',
      label: '',
      x: rawX,
      y: rawY,
      width,
      depth,
      rotation: 0,
      color: DEFAULT_CUSTOM_COLOR,
    };

    const snapped = computeSnappedPosition({
      item: probeItem,
      rawX,
      rawY,
      boundary: activeVariant.boundary,
      otherItems: activeVariant.items,
      mode: project.mode,
    });

    return { x: snapped.x, y: snapped.y };
  };

  const handleAddPreset = (preset: CatalogPreset) => {
    const pos = computeCenterPlacement(preset.defaultWidth, preset.defaultDepth);
    const created = createPlacedItemFromPreset(preset, {
      id: '',
      x: pos.x,
      y: pos.y,
      locale,
    });
    const { id: _unusedId, ...payload } = created;
    void _unusedId;

    const newId = addItem(payload);
    selectItem(newId);
    onAfterAdd?.();
  };

  const handleAddOpening = (kind: OpeningKind) => {
    const segments = getWallSegments(activeVariant.boundary);
    if (segments.length === 0) return;

    const defaultWidth = kind === 'door' ? 85 : kind === 'window' ? 120 : 15;
    const eligible = segments.filter((seg) => seg.length >= defaultWidth + 10);
    const pool = eligible.length > 0 ? eligible : segments;

    // Choose wall with fewest openings, preferring longer walls on ties
    const chosen = [...pool].sort((a, b) => {
      const countA = activeVariant.openings.filter((o) => o.wall === a.side).length;
      const countB = activeVariant.openings.filter((o) => o.wall === b.side).length;
      if (countA !== countB) return countA - countB;
      return b.length - a.length;
    })[0];

    if (!chosen) return;

    const width = Math.min(defaultWidth, Math.max(10, Math.floor(chosen.length)));
    const centeredOffset = Math.max(0, Math.round((chosen.length - width) / 2));
    const offset = clampOpeningOffset(
      { wall: chosen.side, offset: centeredOffset, width },
      activeVariant.boundary,
    );

    const newId = addOpening({
      kind,
      wall: chosen.side,
      offset,
      width,
      ...(kind === 'door' ? { swing: 'in-right' as const } : {}),
    });

    selectOpening(newId);
    showToast(tr.toasts.openingAdded, 'info');
    onAfterAdd?.();
  };

  const handleCreateCustomItem = (e: React.FormEvent) => {
    e.preventDefault();

    const parsedWidth = parseSafeCustomCm(customWidthInput, project.unit);
    const parsedDepth = parseSafeCustomCm(customDepthInput, project.unit);

    const width = clampCustomDim(parsedWidth, 100);
    const depth = clampCustomDim(parsedDepth, 50);
    const label = customName.trim() || tr.catalog.defaultCustomLabel;

    const pos = computeCenterPlacement(width, depth);
    const newId = addItem({
      presetId: 'custom',
      category: 'custom',
      label,
      x: pos.x,
      y: pos.y,
      width,
      depth,
      rotation: 0,
      color: customColor,
    });

    selectItem(newId);
    setCustomName('');
    setCustomWidthInput(String(cmToDisplayValue(width, project.unit)));
    setCustomDepthInput(String(cmToDisplayValue(depth, project.unit)));
    showToast(tr.toasts.itemAdded, 'success');
    onAfterAdd?.();
  };

  const unitSuffix = project.unit === 'metric' ? tr.topBar.unitMetric : tr.topBar.unitImperial;
  const hasQuery = query.trim().length > 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-panel">
      {/* Header & Search */}
      <div className="shrink-0 border-b border-border-subtle px-3 py-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[0.875rem] font-semibold tracking-[-0.01em] text-ink">
            {tr.catalog.title}
          </h2>
          <span className="text-[0.8125rem] tabular-nums text-muted">
            {filteredPresets.length}
          </span>
        </div>

        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr.catalog.searchPlaceholder}
            aria-label={tr.common.search}
            className="h-10 lg:h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface pl-8 pr-8 text-[0.875rem] text-ink transition-[background-color,border-color] ui-ease placeholder:text-muted focus:border-border-strong focus:bg-panel"
          />
          {hasQuery && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={tr.catalog.clearSearch}
              className="ui-press absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-surface-hover hover:text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Catalog List */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {/* Openings quick-add (room mode, hidden while actively filtering) */}
        {project.mode === 'room' && !hasQuery && (
          <section className="mb-4 border-b border-border-subtle pb-4">
            <h3 className="mb-2 px-1 text-[0.8125rem] font-semibold text-muted">
              {tr.catalog.openingsSection}
            </h3>
            <div className="grid grid-cols-3 gap-1 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-1">
              <button
                type="button"
                onClick={() => handleAddOpening('door')}
                className="ui-press flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-[var(--radius-inner)] bg-panel px-1 py-2 text-[0.8125rem] font-medium leading-tight text-ink shadow-[var(--shadow-sm)] hover:bg-surface-hover"
              >
                <DoorOpen className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                <span className="text-center">{tr.catalog.addDoor}</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddOpening('window')}
                className="ui-press flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-[var(--radius-inner)] bg-panel px-1 py-2 text-[0.8125rem] font-medium leading-tight text-ink shadow-[var(--shadow-sm)] hover:bg-surface-hover"
              >
                <SquareSplitHorizontal
                  className="h-4 w-4 shrink-0 text-muted"
                  aria-hidden="true"
                />
                <span className="text-center">{tr.catalog.addWindow}</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddOpening('outlet')}
                className="ui-press flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-[var(--radius-inner)] bg-panel px-1 py-2 text-[0.8125rem] font-medium leading-tight text-ink shadow-[var(--shadow-sm)] hover:bg-surface-hover"
              >
                <Plug className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                <span className="text-center">{tr.catalog.addOutlet}</span>
              </button>
            </div>
          </section>
        )}

        {/* Grouped Furniture Presets */}
        {groupedPresets.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <p className="text-[0.875rem] text-muted">{tr.catalog.noResults}</p>
            <button
              type="button"
              onClick={() => setQuery('')}
              className="ui-press mt-2.5 min-h-[44px] lg:min-h-0 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-3 py-1.5 text-[0.8125rem] font-medium text-ink hover:bg-surface-hover"
            >
              {tr.catalog.clearSearch}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {groupedPresets.map((group) => (
              <section key={group.id}>
                <h3 className="mb-1.5 px-1 text-[0.8125rem] font-semibold text-muted">
                  {group.label}
                </h3>
                <ul className="space-y-0.5">
                  {group.presets.map((preset) => (
                    <li key={preset.id}>
                      <button
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(
                            'application/x-room-preset',
                            preset.id,
                          );
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        onClick={() => handleAddPreset(preset)}
                        title={tr.catalog.clickToAddHint}
                        className="ui-press group flex min-h-[48px] w-full cursor-grab flex-col justify-center gap-0.5 rounded-[var(--radius-control)] px-2 py-1.5 text-left hover:bg-surface active:cursor-grabbing lg:min-h-0"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="h-3 w-3 shrink-0 rounded-[3px] border border-border-strong"
                            style={{ backgroundColor: preset.defaultColor }}
                          />
                          <span className="text-[0.875rem] font-medium leading-snug text-ink">
                            {preset.name[locale]}
                          </span>
                        </span>
                        <span className="pl-5 font-mono text-[0.8125rem] leading-tight tabular-nums text-muted">
                          {formatDimensions(
                            preset.defaultWidth,
                            preset.defaultDepth,
                            project.unit,
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Collapsible Custom Item Creator */}
      <div className="shrink-0 border-t border-border-subtle bg-panel">
        <button
          type="button"
          onClick={() => setCustomOpen((prev) => !prev)}
          aria-expanded={customOpen}
          className="flex min-h-[44px] w-full items-center justify-between px-3 py-2.5 text-[0.875rem] font-medium text-ink transition-[background-color] ui-ease hover:bg-surface lg:min-h-0"
        >
          <span className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-accent" aria-hidden="true" />
            <span>{tr.catalog.customItemSection}</span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 text-muted transition-transform ui-ease ${
              customOpen ? 'rotate-180' : 'rotate-0'
            }`}
          />
        </button>

        <div
          aria-hidden={!customOpen}
          inert={!customOpen || undefined}
          className="collapsible ui-ease"
          data-open={customOpen ? 'true' : 'false'}
        >
          <div className="collapsible-inner ui-ease">
            <form
              onSubmit={handleCreateCustomItem}
              className="space-y-2.5 px-3 pb-3 pt-1"
            >
              <div>
                <label
                  htmlFor="custom-item-name"
                  className="mb-1 block text-[0.8125rem] font-medium text-muted"
                >
                  {tr.catalog.customNameLabel}
                </label>
                <input
                  id="custom-item-name"
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder={tr.catalog.customNamePlaceholder}
                  className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.875rem] text-ink transition-[background-color,border-color] ui-ease placeholder:text-muted focus:border-border-strong focus:bg-panel"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="custom-item-width"
                    className="mb-1 block text-[0.8125rem] font-medium text-muted"
                  >
                    {tr.catalog.customWidthLabel} ({unitSuffix})
                  </label>
                  <input
                    id="custom-item-width"
                    type="text"
                    inputMode="decimal"
                    value={customWidthInput}
                    onChange={(e) => setCustomWidthInput(e.target.value)}
                    className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 font-mono text-[0.875rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel"
                  />
                </div>
                <div>
                  <label
                    htmlFor="custom-item-depth"
                    className="mb-1 block text-[0.8125rem] font-medium text-muted"
                  >
                    {tr.catalog.customDepthLabel} ({unitSuffix})
                  </label>
                  <input
                    id="custom-item-depth"
                    type="text"
                    inputMode="decimal"
                    value={customDepthInput}
                    onChange={(e) => setCustomDepthInput(e.target.value)}
                    className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 font-mono text-[0.875rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel"
                  />
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-[0.8125rem] font-medium text-muted">
                  {tr.catalog.customColorLabel}
                </span>
                <div
                  role="radiogroup"
                  aria-label={tr.catalog.customColorLabel}
                  className="grid grid-cols-8 gap-1.5"
                >
                  {FURNITURE_COLOR_SWATCHES.map((swatch) => {
                    const selected = customColor === swatch.hex;
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={swatch.label[locale]}
                        title={swatch.label[locale]}
                        onClick={() => setCustomColor(swatch.hex)}
                        className={`ui-press flex h-7 w-full items-center justify-center rounded-[var(--radius-inner)] border ${
                          selected
                            ? 'border-accent ring-2 ring-[var(--accent-ring)]'
                            : 'border-border-strong'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {selected && (
                          <Check
                            className="h-3.5 w-3.5 text-[#0F172A]"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                className="ui-press min-h-[44px] lg:min-h-0 h-9 w-full rounded-[var(--radius-control)] border border-border-strong bg-surface text-[0.875rem] font-medium text-ink hover:bg-surface-hover"
              >
                {tr.catalog.addCustomItem}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CatalogSidebar() {
  return (
    <aside className="hidden w-[288px] shrink-0 flex-col overflow-hidden border-r border-border-subtle bg-panel lg:flex">
      <CatalogContent />
    </aside>
  );
}
