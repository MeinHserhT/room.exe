'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Lock,
  Moon,
  RotateCw,
  Ruler,
  Sun,
  Sunset,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  FURNITURE_COLOR_SWATCHES,
  getDefaultHeightForSvgKind,
  getPresetById,
  getPresetsByCategory,
  getStyleVariantsForSvgKind,
  isDarkHex,
} from '@/lib/catalog';
import {
  BASE_GRID_CM,
  MIN_TABLETOP_DIM_CM,
  WALL_HEIGHT_CM,
  WALL_MOUNT_MIN_ELEVATION_CM,
  WALL_MOUNT_TOP_MARGIN_CM,
  canItemFitUnderTable,
  clampOpeningOffset,
  findSupportingSurfaceAt,
  getBoundaryAreaCm2,
  getItemAabb,
  getItemCorners,
  getItemHeightCm,
  getItemPlacementZone,
  getWallSegments,
  isWallMountedItem,
  normalizeQuarterRotation,
  polygonsIntersect,
  quantizeCmToStep,
  type QuarterRotation,
} from '@/lib/geometry';
import type {
  DisplayUnit,
  DoorSwing,
  LightingMood,
  PlacedItem,
  SpatialIssue,
  WallOpening,
  WallSide,
} from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import {
  MAX_ITEM_HEIGHT_CM,
  MIN_ITEM_HEIGHT_CM,
  sanitizeProductUrl,
} from '@/lib/share';
import {
  cmToDisplayValue,
  formatArea,
  formatDimensions,
  formatLength,
  formatWallLength,
  parseLengthOrFallbackCm,
} from '@/lib/units';
import {
  DEFAULT_ROOM_STYLE,
  getActiveVariant,
  useLayoutStore,
} from '@/store/useLayoutStore';
import { useUiStore } from '@/store/useUiStore';

export interface QuickSwapDockProps {
  issues: SpatialIssue[];
  onJumpToIssue?: (issue: SpatialIssue) => void;
}

export interface QuickSwapContentProps extends QuickSwapDockProps {
  onCloseMobile?: () => void;
  hideCloseButton?: boolean;
}

const DOOR_SWINGS: DoorSwing[] = [
  'in-left',
  'in-right',
  'out-left',
  'out-right',
];

const QUARTER_ROTATIONS: QuarterRotation[] = [0, 90, 180, 270];
const LIGHTING_MOODS: LightingMood[] = ['morning', 'afternoon', 'night'];
const MAX_PRICE = 1_000_000_000_000;
const MIN_FURNITURE_DIM_CM = 20;
const MAX_FURNITURE_DIM_CM = 500;

interface DraftLengthInputProps {
  id: string;
  label: string;
  valueCm: number;
  unit: DisplayUnit;
  minCm: number;
  maxCm: number;
  stepCm?: number;
  helperText?: string;
  disabled?: boolean;
  onCommitCm: (nextCm: number) => boolean | void;
}

function DraftLengthInput({
  id,
  label,
  valueCm,
  unit,
  minCm,
  maxCm,
  stepCm,
  helperText,
  disabled,
  onCommitCm,
}: DraftLengthInputProps) {
  const formatted = String(cmToDisplayValue(valueCm, unit));
  const [draft, setDraft] = useState(formatted);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatted);
    }
  }, [formatted, focused]);

  const commit = () => {
    const parsed = parseLengthOrFallbackCm(draft, unit);
    if (parsed !== null && Number.isFinite(parsed)) {
      let clamped = Math.min(maxCm, Math.max(minCm, parsed));
      if (stepCm !== undefined && stepCm > 0) {
        clamped = quantizeCmToStep(clamped, stepCm, minCm, maxCm);
      }
      const accepted = onCommitCm(clamped);
      if (accepted === false) {
        setDraft(formatted);
      } else {
        setDraft(String(cmToDisplayValue(clamped, unit)));
      }
    } else {
      setDraft(formatted);
    }
  };

  const useNumericStep = stepCm !== undefined && unit === 'metric';

  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1 block text-[0.8125rem] font-medium text-muted"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={useNumericStep ? 'number' : 'text'}
          inputMode="decimal"
          step={useNumericStep ? stepCm : undefined}
          min={useNumericStep ? minCm : undefined}
          max={useNumericStep ? maxCm : undefined}
          disabled={disabled}
          value={draft}
          onFocus={() => setFocused(true)}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            setFocused(false);
            commit();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur();
            } else if (e.key === 'Escape') {
              setDraft(formatted);
              e.currentTarget.blur();
            }
          }}
          className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface pl-2.5 pr-8 font-mono text-[0.8125rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel disabled:cursor-not-allowed disabled:opacity-55"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[0.8125rem] text-muted"
        >
          {unit === 'metric' ? 'cm' : 'in'}
        </span>
      </div>
      {helperText && (
        <p className="mt-1 font-mono text-[0.8125rem] tabular-nums text-muted">
          {helperText}
        </p>
      )}
    </div>
  );
}

interface ItemQuickSwapProps {
  item: PlacedItem;
  issues: SpatialIssue[];
  unit: DisplayUnit;
  onJumpToIssue?: (issue: SpatialIssue) => void;
  onCloseMobile?: () => void;
  hideCloseButton?: boolean;
}

