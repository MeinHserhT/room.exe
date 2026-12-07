'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Lock,
  RotateCw,
  Ruler,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { FURNITURE_COLOR_SWATCHES } from '@/lib/catalog';
import {
  clampOpeningOffset,
  getBoundaryAreaCm2,
  getWallSegments,
} from '@/lib/geometry';
import type {
  DoorSwing,
  DisplayUnit,
  PlacedItem,
  SpatialIssue,
  WallOpening,
  WallSide,
} from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import { sanitizeProductUrl } from '@/lib/share';
import {
  cmToDisplayValue,
  displayValueToCm,
  formatArea,
  formatLength,
  formatWallLength,
  parseLengthInput,
} from '@/lib/units';
import {
  getActiveVariant,
  normalizeRotation,
  useLayoutStore,
} from '@/store/useLayoutStore';
import { useUiStore } from '@/store/useUiStore';

export interface InspectorPanelProps {
  issues: SpatialIssue[];
  onJumpToIssue?: (issue: SpatialIssue) => void;
}

export interface InspectorContentProps extends InspectorPanelProps {
  onCloseMobile?: () => void;
  hideCloseButton?: boolean;
}

const DOOR_SWINGS: DoorSwing[] = [
  'in-left',
  'in-right',
  'out-left',
  'out-right',
];

const MAX_PRICE = 1_000_000_000_000;

interface DraftLengthInputProps {
  id: string;
  label: string;
  valueCm: number;
  unit: DisplayUnit;
  minCm: number;
  maxCm: number;
  disabled?: boolean;
  onCommitCm: (nextCm: number) => void;
}

function parseDraftLengthCm(raw: string, unit: DisplayUnit): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = parseLengthInput(trimmed, unit);
  if (parsed !== null) return parsed;
  const fallbackNum = Number(trimmed.replace(',', '.'));
  if (!Number.isFinite(fallbackNum)) return null;
  return displayValueToCm(fallbackNum, unit);
}

function DraftLengthInput({
  id,
  label,
  valueCm,
  unit,
  minCm,
  maxCm,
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
    const parsed = parseDraftLengthCm(draft, unit);
    if (parsed !== null && Number.isFinite(parsed)) {
      const clamped = Math.min(maxCm, Math.max(minCm, parsed));
      onCommitCm(clamped);
      setDraft(String(cmToDisplayValue(clamped, unit)));
    } else {
      setDraft(formatted);
    }
  };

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
          type="text"
          inputMode="decimal"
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
          className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface pl-2.5 pr-9 font-mono text-[0.875rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel disabled:cursor-not-allowed disabled:opacity-55"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[0.8125rem] text-muted"
        >
          {unit === 'metric' ? 'cm' : 'in'}
        </span>
      </div>
    </div>
  );
}

interface ItemInspectorProps {
  item: PlacedItem;
  issues: SpatialIssue[];
  unit: DisplayUnit;
  onJumpToIssue?: (issue: SpatialIssue) => void;
  onCloseMobile?: () => void;
  hideCloseButton?: boolean;
}