function ItemQuickSwap({
  item,
  issues,
  unit,
  onJumpToIssue,
  onCloseMobile,
  hideCloseButton,
}: ItemQuickSwapProps) {
  const project = useLayoutStore((s) => s.project);
  const updateItem = useLayoutStore((s) => s.updateItem);
  const swapItemStyle = useLayoutStore((s) => s.swapItemStyle);
  const swapItemPreset = useLayoutStore((s) => s.swapItemPreset);
  const rotateItem = useLayoutStore((s) => s.rotateItem);
  const toggleLockItem = useLayoutStore((s) => s.toggleLockItem);
  const duplicateItem = useLayoutStore((s) => s.duplicateItem);
  const removeItem = useLayoutStore((s) => s.removeItem);
  const setItemSurfaceMode = useLayoutStore((s) => s.setItemSurfaceMode);

  const locale = useUiStore((s) => s.locale);
  const selectItem = useUiStore((s) => s.selectItem);
  const clearSelection = useUiStore((s) => s.clearSelection);
  const setFocusedIssueId = useUiStore((s) => s.setFocusedIssueId);
  const showToast = useUiStore((s) => s.showToast);

  const tr = getTranslations(locale);
  const activeVariant = useMemo(() => getActiveVariant({ project }), [project]);
  const currency = project.currency ?? 'VND';
  const currencySymbol = currency === 'VND' ? '₫' : '$';

  const currentPreset = useMemo(
    () => getPresetById(item.presetId),
    [item.presetId],
  );
  const svgKind = currentPreset?.svgKind ?? 'custom';
  const isWallItem = isWallMountedItem(item);
  const placementZone = useMemo(() => getItemPlacementZone(item), [item]);
  const minFootprintDimCm =
    placementZone === 'surface' ? MIN_TABLETOP_DIM_CM : MIN_FURNITURE_DIM_CM;

  const wallSegments = useMemo(
    () => (isWallItem ? getWallSegments(activeVariant.boundary) : []),
    [activeVariant.boundary, isWallItem],
  );
  const activeWallSide: WallSide = item.wallSide ?? 'top';
  const maxWallElevationCm = Math.max(
    WALL_MOUNT_MIN_ELEVATION_CM,
    WALL_HEIGHT_CM - WALL_MOUNT_TOP_MARGIN_CM - getItemHeightCm(item),
  );
  const currentWallElevationCm = item.elevationCm ?? 135;
  const wallHeightPresets = useMemo(
    () => [
      {
        id: 'low',
        label: tr.quickSwap.mountPresetLow,
        cm: Math.min(maxWallElevationCm, 95),
      },
      {
        id: 'eye',
        label: tr.quickSwap.mountPresetEye,
        cm: Math.min(maxWallElevationCm, 140),
      },
      {
        id: 'high',
        label: tr.quickSwap.mountPresetHigh,
        cm: Math.min(maxWallElevationCm, 205),
      },
    ],
    [
      maxWallElevationCm,
      tr.quickSwap.mountPresetEye,
      tr.quickSwap.mountPresetHigh,
      tr.quickSwap.mountPresetLow,
    ],
  );

  const handleSelectWallSide = (side: WallSide) => {
    if (item.locked || side === activeWallSide) return;
    const ok = updateItem(item.id, { wallSide: side });
    if (!ok) {
      showToast(tr.tileGrid.wallBlockedOpening, 'error');
    }
  };

  const handleCommitWallElevation = (nextElev: number) => {
    if (item.locked) return false;
    const clamped = Math.min(
      maxWallElevationCm,
      Math.max(WALL_MOUNT_MIN_ELEVATION_CM, nextElev),
    );
    const ok = updateItem(item.id, { elevationCm: clamped });
    if (!ok) {
      showToast(tr.tileGrid.wallBlockedOpening, 'error');
    }
    return ok;
  };

  const isOnSurface =
    !isWallItem &&
    (Boolean(item.supportItemId) || (item.elevationCm ?? 0) > 0);
  const elevationCm = Math.round(item.elevationCm ?? 0);

  const supportItem = useMemo(
    () =>
      !isWallItem && item.supportItemId
        ? activeVariant.items.find((other) => other.id === item.supportItemId) ??
          null
        : null,
    [activeVariant.items, isWallItem, item.supportItemId],
  );

  const supportingSurfaceAtCurrent = useMemo(() => {
    if (isWallItem || item.nonBlocking) return null;
    const aabb = getItemAabb(item);
    return findSupportingSurfaceAt({
      item,
      minXCm: aabb.minX,
      minYCm: aabb.minY,
      otherItems: activeVariant.items,
    });
  }, [activeVariant.items, isWallItem, item]);

  const underTable = useMemo(() => {
    if (isWallItem || isOnSurface || item.nonBlocking) return null;
    const itemCorners = getItemCorners(item);
    return (
      activeVariant.items.find(
        (other) =>
          other.id !== item.id &&
          canItemFitUnderTable(item, other) &&
          polygonsIntersect(itemCorners, getItemCorners(other), 0.5),
      ) ?? null
    );
  }, [activeVariant.items, isOnSurface, isWallItem, item]);

  const canToggleSurfaceMode =
    !isWallItem &&
    (isOnSurface ||
      (placementZone !== 'floor' && Boolean(supportingSurfaceAtCurrent)));
  const showPlacementLayerSection =
    !isWallItem &&
    (Boolean(item.supportItemId) ||
      isOnSurface ||
      Boolean(underTable) ||
      canToggleSurfaceMode);

  const handleSetSurfaceMode = (mode: 'surface' | 'floor') => {
    if (item.locked) return;
    if ((mode === 'surface' && isOnSurface) || (mode === 'floor' && !isOnSurface)) {
      return;
    }
    const ok = setItemSurfaceMode(item.id, mode);
    if (!ok) {
      showToast(tr.surfaceControls.cannotSwitchLayer, 'error');
    }
  };
  const styleOptions = useMemo(
    () => (item.customModelId ? [] : getStyleVariantsForSvgKind(svgKind)),
    [item.customModelId, svgKind],
  );
  const activeStyleId = item.styleVariant ?? styleOptions[0]?.id;

  const sameCategoryPresets = useMemo(
    () =>
      item.customModelId
        ? []
        : getPresetsByCategory(item.category, 'room'),
    [item.category, item.customModelId],
  );

  const effectiveHeightCm =
    item.height ??
    currentPreset?.defaultHeight ??
    getDefaultHeightForSvgKind(svgKind);

  const currentQuarterRotation = normalizeQuarterRotation(item.rotation);
  const itemDimensionsLabel = formatDimensions(item.width, item.depth, unit);

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [labelDraft, setLabelDraft] = useState(item.label);
  const [priceDraft, setPriceDraft] = useState(
    item.price !== undefined ? String(item.price) : '',
  );
  const [linkDraft, setLinkDraft] = useState(item.link ?? '');
  const [linkError, setLinkError] = useState(false);

  useEffect(() => {
    setLabelDraft(item.label);
  }, [item.id, item.label]);

  useEffect(() => {
    setPriceDraft(item.price !== undefined ? String(item.price) : '');
  }, [item.id, item.price]);

  useEffect(() => {
    setLinkDraft(item.link ?? '');
    setLinkError(false);
  }, [item.id, item.link]);

  const itemIssues = useMemo(
    () => issues.filter((issue) => issue.itemIds.includes(item.id)),
    [issues, item.id],
  );

  const commitLabel = () => {
    const trimmed = labelDraft.trim();
    if (!trimmed) {
      setLabelDraft(item.label);
      return;
    }
    if (trimmed !== item.label) {
      updateItem(item.id, { label: trimmed });
    }
  };

  const handleRotate90 = () => {
    if (item.locked) return;
    const ok = rotateItem(item.id, 90);
    if (!ok) {
      showToast(tr.tileGrid.rotateBlocked, 'error');
    }
  };

  const handleSetQuarterRotation = (targetDeg: QuarterRotation) => {
    if (item.locked || targetDeg === currentQuarterRotation) return;
    const delta = ((targetDeg - currentQuarterRotation) % 360 + 360) % 360;
    const ok = rotateItem(item.id, delta);
    if (!ok) {
      showToast(tr.tileGrid.rotateBlocked, 'error');
    }
  };

  const commitPrice = () => {
    let cleaned = priceDraft.replace(/[\s,]/g, '').trim();
    if (!cleaned) {
      if (item.price !== undefined) {
        updateItem(item.id, { price: undefined });
      }
      setPriceDraft('');
      return;
    }
    if (currency === 'VND' && /^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      cleaned = cleaned.replace(/\./g, '');
    }
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed) && parsed >= 0) {
      const clamped = Math.min(MAX_PRICE, parsed);
      updateItem(item.id, { price: clamped });
      setPriceDraft(String(clamped));
    } else {
      setPriceDraft(item.price !== undefined ? String(item.price) : '');
    }
  };

  const commitLink = () => {
    const trimmed = linkDraft.trim();
    if (!trimmed) {
      setLinkError(false);
      if (item.link !== undefined) {
        updateItem(item.id, { link: undefined });
      }
      return;
    }
    const sanitized = sanitizeProductUrl(trimmed);
    if (!sanitized) {
      setLinkError(true);
      return;
    }
    setLinkError(false);
    setLinkDraft(sanitized);
    if (sanitized !== item.link) {
      updateItem(item.id, { link: sanitized });
    }
  };

  const handleDuplicate = () => {
    const newId = duplicateItem(item.id);
    if (newId) {
      selectItem(newId);
      showToast(tr.toasts.itemDuplicated, 'info');
    } else {
      showToast(tr.tileGrid.placeNoSpace, 'error');
    }
  };

  const handleDelete = () => {
    removeItem(item.id);
    clearSelection();
    showToast(tr.toasts.itemDeleted, 'info');
  };

  const safeLinkHref = sanitizeProductUrl(item.link);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-panel">
      {/* Header: inline editable name + tile footprint + close button */}
      <div className="flex shrink-0 items-start justify-between gap-2 border-b border-border-subtle px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <input
            type="text"
            value={labelDraft}
            onChange={(e) => setLabelDraft(e.target.value)}
            onBlur={commitLabel}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') {
                setLabelDraft(item.label);
                e.currentTarget.blur();
              }
            }}
            aria-label={tr.inspector.nameLabel}
            className="h-8 w-full truncate rounded-[var(--radius-inner)] border border-transparent bg-transparent px-1.5 text-[0.9375rem] font-semibold tracking-[-0.015em] text-ink transition-[background-color,border-color] ui-ease hover:bg-surface focus:border-border-strong focus:bg-panel"
          />
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 px-1.5 font-mono text-[0.8125rem] tabular-nums text-muted">
            <span className="font-medium text-ink">{itemDimensionsLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{formatLength(effectiveHeightCm, unit)}</span>
          </p>
          {item.customModelName && (
            <p className="mt-0.5 flex items-center gap-1 px-1.5 text-[0.8125rem] text-muted">
              <Box className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
              <span className="truncate">{item.customModelName}</span>
            </p>
          )}
        </div>

        {!hideCloseButton && (
          <button
            type="button"
            onClick={clearSelection}
            aria-label={tr.quickSwap.deselect}
            title={tr.quickSwap.deselect}
            className="ui-press flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-surface hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3">
        {/* Quick Swap 3D Style */}
        {styleOptions.length > 1 && (
          <section className="space-y-1.5">
            <h3 className="text-[0.8125rem] font-semibold text-muted">
              {tr.quickSwap.styleVariantLabel}
            </h3>
            <div
              role="radiogroup"
              aria-label={tr.quickSwap.styleVariantLabel}
              className="grid grid-cols-1 gap-1 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-1"
            >
              {styleOptions.map((opt) => {
                const selected = activeStyleId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      if (!selected) {
                        swapItemStyle(item.id, opt.id);
                      }
                    }}
                    className={`ui-press flex min-h-[44px] items-center justify-between gap-2 rounded-[var(--radius-inner)] px-2.5 py-1.5 text-left text-[0.8125rem] font-medium transition-[background-color,color] ui-ease lg:min-h-0 lg:h-8 ${
                      selected
                        ? 'bg-panel text-accent shadow-[var(--shadow-sm)]'
                        : 'text-ink hover:bg-surface-hover'
                    }`}
                  >
                    <span className="truncate">{opt.name[locale]}</span>
                    {selected && (
                      <Check
                        className="h-3.5 w-3.5 shrink-0 text-accent"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Swap Furniture Type (same category) */}
        {sameCategoryPresets.length > 1 && (
          <section className="space-y-1.5">
            <label
              htmlFor="quickswap-same-category"
              className="block text-[0.8125rem] font-semibold text-muted"
            >
              {tr.quickSwap.sameCategoryLabel}
            </label>
            <select
              id="quickswap-same-category"
              value={item.presetId}
              disabled={Boolean(item.locked)}
              onChange={(e) => {
                const nextPreset = sameCategoryPresets.find(
                  (p) => p.id === e.target.value,
                );
                if (nextPreset && nextPreset.id !== item.presetId) {
                  const swapped = swapItemPreset(item.id, nextPreset, locale);
                  if (swapped) {
                    showToast(tr.toasts.itemSwapped, 'info');
                  } else {
                    showToast(tr.tileGrid.placeNoSpace, 'error');
                  }
                }
              }}
              className="h-11 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.875rem] text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel disabled:cursor-not-allowed disabled:opacity-55 lg:h-9"
            >
              {sameCategoryPresets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name[locale]} (
                  {formatDimensions(
                    preset.defaultWidth,
                    preset.defaultDepth,
                    unit,
                  )}
                  )
                </option>
              ))}
            </select>
          </section>
        )}

        {/* Color Swatches */}
        <section className="space-y-1.5">
          <h3 className="text-[0.8125rem] font-semibold text-muted">
            {tr.quickSwap.colorLabel}
          </h3>
          <div
            role="radiogroup"
            aria-label={tr.quickSwap.colorLabel}
            className="grid grid-cols-4 gap-2 sm:grid-cols-8 sm:gap-1.5"
          >
            {FURNITURE_COLOR_SWATCHES.map((swatch) => {
              const selected =
                item.color.toLowerCase() === swatch.hex.toLowerCase();
              const darkSwatch = isDarkHex(swatch.hex);
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={swatch.label[locale]}
                  title={swatch.label[locale]}
                  onClick={() => updateItem(item.id, { color: swatch.hex })}
                  className={`ui-press flex h-11 w-full items-center justify-center rounded-[var(--radius-inner)] border sm:h-8 lg:h-7 ${
                    selected
                      ? 'border-accent ring-2 ring-[var(--accent-ring)]'
                      : 'border-border-strong'
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                >
                  {selected && (
                    <Check
                      className={`h-3.5 w-3.5 ${
                        darkSwatch ? 'text-white' : 'text-[#1E1B2E]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Wall-Mounted Controls: Mounted Wall & Height from floor */}
        {isWallItem && (
          <section className="space-y-3 border-t border-border-subtle pt-3.5">
            <div className="space-y-1.5">
              <h3 className="text-[0.8125rem] font-semibold text-muted">
                {tr.quickSwap.wallMountLabel}
              </h3>
              <div
                role="radiogroup"
                aria-label={tr.quickSwap.wallMountLabel}
                className="grid grid-cols-2 gap-1 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-1"
              >
                {wallSegments.map((seg) => {
                  const selected = activeWallSide === seg.side;
                  return (
                    <button
                      key={seg.side}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={Boolean(item.locked)}
                      onClick={() => handleSelectWallSide(seg.side)}
                      className={`ui-press flex min-h-[44px] items-center justify-center rounded-[var(--radius-inner)] px-2 py-1.5 text-center text-[0.8125rem] font-medium leading-snug transition-[background-color,color] ui-ease disabled:cursor-not-allowed disabled:opacity-45 lg:min-h-[34px] ${
                        selected
                          ? 'bg-panel text-accent shadow-[var(--shadow-sm)]'
                          : 'text-muted hover:text-ink'
                      }`}
                    >
                      <span className="truncate">
                        {tr.inspector.wallNames[seg.side]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <DraftLengthInput
                id="quickswap-wall-elevation"
                label={tr.quickSwap.mountHeightLabel}
                valueCm={currentWallElevationCm}
                unit={unit}
                minCm={WALL_MOUNT_MIN_ELEVATION_CM}
                maxCm={maxWallElevationCm}
                stepCm={BASE_GRID_CM}
                disabled={Boolean(item.locked)}
                onCommitCm={handleCommitWallElevation}
              />
              <div className="grid grid-cols-3 gap-1">
                {wallHeightPresets.map((preset) => {
                  const active = Math.abs(currentWallElevationCm - preset.cm) < 1;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={Boolean(item.locked)}
                      onClick={() => handleCommitWallElevation(preset.cm)}
                      title={formatLength(preset.cm, unit)}
                      className={`ui-press flex min-h-[44px] flex-col items-center justify-center rounded-[var(--radius-inner)] border px-1.5 py-1 text-center transition-[background-color,color,border-color] ui-ease disabled:cursor-not-allowed disabled:opacity-45 lg:min-h-[34px] ${
                        active
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-border-subtle bg-surface text-ink hover:bg-surface-hover'
                      }`}
                    >
                      <span className="w-full truncate text-[0.8125rem] font-medium leading-tight">
                        {preset.label}
                      </span>
                      <span className="font-mono text-[0.8125rem] leading-tight tabular-nums text-muted">
                        {formatLength(preset.cm, unit)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Placement Layer (surface / under-table / floor) */}
        {showPlacementLayerSection && (
          <section className="space-y-2 border-t border-border-subtle pt-3.5">
            <h3 className="text-[0.8125rem] font-semibold text-muted">
              {tr.surfaceControls.layerLabel}
            </h3>

            {isOnSurface && supportItem ? (
              <p className="text-[0.8125rem] font-medium tabular-nums text-ink">
                {tr.surfaceControls.placedOn(supportItem.label, elevationCm)}
              </p>
            ) : underTable ? (
              <p className="text-[0.8125rem] font-medium text-ink">
                {tr.surfaceControls.tuckedUnder(underTable.label)}
              </p>
            ) : null}

            {canToggleSurfaceMode && (
              <>
                <div
                  role="radiogroup"
                  aria-label={tr.surfaceControls.layerLabel}
                  className="grid grid-cols-2 gap-0.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-0.5"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isOnSurface}
                    disabled={Boolean(item.locked)}
                    onClick={() => handleSetSurfaceMode('surface')}
                    className={`ui-press flex min-h-[44px] items-center justify-center rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease disabled:cursor-not-allowed disabled:opacity-45 lg:min-h-0 lg:h-8 ${
                      isOnSurface
                        ? 'bg-panel text-accent shadow-[var(--shadow-sm)]'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    <span className="truncate">{tr.surfaceControls.onSurface}</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!isOnSurface}
                    disabled={Boolean(item.locked)}
                    onClick={() => handleSetSurfaceMode('floor')}
                    className={`ui-press flex min-h-[44px] items-center justify-center rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease disabled:cursor-not-allowed disabled:opacity-45 lg:min-h-0 lg:h-8 ${
                      !isOnSurface
                        ? 'bg-panel text-accent shadow-[var(--shadow-sm)]'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    <span className="truncate">{tr.surfaceControls.onFloor}</span>
                  </button>
                </div>

                <p className="text-[0.8125rem] leading-snug text-muted">
                  {tr.surfaceControls.altToggleHint}
                </p>
              </>
            )}
          </section>
        )}

        {/* Quick Action Row */}
        <section className="grid grid-cols-2 gap-1.5 border-t border-border-subtle pt-3.5">
          {!isWallItem && (
            <button
              type="button"
              disabled={Boolean(item.locked)}
              onClick={handleRotate90}
              className="ui-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.8125rem] font-medium text-ink hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-45 lg:min-h-0 lg:h-9"
            >
              <RotateCw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tr.quickSwap.rotate90}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => toggleLockItem(item.id)}
            aria-pressed={Boolean(item.locked)}
            className={`ui-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-control)] border px-2.5 text-[0.8125rem] font-medium lg:min-h-0 lg:h-9 ${
              item.locked
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border-subtle bg-surface text-ink hover:bg-surface-hover'
            }`}
          >
            {item.locked ? (
              <Unlock className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {item.locked ? tr.quickSwap.unlock : tr.quickSwap.lock}
            </span>
          </button>

          <button
            type="button"
            onClick={handleDuplicate}
            className="ui-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.8125rem] font-medium text-ink hover:bg-surface-hover lg:min-h-0 lg:h-9"
          >
            <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tr.quickSwap.duplicate}</span>
          </button>

          <button
            type="button"
            onClick={handleDelete}
            className={`ui-press inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.8125rem] font-medium text-status-error-text hover:border-status-error hover:bg-status-error-soft lg:min-h-0 lg:h-9 ${
              isWallItem ? 'col-span-2' : ''
            }`}
          >
            <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tr.quickSwap.delete}</span>
          </button>
        </section>

        {/* Collapsible Details, Dimensions & Budget */}
        <section className="border-t border-border-subtle pt-3">
          <button
            type="button"
            onClick={() => setDetailsOpen((prev) => !prev)}
            aria-expanded={detailsOpen}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[var(--radius-control)] px-1 py-1.5 text-left text-[0.8125rem] font-semibold text-ink transition-[background-color] ui-ease hover:bg-surface lg:min-h-0"
          >
            <span className="truncate">{tr.quickSwap.detailsAndSize}</span>
            <span className="flex shrink-0 items-center gap-1.5">
              <span className="font-mono text-[0.8125rem] font-normal tabular-nums text-muted">
                {itemDimensionsLabel}
              </span>
              <ChevronDown
                aria-hidden="true"
                className={`h-4 w-4 text-muted transition-transform ui-ease ${
                  detailsOpen ? 'rotate-180' : 'rotate-0'
                }`}
              />
            </span>
          </button>

          <div
            aria-hidden={!detailsOpen}
            inert={!detailsOpen || undefined}
            className="collapsible ui-ease"
            data-open={detailsOpen ? 'true' : 'false'}
          >
            <div className="collapsible-inner ui-ease">
              <div className="space-y-3 pt-2.5">
                <div className="grid grid-cols-3 gap-2">
                  <DraftLengthInput
                    id="quickswap-item-width"
                    label={tr.inspector.widthLabel}
                    valueCm={item.width}
                    unit={unit}
                    minCm={minFootprintDimCm}
                    maxCm={MAX_FURNITURE_DIM_CM}
                    stepCm={BASE_GRID_CM}
                    disabled={Boolean(item.locked)}
                    onCommitCm={(nextCm) => {
                      const ok = updateItem(item.id, { width: nextCm });
                      if (!ok) {
                        showToast(
                          isWallItem
                            ? tr.tileGrid.wallBlockedOpening
                            : tr.tileGrid.placeNoSpace,
                          'error',
                        );
                      }
                      return ok;
                    }}
                  />
                  <DraftLengthInput
                    id="quickswap-item-depth"
                    label={tr.inspector.depthLabel}
                    valueCm={item.depth}
                    unit={unit}
                    minCm={
                      isWallItem
                        ? (currentPreset?.minDepth ?? 4)
                        : minFootprintDimCm
                    }
                    maxCm={MAX_FURNITURE_DIM_CM}
                    stepCm={isWallItem ? 1 : BASE_GRID_CM}
                    disabled={Boolean(item.locked)}
                    onCommitCm={(nextCm) => {
                      const ok = updateItem(item.id, { depth: nextCm });
                      if (!ok) {
                        showToast(
                          isWallItem
                            ? tr.tileGrid.wallBlockedOpening
                            : tr.tileGrid.placeNoSpace,
                          'error',
                        );
                      }
                      return ok;
                    }}
                  />
                  <DraftLengthInput
                    id="quickswap-item-height"
                    label={tr.quickSwap.heightLabel}
                    valueCm={effectiveHeightCm}
                    unit={unit}
                    minCm={MIN_ITEM_HEIGHT_CM}
                    maxCm={MAX_ITEM_HEIGHT_CM}
                    disabled={Boolean(item.locked)}
                    onCommitCm={(nextCm) => {
                      const ok = updateItem(item.id, { height: nextCm });
                      if (!ok && isWallItem) {
                        showToast(tr.tileGrid.wallBlockedOpening, 'error');
                      }
                      return ok;
                    }}
                  />
                </div>

                {/* 4-Way Quarter-Turn Rotation Control (floor/surface items only) */}
                {!isWallItem && (
                  <div>
                    <span className="mb-1 block text-[0.8125rem] font-medium text-muted">
                      {tr.inspector.rotationLabel}
                    </span>
                    <div
                      role="radiogroup"
                      aria-label={tr.inspector.rotationLabel}
                      className="grid grid-cols-4 gap-0.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-0.5"
                    >
                      {QUARTER_ROTATIONS.map((deg) => {
                        const active = currentQuarterRotation === deg;
                        return (
                          <button
                            key={deg}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            disabled={Boolean(item.locked)}
                            onClick={() => handleSetQuarterRotation(deg)}
                            className={`ui-press flex min-h-[44px] items-center justify-center rounded-[var(--radius-inner)] font-mono text-[0.8125rem] font-medium tabular-nums transition-[background-color,color] ui-ease disabled:cursor-not-allowed disabled:opacity-45 lg:min-h-0 lg:h-8 ${
                              active
                                ? 'bg-panel text-accent shadow-[var(--shadow-sm)]'
                                : 'text-muted hover:text-ink'
                            }`}
                          >
                            {deg}°
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <DraftLengthInput
                  id="quickswap-item-clearance"
                  label={tr.inspector.clearanceFront}
                  valueCm={item.clearance?.front ?? 0}
                  unit={unit}
                  minCm={0}
                  maxCm={200}
                  onCommitCm={(nextCm) => {
                    const current = item.clearance ?? {};
                    if (nextCm <= 0) {
                      const { front: _removed, ...rest } = current;
                      void _removed;
                      const hasOthers = Object.values(rest).some(
                        (v) => v !== undefined && v > 0,
                      );
                      updateItem(item.id, {
                        clearance: hasOthers ? rest : undefined,
                      });
                    } else {
                      updateItem(item.id, {
                        clearance: { ...current, front: nextCm },
                      });
                    }
                  }}
                />

                {/* Price */}
                <div>
                  <label
                    htmlFor="quickswap-item-price"
                    className="mb-1 block text-[0.8125rem] font-medium text-muted"
                  >
                    {tr.inspector.priceLabel} ({currency})
                  </label>
                  <div className="relative">
                    <input
                      id="quickswap-item-price"
                      type="text"
                      inputMode="decimal"
                      value={priceDraft}
                      onChange={(e) => setPriceDraft(e.target.value)}
                      onBlur={commitPrice}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur();
                      }}
                      placeholder={tr.inspector.pricePlaceholder}
                      className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface pl-2.5 pr-8 font-mono text-[0.8125rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease placeholder:text-muted focus:border-border-strong focus:bg-panel"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[0.8125rem] font-medium text-muted"
                    >
                      {currencySymbol}
                    </span>
                  </div>
                </div>

                {/* Product Link */}
                <div>
                  <label
                    htmlFor="quickswap-item-link"
                    className="mb-1 block text-[0.8125rem] font-medium text-muted"
                  >
                    {tr.inspector.linkLabel}
                  </label>
                  <input
                    id="quickswap-item-link"
                    type="url"
                    value={linkDraft}
                    onChange={(e) => {
                      setLinkDraft(e.target.value);
                      if (linkError) setLinkError(false);
                    }}
                    onBlur={commitLink}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    placeholder={tr.inspector.linkPlaceholder}
                    aria-invalid={linkError}
                    className={`h-9 w-full rounded-[var(--radius-control)] border bg-surface px-2.5 text-[0.8125rem] text-ink transition-[background-color,border-color] ui-ease placeholder:text-muted focus:bg-panel ${
                      linkError
                        ? 'border-status-error focus:border-status-error'
                        : 'border-border-subtle focus:border-border-strong'
                    }`}
                  />
                  {linkError && (
                    <p
                      role="alert"
                      className="mt-1 text-[0.8125rem] text-status-error-text"
                    >
                      {tr.inspector.invalidLinkError}
                    </p>
                  )}
                  {safeLinkHref && !linkError && (
                    <a
                      href={safeLinkHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 text-[0.8125rem] font-medium text-accent hover:underline"
                    >
                      <span>{tr.inspector.openLink}</span>
                      <ExternalLink
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Active Spatial Issues affecting this item */}
        {itemIssues.length > 0 && (
          <section className="space-y-1.5 border-t border-border-subtle pt-3.5">
            <h3 className="text-[0.8125rem] font-semibold text-muted">
              {tr.inspector.issuesSection}
            </h3>
            <div className="space-y-1.5">
              {itemIssues.map((issue) => {
                const isError = issue.severity === 'error';
                const copy = tr.issues.codes[issue.code];
                return (
                  <button
                    key={issue.id}
                    type="button"
                    onClick={() => {
                      setFocusedIssueId(issue.id);
                      onJumpToIssue?.(issue);
                      onCloseMobile?.();
                    }}
                    className={`ui-press flex w-full items-start gap-2 rounded-[var(--radius-control)] border-l-2 p-2 text-left ${
                      isError
                        ? 'border-status-error bg-status-error-soft text-status-error-text'
                        : 'border-status-warning bg-status-warning-soft text-status-warning-text'
                    }`}
                  >
                    {isError ? (
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                    ) : (
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-[0.8125rem] font-semibold leading-snug">
                        {copy.title}
                      </p>
                      <p className="mt-0.5 text-[0.8125rem] leading-snug text-ink">
                        {copy.description}
                      </p>
                      {issue.clearanceCm !== undefined && (
                        <p className="mt-0.5 font-mono text-[0.8125rem] tabular-nums">
                          {tr.issues.measuredGapPrefix}:{' '}
                          {formatLength(issue.clearanceCm, unit)}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

interface OpeningQuickSwapProps {
  opening: WallOpening;
  unit: DisplayUnit;
  hideCloseButton?: boolean;
}

function OpeningQuickSwap({
  opening,
  unit,
  hideCloseButton,
}: OpeningQuickSwapProps) {
  const project = useLayoutStore((s) => s.project);
  const updateOpening = useLayoutStore((s) => s.updateOpening);
  const removeOpening = useLayoutStore((s) => s.removeOpening);

  const locale = useUiStore((s) => s.locale);
  const clearSelection = useUiStore((s) => s.clearSelection);
  const showToast = useUiStore((s) => s.showToast);

  const tr = getTranslations(locale);
  const activeVariant = useMemo(() => getActiveVariant({ project }), [project]);
  const segments = useMemo(
    () => getWallSegments(activeVariant.boundary),
    [activeVariant.boundary],
  );
  const activeSegment =
    segments.find((seg) => seg.side === opening.wall) ?? segments[0];
  const wallLength = activeSegment?.length ?? 300;
  const maxWidth = Math.max(10, Math.min(300, Math.floor(wallLength)));
  const maxOffset = Math.max(
    0,
    wallLength - Math.min(opening.width, wallLength),
  );

  const handleWallChange = (nextWall: WallSide) => {
    const targetSeg = segments.find((s) => s.side === nextWall);
    const nextWidth = targetSeg
      ? Math.min(opening.width, Math.max(10, targetSeg.length))
      : opening.width;
    const clampedOffset = clampOpeningOffset(
      { wall: nextWall, offset: opening.offset, width: nextWidth },
      activeVariant.boundary,
    );
    updateOpening(opening.id, {
      wall: nextWall,
      width: nextWidth,
      offset: clampedOffset,
    });
  };

  const handleDelete = () => {
    removeOpening(opening.id);
    clearSelection();
    showToast(tr.toasts.openingDeleted, 'info');
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-panel">
      <div className="flex shrink-0 items-center justify-between border-b border-border-subtle px-3 py-2.5">
        <h2 className="text-[0.9375rem] font-semibold tracking-[-0.015em] text-ink">
          {tr.inspector.openingKindNames[opening.kind]}
        </h2>
        {!hideCloseButton && (
          <button
            type="button"
            onClick={clearSelection}
            aria-label={tr.quickSwap.deselect}
            title={tr.quickSwap.deselect}
            className="ui-press flex h-8 w-8 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-surface hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3">
        <div>
          <label
            htmlFor="quickswap-opening-wall"
            className="mb-1 block text-[0.8125rem] font-medium text-muted"
          >
            {tr.inspector.openingWallLabel}
          </label>
          <select
            id="quickswap-opening-wall"
            value={opening.wall}
            onChange={(e) => handleWallChange(e.target.value as WallSide)}
            className="h-10 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.875rem] text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel lg:h-9"
          >
            {segments.map((seg) => (
              <option key={seg.side} value={seg.side}>
                {tr.inspector.wallNames[seg.side]} (
                {formatWallLength(seg.length, unit)})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <DraftLengthInput
            id="quickswap-opening-offset"
            label={tr.inspector.openingOffsetLabel}
            valueCm={opening.offset}
            unit={unit}
            minCm={0}
            maxCm={maxOffset}
            onCommitCm={(nextCm) => {
              const clamped = clampOpeningOffset(
                { wall: opening.wall, offset: nextCm, width: opening.width },
                activeVariant.boundary,
              );
              updateOpening(opening.id, { offset: clamped });
            }}
          />

          <DraftLengthInput
            id="quickswap-opening-width"
            label={tr.inspector.openingWidthLabel}
            valueCm={opening.width}
            unit={unit}
            minCm={10}
            maxCm={maxWidth}
            onCommitCm={(nextWidth) => {
              const clampedOffset = clampOpeningOffset(
                { wall: opening.wall, offset: opening.offset, width: nextWidth },
                activeVariant.boundary,
              );
              updateOpening(opening.id, {
                width: nextWidth,
                offset: clampedOffset,
              });
            }}
          />
        </div>

        {opening.kind === 'door' && (
          <section className="space-y-2 border-t border-border-subtle pt-3.5">
            <h3 className="text-[0.8125rem] font-semibold text-muted">
              {tr.inspector.openingSwingLabel}
            </h3>
            <div
              role="radiogroup"
              aria-label={tr.inspector.openingSwingLabel}
              className="grid grid-cols-2 gap-1 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-1"
            >
              {DOOR_SWINGS.map((swing) => {
                const selected = (opening.swing ?? 'in-right') === swing;
                return (
                  <button
                    key={swing}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => updateOpening(opening.id, { swing })}
                    className={`min-h-[44px] rounded-[var(--radius-inner)] px-2 py-1.5 text-left text-[0.8125rem] font-medium leading-snug transition-[background-color,color] ui-ease lg:min-h-0 ${
                      selected
                        ? 'bg-panel text-accent shadow-[var(--shadow-sm)]'
                        : 'text-muted hover:text-ink'
                    }`}
                  >
                    {tr.inspector.swingNames[swing]}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section className="border-t border-border-subtle pt-3.5">
          <button
            type="button"
            onClick={handleDelete}
            className="ui-press inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface text-[0.875rem] font-medium text-status-error-text hover:border-status-error hover:bg-status-error-soft lg:min-h-0 lg:h-9"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>{tr.inspector.deleteOpening}</span>
          </button>
        </section>
      </div>
    </div>
  );
}

export function QuickSwapContent({
  issues,
  onJumpToIssue,
  onCloseMobile,
  hideCloseButton,
}: QuickSwapContentProps) {
  const project = useLayoutStore((s) => s.project);
  const updateRoomStyle = useLayoutStore((s) => s.updateRoomStyle);

  const selectedItemId = useUiStore((s) => s.selectedItemId);
  const selectedOpeningId = useUiStore((s) => s.selectedOpeningId);
  const locale = useUiStore((s) => s.locale);
  const gridStepCm = useUiStore((s) => s.gridStepCm);
  const selectItem = useUiStore((s) => s.selectItem);
  const selectOpening = useUiStore((s) => s.selectOpening);
  const setFocusedIssueId = useUiStore((s) => s.setFocusedIssueId);
  const setActiveModal = useUiStore((s) => s.setActiveModal);

  const tr = getTranslations(locale);
  const activeVariant = useMemo(() => getActiveVariant({ project }), [project]);
  const activeMood =
    activeVariant.roomStyle?.lightingMood ?? DEFAULT_ROOM_STYLE.lightingMood;

  const selectedItem = useMemo(
    () =>
      selectedItemId
        ? activeVariant.items.find((i) => i.id === selectedItemId) ?? null
        : null,
    [activeVariant.items, selectedItemId],
  );

  const selectedOpening = useMemo(
    () =>
      selectedOpeningId
        ? activeVariant.openings.find((o) => o.id === selectedOpeningId) ?? null
        : null,
    [activeVariant.openings, selectedOpeningId],
  );

  if (selectedItem) {
    return (
      <ItemQuickSwap
        item={selectedItem}
        issues={issues}
        unit={project.unit}
        onJumpToIssue={onJumpToIssue}
        onCloseMobile={onCloseMobile}
        hideCloseButton={hideCloseButton}
      />
    );
  }

  if (selectedOpening) {
    return (
      <OpeningQuickSwap
        opening={selectedOpening}
        unit={project.unit}
        hideCloseButton={hideCloseButton}
      />
    );
  }

  const floorAreaCm2 = getBoundaryAreaCm2(activeVariant.boundary);
  const furnitureAreaCm2 = activeVariant.items.reduce(
    (sum, item) => (item.nonBlocking ? sum : sum + item.width * item.depth),
    0,
  );
  const occupancyPct =
    floorAreaCm2 > 0
      ? Math.min(100, Math.round((furnitureAreaCm2 / floorAreaCm2) * 100))
      : 0;

  const sortedIssues = [...issues].sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === 'error' ? -1 : 1;
  });

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  const describeIssueTarget = (issue: SpatialIssue): string => {
    const names = issue.itemIds
      .map((id) => activeVariant.items.find((item) => item.id === id)?.label)
      .filter((n): n is string => Boolean(n));
    if (issue.openingId) {
      const opening = activeVariant.openings.find(
        (o) => o.id === issue.openingId,
      );
      if (opening) {
        names.push(tr.inspector.openingKindNames[opening.kind]);
      }
    }
    return names.join(', ');
  };

  const handleIssueClick = (issue: SpatialIssue) => {
    setFocusedIssueId(issue.id);
    if (issue.itemIds[0]) {
      selectItem(issue.itemIds[0]);
    } else if (issue.openingId) {
      selectOpening(issue.openingId);
    }
    onJumpToIssue?.(issue);
    onCloseMobile?.();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-panel">
      <div className="flex shrink-0 items-center justify-between border-b border-border-subtle px-3 py-3">
        <h2 className="text-[0.875rem] font-semibold tracking-[-0.01em] text-ink">
          {tr.inspector.roomOverview}
        </h2>
        <button
          type="button"
          onClick={() => {
            setActiveModal('room-config');
            onCloseMobile?.();
          }}
          className="ui-press inline-flex min-h-[44px] items-center gap-1 rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium text-accent hover:bg-accent-soft lg:min-h-[36px]"
        >
          <Ruler className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{tr.inspector.editRoom}</span>
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3">
        {/* Quick Lighting Mood Switcher */}
        <section className="space-y-1.5">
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
                mood === 'morning'
                  ? Sun
                  : mood === 'afternoon'
                    ? Sunset
                    : Moon;
              return (
                <button
                  key={mood}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => updateRoomStyle({ lightingMood: mood })}
                  className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease lg:min-h-[36px] ${
                    selected
                      ? 'bg-panel text-accent shadow-[var(--shadow-sm)]'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  <MoodIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr.scene3d.lightingMoods[mood]}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Room Summary Metrics */}
        <dl className="divide-y divide-border-subtle border-t border-border-subtle pt-2 text-[0.875rem]">
          <div className="flex items-center justify-between py-2">
            <dt className="text-muted">{tr.inspector.dimensionsLabel}</dt>
            <dd className="font-mono text-[0.8125rem] tabular-nums text-ink">
              {formatWallLength(activeVariant.boundary.width, project.unit)} ×{' '}
              {formatWallLength(activeVariant.boundary.height, project.unit)}
            </dd>
          </div>
          <div className="flex items-center justify-between py-2">
            <dt className="text-muted">{tr.gridControls.stepLabel}</dt>
            <dd className="font-mono text-[0.8125rem] tabular-nums text-ink">
              {gridStepCm} × {gridStepCm} cm
            </dd>
          </div>
          <div className="flex items-center justify-between py-2">
            <dt className="text-muted">{tr.inspector.floorAreaLabel}</dt>
            <dd className="font-mono text-[0.875rem] font-semibold tabular-nums text-ink">
              {formatArea(floorAreaCm2, project.unit)}
            </dd>
          </div>
          <div className="py-2">
            <div className="flex items-center justify-between">
              <dt className="text-muted">{tr.inspector.occupancyLabel}</dt>
              <dd className="font-mono text-[0.8125rem] tabular-nums text-ink">
                {occupancyPct}%
              </dd>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface">
              <div
                className="h-full w-full origin-left rounded-full bg-accent-solid transition-transform ui-ease"
                style={{ transform: `scaleX(${occupancyPct / 100})` }}
              />
            </div>
          </div>
          <div className="flex items-center justify-between py-2 last:pb-0">
            <dt className="text-muted">{tr.inspector.itemCountLabel}</dt>
            <dd className="font-mono font-medium tabular-nums text-ink">
              {activeVariant.items.length}
            </dd>
          </div>
        </dl>

        {/* Live Spatial Issues */}
        <section className="space-y-2.5 border-t border-border-subtle pt-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-[0.875rem] font-semibold text-ink">
              {tr.inspector.issuesSection}
            </h3>
            {issues.length > 0 && (
              <span className="text-[0.8125rem] tabular-nums">
                {errorCount > 0 && (
                  <span className="font-medium text-status-error-text">
                    {errorCount} {tr.inspector.errorsLabel}
                  </span>
                )}
                {errorCount > 0 && warningCount > 0 && (
                  <span className="text-muted"> · </span>
                )}
                {warningCount > 0 && (
                  <span className="font-medium text-status-warning-text">
                    {warningCount} {tr.inspector.warningsLabel}
                  </span>
                )}
              </span>
            )}
          </div>

          {sortedIssues.length === 0 ? (
            <div className="flex items-start gap-2 rounded-[var(--radius-control)] bg-status-success-soft px-3 py-2.5">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-status-success"
                aria-hidden="true"
              />
              <p className="text-[0.8125rem] leading-snug text-ink">
                {tr.inspector.noIssues}
              </p>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {sortedIssues.map((issue) => {
                const isError = issue.severity === 'error';
                const copy = tr.issues.codes[issue.code];
                const targetNames = describeIssueTarget(issue);

                return (
                  <li key={issue.id}>
                    <button
                      type="button"
                      onClick={() => handleIssueClick(issue)}
                      className={`ui-press flex w-full items-start gap-2 rounded-[var(--radius-control)] border-l-2 px-2.5 py-2 text-left transition-[background-color] ui-ease ${
                        isError
                          ? 'border-status-error bg-status-error-soft hover:bg-status-error-soft/80'
                          : 'border-status-warning bg-status-warning-soft hover:bg-status-warning-soft/80'
                      }`}
                    >
                      {isError ? (
                        <AlertCircle
                          className="mt-0.5 h-4 w-4 shrink-0 text-status-error-text"
                          aria-hidden="true"
                        />
                      ) : (
                        <AlertTriangle
                          className="mt-0.5 h-4 w-4 shrink-0 text-status-warning-text"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-[0.8125rem] font-semibold leading-snug ${
                            isError
                              ? 'text-status-error-text'
                              : 'text-status-warning-text'
                          }`}
                        >
                          {copy.title}
                        </p>
                        {targetNames && (
                          <p className="mt-0.5 truncate text-[0.8125rem] text-ink">
                            {targetNames}
                          </p>
                        )}
                        {issue.clearanceCm !== undefined && (
                          <p className="mt-0.5 font-mono text-[0.8125rem] tabular-nums text-muted">
                            {tr.issues.measuredGapPrefix}:{' '}
                            {formatLength(issue.clearanceCm, project.unit)}
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

export function QuickSwapDock({ issues, onJumpToIssue }: QuickSwapDockProps) {
  const project = useLayoutStore((s) => s.project);
  const selectedItemId = useUiStore((s) => s.selectedItemId);
  const selectedOpeningId = useUiStore((s) => s.selectedOpeningId);
  const locale = useUiStore((s) => s.locale);
  const setActiveModal = useUiStore((s) => s.setActiveModal);

  const tr = getTranslations(locale);
  const activeVariant = useMemo(() => getActiveVariant({ project }), [project]);

  const hasSelection = useMemo(() => {
    if (selectedItemId) {
      return activeVariant.items.some((item) => item.id === selectedItemId);
    }
    if (selectedOpeningId) {
      return activeVariant.openings.some((op) => op.id === selectedOpeningId);
    }
    return false;
  }, [
    activeVariant.items,
    activeVariant.openings,
    selectedItemId,
    selectedOpeningId,
  ]);

  const floorAreaCm2 = useMemo(
    () => getBoundaryAreaCm2(activeVariant.boundary),
    [activeVariant.boundary],
  );

  const errorCount = useMemo(
    () => issues.filter((i) => i.severity === 'error').length,
    [issues],
  );
  const warningCount = issues.length - errorCount;

  const firstIssue = useMemo(() => {
    const firstError = issues.find((i) => i.severity === 'error');
    return firstError ?? issues[0] ?? null;
  }, [issues]);

  return (
    <aside
      aria-label={tr.quickSwap.title}
      className="pointer-events-none fixed bottom-3 right-3 top-[72px] z-20 hidden flex-col items-end lg:flex"
    >
      {hasSelection ? (
        <div className="pointer-events-auto flex max-h-full w-[304px] flex-col overflow-hidden rounded-[var(--radius-panel)] border border-border-subtle bg-panel shadow-[var(--shadow-panel)]">
          <QuickSwapContent issues={issues} onJumpToIssue={onJumpToIssue} />
        </div>
      ) : (
        <div className="pointer-events-auto flex items-center gap-1 rounded-[var(--radius-panel)] border border-border-subtle bg-panel p-1 shadow-[var(--shadow-panel)]">
          <button
            type="button"
            onClick={() => setActiveModal('room-config')}
            title={tr.topBar.roomConfig}
            className="ui-press inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 font-mono text-[0.8125rem] font-medium tabular-nums text-ink hover:bg-surface"
          >
            <Ruler className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <span>{formatArea(floorAreaCm2, project.unit)}</span>
          </button>

          {firstIssue && (
            <>
              <span
                aria-hidden="true"
                className="h-4 w-px bg-border-subtle"
              />
              <button
                type="button"
                onClick={() => onJumpToIssue?.(firstIssue)}
                aria-label={tr.canvas.issuesCountAria}
                className={`ui-press inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 text-[0.8125rem] font-semibold tabular-nums ${
                  errorCount > 0
                    ? 'bg-status-error-soft text-status-error-text hover:opacity-90'
                    : 'bg-status-warning-soft text-status-warning-text hover:opacity-90'
                }`}
              >
                {errorCount > 0 ? (
                  <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {errorCount > 0
                    ? `${errorCount} ${tr.inspector.errorsLabel}`
                    : `${warningCount} ${tr.inspector.warningsLabel}`}
                </span>
              </button>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