function ItemInspector({
  item,
  issues,
  unit,
  onJumpToIssue,
  onCloseMobile,
  hideCloseButton,
}: ItemInspectorProps) {
  const project = useLayoutStore((s) => s.project);
  const updateItem = useLayoutStore((s) => s.updateItem);
  const rotateItem = useLayoutStore((s) => s.rotateItem);
  const toggleLockItem = useLayoutStore((s) => s.toggleLockItem);
  const duplicateItem = useLayoutStore((s) => s.duplicateItem);
  const removeItem = useLayoutStore((s) => s.removeItem);

  const locale = useUiStore((s) => s.locale);
  const selectItem = useUiStore((s) => s.selectItem);
  const clearSelection = useUiStore((s) => s.clearSelection);
  const setFocusedIssueId = useUiStore((s) => s.setFocusedIssueId);
  const showToast = useUiStore((s) => s.showToast);

  const tr = getTranslations(locale);
  const currency = project.currency ?? 'VND';
  const currencySymbol = currency === 'VND' ? '₫' : '$';

  const [labelDraft, setLabelDraft] = useState(item.label);
  const [rotationDraft, setRotationDraft] = useState(String(Math.round(item.rotation)));
  const [priceDraft, setPriceDraft] = useState(
    item.price !== undefined ? String(item.price) : '',
  );
  const [linkDraft, setLinkDraft] = useState(item.link ?? '');
  const [linkError, setLinkError] = useState(false);

  useEffect(() => {
    setLabelDraft(item.label);
  }, [item.id, item.label]);

  useEffect(() => {
    setRotationDraft(String(Math.round(item.rotation)));
  }, [item.id, item.rotation]);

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

  const commitRotation = () => {
    const trimmed = rotationDraft.trim();
    if (!trimmed) {
      setRotationDraft(String(Math.round(item.rotation)));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setRotationDraft(String(Math.round(item.rotation)));
      return;
    }
    const normalized = normalizeRotation(Math.round(parsed));
    updateItem(item.id, { rotation: normalized });
    setRotationDraft(String(normalized));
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
    // Support Vietnamese dot-grouped VND numbers like "3.500.000"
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
      <div className="flex shrink-0 items-center justify-between border-b border-border-subtle px-3 py-3">
        <h2 className="text-[0.875rem] font-semibold tracking-[-0.01em] text-ink">
          {tr.inspector.selectedItem}
        </h2>
        {!hideCloseButton && (
          <button
            type="button"
            onClick={clearSelection}
            aria-label={tr.common.close}
            title={tr.common.close}
            className="ui-press flex h-7 w-7 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-surface hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3">
        {/* Name & Dimensions */}
        <section className="space-y-2.5">
          <div>
            <label
              htmlFor="inspector-item-label"
              className="mb-1 block text-[0.8125rem] font-medium text-muted"
            >
              {tr.inspector.nameLabel}
            </label>
            <input
              id="inspector-item-label"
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
              className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.875rem] text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <DraftLengthInput
              id="inspector-item-width"
              label={tr.inspector.widthLabel}
              valueCm={item.width}
              unit={unit}
              minCm={15}
              maxCm={1000}
              disabled={Boolean(item.locked)}
              onCommitCm={(nextCm) => updateItem(item.id, { width: nextCm })}
            />
            <DraftLengthInput
              id="inspector-item-depth"
              label={tr.inspector.depthLabel}
              valueCm={item.depth}
              unit={unit}
              minCm={15}
              maxCm={1000}
              disabled={Boolean(item.locked)}
              onCommitCm={(nextCm) => updateItem(item.id, { depth: nextCm })}
            />
          </div>

          {/* Rotation + quick 90 deg */}
          <div className="grid grid-cols-2 items-end gap-2">
            <div>
              <label
                htmlFor="inspector-item-rotation"
                className="mb-1 block text-[0.8125rem] font-medium text-muted"
              >
                {tr.inspector.rotationLabel}
              </label>
              <div className="relative">
                <input
                  id="inspector-item-rotation"
                  type="text"
                  inputMode="numeric"
                  disabled={Boolean(item.locked)}
                  value={rotationDraft}
                  onChange={(e) => setRotationDraft(e.target.value)}
                  onBlur={commitRotation}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                    if (e.key === 'Escape') {
                      setRotationDraft(String(Math.round(item.rotation)));
                      e.currentTarget.blur();
                    }
                  }}
                  className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface pl-2.5 pr-7 font-mono text-[0.875rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel disabled:cursor-not-allowed disabled:opacity-55"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[0.8125rem] text-muted"
                >
                  °
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={Boolean(item.locked)}
              onClick={() => rotateItem(item.id, 90)}
              className="ui-press inline-flex h-9 items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.8125rem] font-medium text-ink hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr.inspector.rotate90}</span>
            </button>
          </div>
        </section>

        {/* Front Clearance */}
        <section className="space-y-2 border-t border-border-subtle pt-4">
          <h3 className="text-[0.8125rem] font-semibold text-muted">
            {tr.inspector.clearanceSection}
          </h3>
          <DraftLengthInput
            id="inspector-item-clearance-front"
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
        </section>

        {/* Color Swatches */}
        <section className="space-y-2 border-t border-border-subtle pt-4">
          <h3 className="text-[0.8125rem] font-semibold text-muted">
            {tr.inspector.colorLabel}
          </h3>
          <div
            role="radiogroup"
            aria-label={tr.inspector.colorLabel}
            className="grid grid-cols-8 gap-1.5"
          >
            {FURNITURE_COLOR_SWATCHES.map((swatch) => {
              const selected =
                item.color.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={swatch.label[locale]}
                  title={swatch.label[locale]}
                  onClick={() => updateItem(item.id, { color: swatch.hex })}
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
        </section>

        {/* Budget & Shopping Link */}
        <section className="space-y-2.5 border-t border-border-subtle pt-4">
          <h3 className="text-[0.8125rem] font-semibold text-muted">
            {tr.inspector.budgetSection}
          </h3>

          <div>
            <label
              htmlFor="inspector-item-price"
              className="mb-1 block text-[0.8125rem] font-medium text-muted"
            >
              {tr.inspector.priceLabel} ({currency})
            </label>
            <div className="relative">
              <input
                id="inspector-item-price"
                type="text"
                inputMode="decimal"
                value={priceDraft}
                onChange={(e) => setPriceDraft(e.target.value)}
                onBlur={commitPrice}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                placeholder={tr.inspector.pricePlaceholder}
                className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface pl-2.5 pr-8 text-[0.875rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease placeholder:text-muted focus:border-border-strong focus:bg-panel"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[0.8125rem] font-medium text-muted"
              >
                {currencySymbol}
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="inspector-item-link"
              className="mb-1 block text-[0.8125rem] font-medium text-muted"
            >
              {tr.inspector.linkLabel}
            </label>
            <input
              id="inspector-item-link"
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
              className={`h-9 w-full rounded-[var(--radius-control)] border bg-surface px-2.5 text-[0.875rem] text-ink transition-[background-color,border-color] ui-ease placeholder:text-muted focus:bg-panel ${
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
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </section>

        {/* Lock, Duplicate & Delete Actions */}
        <section className="space-y-2 border-t border-border-subtle pt-4">
          <button
            type="button"
            onClick={() => toggleLockItem(item.id)}
            aria-pressed={Boolean(item.locked)}
            className={`ui-press flex h-9 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border text-[0.875rem] font-medium ${
              item.locked
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border-subtle bg-surface text-ink hover:bg-surface-hover'
            }`}
          >
            {item.locked ? (
              <Unlock className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Lock className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {item.locked
                ? tr.inspector.unlockPosition
                : tr.inspector.lockPosition}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDuplicate}
              className="ui-press inline-flex h-9 items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface text-[0.8125rem] font-medium text-ink hover:bg-surface-hover"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr.inspector.duplicateItem}</span>
            </button>

            <button
              type="button"
              onClick={handleDelete}
              className="ui-press inline-flex h-9 items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface text-[0.8125rem] font-medium text-status-error-text hover:border-status-error hover:bg-status-error-soft"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr.inspector.deleteItem}</span>
            </button>
          </div>
        </section>

        {/* Active Issues affecting this item */}
        {itemIssues.length > 0 && (
          <section className="space-y-1.5 border-t border-border-subtle pt-4">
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

interface OpeningInspectorProps {
  opening: WallOpening;
  unit: DisplayUnit;
  hideCloseButton?: boolean;
}

function OpeningInspector({
  opening,
  unit,
  hideCloseButton,
}: OpeningInspectorProps) {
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
  const activeSegment = segments.find((seg) => seg.side === opening.wall) ?? segments[0];
  const wallLength = activeSegment?.length ?? 300;
  const maxWidth = Math.max(10, Math.min(300, Math.floor(wallLength)));
  const maxOffset = Math.max(0, wallLength - Math.min(opening.width, wallLength));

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
      <div className="flex shrink-0 items-center justify-between border-b border-border-subtle px-3 py-3">
        <h2 className="text-[0.875rem] font-semibold tracking-[-0.01em] text-ink">
          {tr.inspector.openingKindNames[opening.kind]}
        </h2>
        {!hideCloseButton && (
          <button
            type="button"
            onClick={clearSelection}
            aria-label={tr.common.close}
            title={tr.common.close}
            className="ui-press flex h-7 w-7 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-surface hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3">
        {/* Wall Selector (strictly walls in current boundary) */}
        <div>
          <label
            htmlFor="inspector-opening-wall"
            className="mb-1 block text-[0.8125rem] font-medium text-muted"
          >
            {tr.inspector.openingWallLabel}
          </label>
          <select
            id="inspector-opening-wall"
            value={opening.wall}
            onChange={(e) => handleWallChange(e.target.value as WallSide)}
            className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.875rem] text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel"
          >
            {segments.map((seg) => (
              <option key={seg.side} value={seg.side}>
                {tr.inspector.wallNames[seg.side]} ({formatWallLength(seg.length, unit)})
              </option>
            ))}
          </select>
        </div>

        {/* Offset & Width */}
        <div className="grid grid-cols-2 gap-2">
          <DraftLengthInput
            id="inspector-opening-offset"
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
            id="inspector-opening-width"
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

        {/* Door Swing Connected Segmented Control */}
        {opening.kind === 'door' && (
          <section className="space-y-2 border-t border-border-subtle pt-4">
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
                    className={`rounded-[var(--radius-inner)] px-2 py-2 text-left text-[0.8125rem] font-medium leading-snug transition-[background-color,color] ui-ease ${
                      selected
                        ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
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

        {/* Delete Opening */}
        <section className="border-t border-border-subtle pt-4">
          <button
            type="button"
            onClick={handleDelete}
            className="ui-press inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface text-[0.875rem] font-medium text-status-error-text hover:border-status-error hover:bg-status-error-soft"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>{tr.inspector.deleteOpening}</span>
          </button>
        </section>
      </div>
    </div>
  );
}

export function InspectorContent({
  issues,
  onJumpToIssue,
  onCloseMobile,
  hideCloseButton,
}: InspectorContentProps) {
  const project = useLayoutStore((s) => s.project);

  const selectedItemId = useUiStore((s) => s.selectedItemId);
  const selectedOpeningId = useUiStore((s) => s.selectedOpeningId);
  const locale = useUiStore((s) => s.locale);
  const selectItem = useUiStore((s) => s.selectItem);
  const selectOpening = useUiStore((s) => s.selectOpening);
  const setFocusedIssueId = useUiStore((s) => s.setFocusedIssueId);
  const setActiveModal = useUiStore((s) => s.setActiveModal);

  const tr = getTranslations(locale);
  const activeVariant = useMemo(() => getActiveVariant({ project }), [project]);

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
      <ItemInspector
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
      <OpeningInspector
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
      const opening = activeVariant.openings.find((o) => o.id === issue.openingId);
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
          className="ui-press inline-flex h-7 items-center gap-1 rounded-[var(--radius-inner)] px-2 text-[0.8125rem] font-medium text-accent hover:bg-accent-soft"
        >
          <Ruler className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{tr.inspector.editRoom}</span>
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3">
        {/* Room Summary Metrics */}
        <dl className="divide-y divide-border-subtle text-[0.875rem]">
          <div className="flex items-center justify-between py-2 first:pt-0">
            <dt className="text-muted">{tr.inspector.shapeLabel}</dt>
            <dd className="font-medium text-ink">
              {activeVariant.boundary.type === 'rect'
                ? tr.inspector.shapeRect
                : tr.inspector.shapeLShape}
            </dd>
          </div>
          <div className="flex items-center justify-between py-2">
            <dt className="text-muted">{tr.inspector.dimensionsLabel}</dt>
            <dd className="font-mono text-[0.8125rem] tabular-nums text-ink">
              {formatWallLength(activeVariant.boundary.width, project.unit)} ×{' '}
              {formatWallLength(activeVariant.boundary.height, project.unit)}
            </dd>
          </div>
          <div className="flex items-center justify-between py-2">
            <dt className="text-muted">{tr.inspector.floorAreaLabel}</dt>
            <dd className="font-mono text-[0.875rem] font-semibold tabular-nums text-ink">
              {formatArea(floorAreaCm2, project.unit)}
            </dd>
          </div>
          <div className="flex items-center justify-between py-2">
            <dt className="text-muted">{tr.inspector.furnitureAreaLabel}</dt>
            <dd className="font-mono text-[0.8125rem] tabular-nums text-ink">
              {formatArea(furnitureAreaCm2, project.unit)}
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
            <dd className="tabular-nums font-medium text-ink">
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

export function InspectorPanel({ issues, onJumpToIssue }: InspectorPanelProps) {
  return (
    <aside className="hidden w-[296px] shrink-0 flex-col overflow-hidden border-l border-border-subtle bg-panel lg:flex">
      <InspectorContent issues={issues} onJumpToIssue={onJumpToIssue} />
    </aside>
  );
}
