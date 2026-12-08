'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Box,
  Check,
  ChevronDown,
  DoorOpen,
  PanelLeftClose,
  Plug,
  Plus,
  Search,
  SquareSplitHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DEFAULT_CUSTOM_COLOR,
  FLOOR_FINISHES,
  FURNITURE_COLOR_SWATCHES,
  ROOM_CATEGORIES,
  WALL_FINISHES,
  createPlacedItemFromPreset,
  getStyleVariantsForSvgKind,
  searchPresets,
} from '@/lib/catalog';
import {
  deleteCustomModel,
  listCustomModels,
  saveCustomModelFile,
  validateCustomModelFile,
  type CustomModelMeta,
} from '@/lib/custom-models';
import {
  GRID_CELL_CM,
  clampOpeningOffset,
  findNearestValidTilePlacement,
  formatTileDimensions,
  getBoundaryRects,
  getItemEffectiveTileSize,
  getWallSegments,
  quantizeSizeToGrid,
} from '@/lib/geometry';
import type {
  CatalogPreset,
  DisplayUnit,
  FloorFinishId,
  OpeningKind,
} from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import { MAX_ITEM_HEIGHT_CM, MIN_ITEM_HEIGHT_CM } from '@/lib/share';
import {
  cmToDisplayValue,
  displayValueToCm,
  formatDimensions,
  parseLengthInput,
} from '@/lib/units';
import {
  DEFAULT_ROOM_STYLE,
  getActiveVariant,
  useLayoutStore,
} from '@/store/useLayoutStore';
import { useUiStore, type CatalogTab } from '@/store/useUiStore';

export interface CatalogDrawerContentProps {
  onAfterAdd?: () => void;
}

const MIN_CUSTOM_DIM_CELLS = 1;
const MAX_CUSTOM_DIM_CELLS = 24;
const MIN_CUSTOM_DIM_CM = MIN_CUSTOM_DIM_CELLS * GRID_CELL_CM;
const MAX_CUSTOM_DIM_CM = MAX_CUSTOM_DIM_CELLS * GRID_CELL_CM;

function parseSafeCustomCm(raw: string, unit: DisplayUnit): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = parseLengthInput(trimmed, unit);
  if (parsed !== null) return parsed;
  const num = Number(trimmed.replace(',', '.'));
  if (!Number.isFinite(num)) return null;
  return displayValueToCm(num, unit);
}

function clampCustomDim(cm: number | null, fallback: number): number {
  const source = cm === null || !Number.isFinite(cm) || cm <= 0 ? fallback : cm;
  return quantizeSizeToGrid(source, MIN_CUSTOM_DIM_CELLS, MAX_CUSTOM_DIM_CELLS);
}

function clampCustomHeight(cm: number | null, fallback: number): number {
  if (cm === null || !Number.isFinite(cm) || cm <= 0) return fallback;
  return Math.min(MAX_ITEM_HEIGHT_CM, Math.max(MIN_ITEM_HEIGHT_CM, cm));
}

function isDarkHex(hex: string): boolean {
  const cleaned = hex.replace('#', '');
  if (cleaned.length !== 6) return false;
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.52;
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function stripModelExtension(fileName: string): string {
  return fileName.replace(/\.(glb|gltf)$/i, '').trim();
}

function getFloorSwatchStyle(
  id: FloorFinishId,
  previewHex: string,
  accentHex: string,
): React.CSSProperties {
  if (id === 'tatami-mat') {
    return {
      backgroundColor: previewHex,
      backgroundImage: `linear-gradient(90deg, ${accentHex} 0 4px, transparent 4px calc(100% - 4px), ${accentHex} calc(100% - 4px)), repeating-linear-gradient(0deg, transparent 0 4px, rgba(0,0,0,0.06) 4px 5px)`,
    };
  }
  if (id === 'cream-tile') {
    return {
      backgroundColor: previewHex,
      backgroundImage: `linear-gradient(90deg, ${accentHex} 1px, transparent 1px), linear-gradient(0deg, ${accentHex} 1px, transparent 1px)`,
      backgroundSize: '12px 12px',
    };
  }
  if (id === 'herringbone-birch') {
    return {
      backgroundColor: previewHex,
      backgroundImage: `repeating-linear-gradient(45deg, transparent 0 5px, ${accentHex}55 5px 6px), repeating-linear-gradient(-45deg, transparent 0 5px, ${accentHex}44 5px 6px)`,
    };
  }
  return {
    backgroundColor: previewHex,
    backgroundImage: `repeating-linear-gradient(0deg, transparent 0 6px, ${accentHex}55 6px 7px)`,
  };
}

export function CatalogDrawerContent({
  onAfterAdd,
}: CatalogDrawerContentProps) {
  const project = useLayoutStore((s) => s.project);
  const addItem = useLayoutStore((s) => s.addItem);
  const addOpening = useLayoutStore((s) => s.addOpening);
  const updateRoomStyle = useLayoutStore((s) => s.updateRoomStyle);

  const locale = useUiStore((s) => s.locale);
  const catalogTab = useUiStore((s) => s.catalogTab);
  const setCatalogTab = useUiStore((s) => s.setCatalogTab);
  const selectItem = useUiStore((s) => s.selectItem);
  const selectOpening = useUiStore((s) => s.selectOpening);
  const showToast = useUiStore((s) => s.showToast);

  const tr = getTranslations(locale);
  const activeVariant = useMemo(() => getActiveVariant({ project }), [project]);
  const roomStyle = activeVariant.roomStyle ?? DEFAULT_ROOM_STYLE;

  // Tab 1: Furniture search
  const [query, setQuery] = useState('');

  // Tab 3: Upload .glb/.gltf state (defaults quantized to 25 cm tile multiples)
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [modelName, setModelName] = useState('');
  const [modelWidthInput, setModelWidthInput] = useState(() =>
    String(cmToDisplayValue(75, project.unit)),
  );
  const [modelDepthInput, setModelDepthInput] = useState(() =>
    String(cmToDisplayValue(75, project.unit)),
  );
  const [modelHeightInput, setModelHeightInput] = useState(() =>
    String(cmToDisplayValue(90, project.unit)),
  );
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragOverDropzone, setIsDragOverDropzone] = useState(false);
  const [storedModels, setStoredModels] = useState<CustomModelMeta[]>([]);

  // Tab 3: Custom box furniture state (defaults quantized to 25 cm tile multiples)
  const [customBoxOpen, setCustomBoxOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customWidthInput, setCustomWidthInput] = useState(() =>
    String(cmToDisplayValue(100, project.unit)),
  );
  const [customDepthInput, setCustomDepthInput] = useState(() =>
    String(cmToDisplayValue(50, project.unit)),
  );
  const [customHeightInput, setCustomHeightInput] = useState(() =>
    String(cmToDisplayValue(75, project.unit)),
  );
  const [customColor, setCustomColor] = useState(DEFAULT_CUSTOM_COLOR);

  const prevUnitRef = useRef(project.unit);

  useEffect(() => {
    if (prevUnitRef.current === project.unit) return;
    const oldUnit = prevUnitRef.current;
    prevUnitRef.current = project.unit;

    const convertField = (
      setter: React.Dispatch<React.SetStateAction<string>>,
      fallback: number,
      isHeight = false,
    ) => {
      setter((prev) => {
        const cm = parseSafeCustomCm(prev, oldUnit);
        const clamped = isHeight
          ? clampCustomHeight(cm, fallback)
          : clampCustomDim(cm, fallback);
        return String(cmToDisplayValue(clamped, project.unit));
      });
    };

    convertField(setCustomWidthInput, 100);
    convertField(setCustomDepthInput, 50);
    convertField(setCustomHeightInput, 75, true);
    convertField(setModelWidthInput, 75);
    convertField(setModelDepthInput, 75);
    convertField(setModelHeightInput, 90, true);
  }, [project.unit]);

  const refreshStoredModels = useCallback(async () => {
    const models = await listCustomModels();
    setStoredModels(models);
  }, []);

  useEffect(() => {
    if (catalogTab === 'upload') {
      void refreshStoredModels();
    }
  }, [catalogTab, refreshStoredModels]);

  const filteredPresets = useMemo(
    () => searchPresets('room', query, locale),
    [query, locale],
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

  const findCenterTilePlacement = (
    width: number,
    depth: number,
    nonBlocking?: boolean,
  ) => {
    const rects = getBoundaryRects(activeVariant.boundary);
    const largest = rects.reduce((best, r) =>
      r.width * r.height > best.width * best.height ? r : best,
    );

    const quantizedW = quantizeSizeToGrid(width, 1, 80);
    const quantizedD = quantizeSizeToGrid(depth, 1, 80);
    const { effWidthCm, effDepthCm } = getItemEffectiveTileSize({
      width: quantizedW,
      depth: quantizedD,
      rotation: 0,
    });

    const centerX = largest.x + largest.width / 2;
    const centerY = largest.y + largest.height / 2;
    const preferredCol = Math.round((centerX - effWidthCm / 2) / GRID_CELL_CM);
    const preferredRow = Math.round((centerY - effDepthCm / 2) / GRID_CELL_CM);

    return findNearestValidTilePlacement({
      item: {
        id: 'draft-catalog-item',
        width: quantizedW,
        depth: quantizedD,
        rotation: 0,
        nonBlocking,
      },
      preferredCol,
      preferredRow,
      boundary: activeVariant.boundary,
      otherItems: activeVariant.items,
      openings: activeVariant.openings,
    });
  };

  const handleAddPreset = (preset: CatalogPreset) => {
    const quantizedW = quantizeSizeToGrid(preset.defaultWidth, 1, 80);
    const quantizedD = quantizeSizeToGrid(preset.defaultDepth, 1, 80);
    const placement = findCenterTilePlacement(
      quantizedW,
      quantizedD,
      preset.nonBlocking,
    );
    if (!placement) {
      showToast(tr.tileGrid.placeNoSpace, 'error');
      return;
    }

    const created = createPlacedItemFromPreset(preset, {
      id: '',
      x: placement.x,
      y: placement.y,
      locale,
    });
    const { id: _unusedId, ...payload } = created;
    void _unusedId;

    const newId = addItem({
      ...payload,
      width: quantizedW,
      depth: quantizedD,
    });
    selectItem(newId);
    onAfterAdd?.();
  };

  const handleAddOpening = (kind: OpeningKind) => {
    const segments = getWallSegments(activeVariant.boundary);
    if (segments.length === 0) return;

    const defaultWidth = kind === 'door' ? 85 : kind === 'window' ? 120 : 15;
    const eligible = segments.filter((seg) => seg.length >= defaultWidth + 10);
    const pool = eligible.length > 0 ? eligible : segments;

    const chosen = [...pool].sort((a, b) => {
      const countA = activeVariant.openings.filter(
        (o) => o.wall === a.side,
      ).length;
      const countB = activeVariant.openings.filter(
        (o) => o.wall === b.side,
      ).length;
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

  const handleSelectModelFile = (file: File | null | undefined) => {
    if (!file) return;
    const validation = validateCustomModelFile({
      name: file.name,
      size: file.size,
    });

    if (!validation.ok) {
      setPendingFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      if (validation.error === 'too-large') {
        setUploadError(tr.customModel.errorFileTooLarge);
      } else if (validation.error === 'invalid-extension') {
        setUploadError(tr.customModel.errorWrongFileType);
      } else {
        setUploadError(tr.customModel.errorLoadFailed);
      }
      return;
    }

    setUploadError(null);
    setPendingFile(file);
    setModelName(stripModelExtension(file.name) || tr.catalog.defaultCustomLabel);
  };

  const handlePlaceUploadedModel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingFile || isUploading) return;

    const width = clampCustomDim(
      parseSafeCustomCm(modelWidthInput, project.unit),
      75,
    );
    const depth = clampCustomDim(
      parseSafeCustomCm(modelDepthInput, project.unit),
      75,
    );
    const height = clampCustomHeight(
      parseSafeCustomCm(modelHeightInput, project.unit),
      90,
    );

    const placement = findCenterTilePlacement(width, depth);
    if (!placement) {
      showToast(tr.tileGrid.placeNoSpace, 'error');
      return;
    }

    setIsUploading(true);
    setUploadError(null);

    try {
      const { meta } = await saveCustomModelFile(pendingFile);
      const label =
        modelName.trim() ||
        stripModelExtension(meta.name) ||
        tr.catalog.defaultCustomLabel;

      const newId = addItem({
        presetId: 'custom',
        category: 'custom',
        label,
        x: placement.x,
        y: placement.y,
        width,
        depth,
        height,
        rotation: 0,
        color: DEFAULT_CUSTOM_COLOR,
        customModelId: meta.id,
        customModelName: meta.name,
      });

      selectItem(newId);
      setPendingFile(null);
      setModelName('');
      setModelWidthInput(String(cmToDisplayValue(width, project.unit)));
      setModelDepthInput(String(cmToDisplayValue(depth, project.unit)));
      setModelHeightInput(String(cmToDisplayValue(height, project.unit)));
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      await refreshStoredModels();
      showToast(tr.toasts.customModelAdded, 'success');
      onAfterAdd?.();
    } catch {
      setUploadError(tr.customModel.errorLoadFailed);
    } finally {
      setIsUploading(false);
    }
  };

  const handlePlaceStoredModel = (meta: CustomModelMeta) => {
    const width = clampCustomDim(
      parseSafeCustomCm(modelWidthInput, project.unit),
      75,
    );
    const depth = clampCustomDim(
      parseSafeCustomCm(modelDepthInput, project.unit),
      75,
    );
    const height = clampCustomHeight(
      parseSafeCustomCm(modelHeightInput, project.unit),
      90,
    );
    const placement = findCenterTilePlacement(width, depth);
    if (!placement) {
      showToast(tr.tileGrid.placeNoSpace, 'error');
      return;
    }

    const label = stripModelExtension(meta.name) || tr.catalog.defaultCustomLabel;

    const newId = addItem({
      presetId: 'custom',
      category: 'custom',
      label,
      x: placement.x,
      y: placement.y,
      width,
      depth,
      height,
      rotation: 0,
      color: DEFAULT_CUSTOM_COLOR,
      customModelId: meta.id,
      customModelName: meta.name,
    });

    selectItem(newId);
    showToast(tr.toasts.customModelAdded, 'success');
    onAfterAdd?.();
  };

  const handleDeleteStoredModel = async (id: string) => {
    await deleteCustomModel(id);
    await refreshStoredModels();
  };

  const handleCreateCustomItem = (e: React.FormEvent) => {
    e.preventDefault();

    const width = clampCustomDim(
      parseSafeCustomCm(customWidthInput, project.unit),
      100,
    );
    const depth = clampCustomDim(
      parseSafeCustomCm(customDepthInput, project.unit),
      50,
    );
    const height = clampCustomHeight(
      parseSafeCustomCm(customHeightInput, project.unit),
      75,
    );
    const label = customName.trim() || tr.catalog.defaultCustomLabel;

    const placement = findCenterTilePlacement(width, depth);
    if (!placement) {
      showToast(tr.tileGrid.placeNoSpace, 'error');
      return;
    }

    const newId = addItem({
      presetId: 'custom',
      category: 'custom',
      label,
      x: placement.x,
      y: placement.y,
      width,
      depth,
      height,
      rotation: 0,
      color: customColor,
    });

    selectItem(newId);
    setCustomName('');
    setCustomWidthInput(String(cmToDisplayValue(width, project.unit)));
    setCustomDepthInput(String(cmToDisplayValue(depth, project.unit)));
    setCustomHeightInput(String(cmToDisplayValue(height, project.unit)));
    showToast(tr.toasts.itemAdded, 'success');
    onAfterAdd?.();
  };

  const snapTileDimInput = (
    raw: string,
    fallback: number,
    setter: React.Dispatch<React.SetStateAction<string>>,
  ) => {
    const quantized = clampCustomDim(
      parseSafeCustomCm(raw, project.unit),
      fallback,
    );
    setter(String(cmToDisplayValue(quantized, project.unit)));
  };

  const previewModelWidthCm = clampCustomDim(
    parseSafeCustomCm(modelWidthInput, project.unit),
    75,
  );
  const previewModelDepthCm = clampCustomDim(
    parseSafeCustomCm(modelDepthInput, project.unit),
    75,
  );
  const previewCustomWidthCm = clampCustomDim(
    parseSafeCustomCm(customWidthInput, project.unit),
    100,
  );
  const previewCustomDepthCm = clampCustomDim(
    parseSafeCustomCm(customDepthInput, project.unit),
    50,
  );

  const unitSuffix =
    project.unit === 'metric' ? tr.topBar.unitMetric : tr.topBar.unitImperial;
  const hasQuery = query.trim().length > 0;

  const tabs: Array<{ id: CatalogTab; label: string }> = [
    { id: 'furniture', label: tr.catalog.furnitureTab },
    { id: 'room', label: tr.catalog.finishesTab },
    { id: 'upload', label: tr.catalog.upload3dTab },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-panel">
      {/* Segmented 3-Tab Bar */}
      <div className="shrink-0 border-b border-border-subtle px-3 py-2.5">
        <div
          role="tablist"
          aria-label={tr.catalog.title}
          className="grid grid-cols-3 gap-0.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-0.5"
        >
          {tabs.map((tab) => {
            const active = catalogTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                title={tab.label}
                onClick={() => setCatalogTab(tab.id)}
                className={`flex min-h-[44px] min-w-0 items-center justify-center rounded-[var(--radius-inner)] px-1 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease lg:min-h-0 lg:h-8 ${
                  active
                    ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Search bar (Furniture tab only) */}
        {catalogTab === 'furniture' && (
          <div className="relative mt-2.5">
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
              className="h-10 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface pl-8 pr-8 text-[0.875rem] text-ink transition-[background-color,border-color] ui-ease placeholder:text-muted focus:border-border-strong focus:bg-panel lg:h-9"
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
        )}
      </div>

      {/* Tab Panel Content */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {catalogTab === 'furniture' && (
          <>
            {groupedPresets.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <p className="text-[0.875rem] text-muted">
                  {tr.catalog.noResults}
                </p>
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="ui-press mt-2.5 min-h-[44px] rounded-[var(--radius-control)] border border-border-subtle bg-surface px-3 py-1.5 text-[0.8125rem] font-medium text-ink hover:bg-surface-hover lg:min-h-0"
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
                      {group.presets.map((preset) => {
                        const styleCount = getStyleVariantsForSvgKind(
                          preset.svgKind,
                        ).length;
                        const styleHint =
                          styleCount > 1
                            ? locale === 'vi'
                              ? `${styleCount} kiểu`
                              : `${styleCount} styles`
                            : null;

                        return (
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
                                <span className="truncate text-[0.875rem] font-medium leading-snug text-ink">
                                  {preset.name[locale]}
                                </span>
                              </span>
                              <span className="flex flex-wrap items-center gap-1.5 pl-5 text-[0.8125rem] leading-tight text-muted">
                                <span className="font-mono font-medium tabular-nums text-accent">
                                  {formatTileDimensions(
                                    preset.defaultWidth,
                                    preset.defaultDepth,
                                    locale,
                                  )}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {formatDimensions(
                                    preset.defaultWidth,
                                    preset.defaultDepth,
                                    project.unit,
                                  )}
                                </span>
                                {styleHint && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{styleHint}</span>
                                  </>
                                )}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </>
        )}

        {catalogTab === 'room' && (
          <div className="space-y-5">
            {/* Floor Finishes */}
            <section className="space-y-2">
              <h3 className="px-0.5 text-[0.8125rem] font-semibold text-muted">
                {tr.finishes.floorFinishLabel}
              </h3>
              <div
                role="radiogroup"
                aria-label={tr.finishes.floorFinishLabel}
                className="space-y-1.5"
              >
                {FLOOR_FINISHES.map((finish) => {
                  const selected = roomStyle.floorFinish === finish.id;
                  return (
                    <button
                      key={finish.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        updateRoomStyle({ floorFinish: finish.id });
                        showToast(tr.toasts.roomStyleUpdated, 'info');
                      }}
                      className={`ui-press flex min-h-[44px] w-full items-center gap-2.5 rounded-[var(--radius-control)] border px-2.5 py-2 text-left transition-[background-color,border-color] ui-ease ${
                        selected
                          ? 'border-accent bg-accent-soft text-ink'
                          : 'border-border-subtle bg-surface text-ink hover:bg-surface-hover'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-7 w-10 shrink-0 rounded-[var(--radius-chip)] border border-border-strong"
                        style={getFloorSwatchStyle(
                          finish.id,
                          finish.previewHex,
                          finish.accentHex,
                        )}
                      />
                      <span className="min-w-0 flex-1 truncate text-[0.875rem] font-medium">
                        {finish.name[locale]}
                      </span>
                      {selected && (
                        <Check
                          className="h-4 w-4 shrink-0 text-accent"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Wall Finishes */}
            <section className="space-y-2 border-t border-border-subtle pt-4">
              <h3 className="px-0.5 text-[0.8125rem] font-semibold text-muted">
                {tr.finishes.wallFinishLabel}
              </h3>
              <div
                role="radiogroup"
                aria-label={tr.finishes.wallFinishLabel}
                className="space-y-1.5"
              >
                {WALL_FINISHES.map((finish) => {
                  const selected = roomStyle.wallFinish === finish.id;
                  return (
                    <button
                      key={finish.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        updateRoomStyle({ wallFinish: finish.id });
                        showToast(tr.toasts.roomStyleUpdated, 'info');
                      }}
                      className={`ui-press flex min-h-[44px] w-full items-center gap-2.5 rounded-[var(--radius-control)] border px-2.5 py-2 text-left transition-[background-color,border-color] ui-ease ${
                        selected
                          ? 'border-accent bg-accent-soft text-ink'
                          : 'border-border-subtle bg-surface text-ink hover:bg-surface-hover'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-7 w-10 shrink-0 rounded-[var(--radius-chip)] border border-border-strong"
                        style={{ backgroundColor: finish.previewHex }}
                      />
                      <span className="min-w-0 flex-1 truncate text-[0.875rem] font-medium">
                        {finish.name[locale]}
                      </span>
                      {selected && (
                        <Check
                          className="h-4 w-4 shrink-0 text-accent"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Openings Quick-Add */}
            <section className="space-y-2 border-t border-border-subtle pt-4">
              <h3 className="px-0.5 text-[0.8125rem] font-semibold text-muted">
                {tr.finishes.openingsLabel}
              </h3>
              <div className="grid grid-cols-3 gap-1 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-1">
                <button
                  type="button"
                  onClick={() => handleAddOpening('door')}
                  className="ui-press flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-[var(--radius-inner)] bg-panel px-1 py-2 text-[0.8125rem] font-medium leading-tight text-ink shadow-[var(--shadow-sm)] hover:bg-surface-hover"
                >
                  <DoorOpen
                    className="h-4 w-4 shrink-0 text-muted"
                    aria-hidden="true"
                  />
                  <span className="text-center">{tr.catalog.addDoor}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddOpening('window')}
                  className="ui-press flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-[var(--radius-inner)] bg-panel px-1 py-2 text-[0.8125rem] font-medium leading-tight text-ink shadow-[var(--shadow-sm)] hover:bg-surface-hover"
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
                  className="ui-press flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-[var(--radius-inner)] bg-panel px-1 py-2 text-[0.8125rem] font-medium leading-tight text-ink shadow-[var(--shadow-sm)] hover:bg-surface-hover"
                >
                  <Plug
                    className="h-4 w-4 shrink-0 text-muted"
                    aria-hidden="true"
                  />
                  <span className="text-center">{tr.catalog.addOutlet}</span>
                </button>
              </div>
            </section>
          </div>
        )}

        {catalogTab === 'upload' && (
          <div className="space-y-4">
            {/* Upload .glb / .gltf Model Section */}
            <section className="space-y-3">
              <h3 className="text-[0.875rem] font-semibold text-ink">
                {tr.customModel.title}
              </h3>

              <input
                ref={fileInputRef}
                type="file"
                accept=".glb,.gltf"
                onChange={(e) => handleSelectModelFile(e.target.files?.[0])}
                className="sr-only"
                aria-label={tr.customModel.uploadButton}
              />

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOverDropzone(true);
                }}
                onDragLeave={() => setIsDragOverDropzone(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragOverDropzone(false);
                  const dropped = e.dataTransfer.files?.[0];
                  handleSelectModelFile(dropped);
                }}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-dashed px-3 py-4 text-center transition-[background-color,border-color] ui-ease ${
                  isDragOverDropzone
                    ? 'border-accent bg-accent-soft'
                    : 'border-border-strong bg-surface hover:bg-surface-hover'
                }`}
              >
                <Upload
                  className="h-5 w-5 text-accent"
                  aria-hidden="true"
                />
                <p className="text-[0.8125rem] font-medium text-ink">
                  {pendingFile
                    ? pendingFile.name
                    : tr.customModel.dropzoneHint}
                </p>
                <p className="font-mono text-[0.8125rem] tabular-nums text-muted">
                  {pendingFile
                    ? formatFileSize(pendingFile.size)
                    : tr.customModel.supportedFormats}
                </p>
              </div>

              {uploadError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[var(--radius-control)] border-l-2 border-status-error bg-status-error-soft px-2.5 py-2 text-[0.8125rem] text-status-error-text"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{uploadError}</span>
                </div>
              )}

              {pendingFile && (
                <form
                  onSubmit={handlePlaceUploadedModel}
                  className="space-y-2.5 pt-1"
                >
                  <div>
                    <label
                      htmlFor="glb-model-name"
                      className="mb-1 block text-[0.8125rem] font-medium text-muted"
                    >
                      {tr.customModel.modelNameLabel}
                    </label>
                    <input
                      id="glb-model-name"
                      type="text"
                      value={modelName}
                      onChange={(e) => setModelName(e.target.value)}
                      placeholder={tr.customModel.modelNamePlaceholder}
                      className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.875rem] text-ink transition-[background-color,border-color] ui-ease placeholder:text-muted focus:border-border-strong focus:bg-panel"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label
                        htmlFor="glb-model-width"
                        className="mb-1 block text-[0.8125rem] font-medium text-muted"
                      >
                        {tr.customModel.widthLabel} ({unitSuffix})
                      </label>
                      <input
                        id="glb-model-width"
                        type={project.unit === 'metric' ? 'number' : 'text'}
                        inputMode="decimal"
                        step={project.unit === 'metric' ? GRID_CELL_CM : undefined}
                        min={project.unit === 'metric' ? MIN_CUSTOM_DIM_CM : undefined}
                        max={project.unit === 'metric' ? MAX_CUSTOM_DIM_CM : undefined}
                        value={modelWidthInput}
                        onChange={(e) => setModelWidthInput(e.target.value)}
                        onBlur={() =>
                          snapTileDimInput(modelWidthInput, 75, setModelWidthInput)
                        }
                        className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2 font-mono text-[0.8125rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="glb-model-depth"
                        className="mb-1 block text-[0.8125rem] font-medium text-muted"
                      >
                        {tr.customModel.depthLabel} ({unitSuffix})
                      </label>
                      <input
                        id="glb-model-depth"
                        type={project.unit === 'metric' ? 'number' : 'text'}
                        inputMode="decimal"
                        step={project.unit === 'metric' ? GRID_CELL_CM : undefined}
                        min={project.unit === 'metric' ? MIN_CUSTOM_DIM_CM : undefined}
                        max={project.unit === 'metric' ? MAX_CUSTOM_DIM_CM : undefined}
                        value={modelDepthInput}
                        onChange={(e) => setModelDepthInput(e.target.value)}
                        onBlur={() =>
                          snapTileDimInput(modelDepthInput, 75, setModelDepthInput)
                        }
                        className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2 font-mono text-[0.8125rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="glb-model-height"
                        className="mb-1 block text-[0.8125rem] font-medium text-muted"
                      >
                        {tr.customModel.heightLabel} ({unitSuffix})
                      </label>
                      <input
                        id="glb-model-height"
                        type="text"
                        inputMode="decimal"
                        value={modelHeightInput}
                        onChange={(e) => setModelHeightInput(e.target.value)}
                        className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2 font-mono text-[0.8125rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel"
                      />
                    </div>
                  </div>

                  <p className="flex items-center justify-between text-[0.8125rem] text-muted">
                    <span>{tr.tileGrid.footprintLabel}</span>
                    <span className="font-mono font-medium tabular-nums text-ink">
                      {formatTileDimensions(
                        previewModelWidthCm,
                        previewModelDepthCm,
                        locale,
                      )}{' '}
                      ·{' '}
                      {formatDimensions(
                        previewModelWidthCm,
                        previewModelDepthCm,
                        project.unit,
                      )}
                    </span>
                  </p>

                  <button
                    type="submit"
                    disabled={isUploading}
                    className="ui-press min-h-[44px] w-full rounded-[var(--radius-control)] bg-accent-solid text-[0.875rem] font-semibold text-accent-fg hover:bg-accent-solid-hover disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-0 lg:h-9"
                  >
                    {isUploading
                      ? tr.customModel.uploading
                      : tr.customModel.placeInRoom}
                  </button>
                </form>
              )}

              <p className="text-[0.8125rem] leading-snug text-muted">
                {tr.customModel.localOnlyNotice}
              </p>
            </section>

            {/* Stored Local 3D Models Library */}
            <section className="space-y-2 border-t border-border-subtle pt-3.5">
              <h3 className="text-[0.8125rem] font-semibold text-muted">
                {tr.customModel.libraryTitle}
              </h3>

              {storedModels.length === 0 ? (
                <p className="text-[0.8125rem] text-muted">
                  {tr.customModel.emptyLibrary}
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {storedModels.map((meta) => (
                    <li
                      key={meta.id}
                      className="flex min-h-[44px] items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 py-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => handlePlaceStoredModel(meta)}
                        title={tr.customModel.placeInRoom}
                        className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 text-left lg:min-h-0"
                      >
                        <Box
                          className="h-4 w-4 shrink-0 text-accent"
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[0.8125rem] font-medium text-ink">
                            {stripModelExtension(meta.name)}
                          </span>
                          <span className="block font-mono text-[0.8125rem] tabular-nums text-muted">
                            {formatFileSize(meta.sizeBytes)}
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePlaceStoredModel(meta)}
                        aria-label={`${tr.customModel.placeInRoom} ${meta.name}`}
                        title={tr.customModel.placeInRoom}
                        className="ui-press flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-inner)] bg-panel text-ink hover:bg-accent-soft hover:text-accent lg:h-7 lg:w-7"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteStoredModel(meta.id)}
                        aria-label={`${tr.common.delete} ${meta.name}`}
                        title={tr.common.delete}
                        className="ui-press flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-status-error-soft hover:text-status-error-text lg:h-7 lg:w-7"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Custom Box Furniture Creator */}
            <section className="border-t border-border-subtle pt-3">
              <button
                type="button"
                onClick={() => setCustomBoxOpen((prev) => !prev)}
                aria-expanded={customBoxOpen}
                className="flex min-h-[44px] w-full items-center justify-between rounded-[var(--radius-control)] px-1 py-1.5 text-[0.875rem] font-medium text-ink transition-[background-color] ui-ease hover:bg-surface lg:min-h-0"
              >
                <span className="flex items-center gap-2">
                  <Plus className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span>{tr.catalog.customItemSection}</span>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-4 w-4 text-muted transition-transform ui-ease ${
                    customBoxOpen ? 'rotate-180' : 'rotate-0'
                  }`}
                />
              </button>

              <div
                aria-hidden={!customBoxOpen}
                inert={!customBoxOpen || undefined}
                className="collapsible ui-ease"
                data-open={customBoxOpen ? 'true' : 'false'}
              >
                <div className="collapsible-inner ui-ease">
                  <form
                    onSubmit={handleCreateCustomItem}
                    className="space-y-2.5 pt-2"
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

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label
                          htmlFor="custom-item-width"
                          className="mb-1 block text-[0.8125rem] font-medium text-muted"
                        >
                          {tr.catalog.customWidthLabel} ({unitSuffix})
                        </label>
                        <input
                          id="custom-item-width"
                          type={project.unit === 'metric' ? 'number' : 'text'}
                          inputMode="decimal"
                          step={project.unit === 'metric' ? GRID_CELL_CM : undefined}
                          min={project.unit === 'metric' ? MIN_CUSTOM_DIM_CM : undefined}
                          max={project.unit === 'metric' ? MAX_CUSTOM_DIM_CM : undefined}
                          value={customWidthInput}
                          onChange={(e) => setCustomWidthInput(e.target.value)}
                          onBlur={() =>
                            snapTileDimInput(customWidthInput, 100, setCustomWidthInput)
                          }
                          className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2 font-mono text-[0.8125rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel"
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
                          type={project.unit === 'metric' ? 'number' : 'text'}
                          inputMode="decimal"
                          step={project.unit === 'metric' ? GRID_CELL_CM : undefined}
                          min={project.unit === 'metric' ? MIN_CUSTOM_DIM_CM : undefined}
                          max={project.unit === 'metric' ? MAX_CUSTOM_DIM_CM : undefined}
                          value={customDepthInput}
                          onChange={(e) => setCustomDepthInput(e.target.value)}
                          onBlur={() =>
                            snapTileDimInput(customDepthInput, 50, setCustomDepthInput)
                          }
                          className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2 font-mono text-[0.8125rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="custom-item-height"
                          className="mb-1 block text-[0.8125rem] font-medium text-muted"
                        >
                          {tr.catalog.customHeightLabel} ({unitSuffix})
                        </label>
                        <input
                          id="custom-item-height"
                          type="text"
                          inputMode="decimal"
                          value={customHeightInput}
                          onChange={(e) => setCustomHeightInput(e.target.value)}
                          className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2 font-mono text-[0.8125rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel"
                        />
                      </div>
                    </div>

                    <p className="flex items-center justify-between text-[0.8125rem] text-muted">
                      <span>{tr.tileGrid.footprintLabel}</span>
                      <span className="font-mono font-medium tabular-nums text-ink">
                        {formatTileDimensions(
                          previewCustomWidthCm,
                          previewCustomDepthCm,
                          locale,
                        )}{' '}
                        ·{' '}
                        {formatDimensions(
                          previewCustomWidthCm,
                          previewCustomDepthCm,
                          project.unit,
                        )}
                      </span>
                    </p>

                    <div>
                      <span className="mb-1.5 block text-[0.8125rem] font-medium text-muted">
                        {tr.catalog.customColorLabel}
                      </span>
                      <div
                        role="radiogroup"
                        aria-label={tr.catalog.customColorLabel}
                        className="grid grid-cols-4 gap-2 sm:grid-cols-8 sm:gap-1.5"
                      >
                        {FURNITURE_COLOR_SWATCHES.map((swatch) => {
                          const selected = customColor === swatch.hex;
                          const darkSwatch = isDarkHex(swatch.hex);
                          return (
                            <button
                              key={swatch.hex}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              aria-label={swatch.label[locale]}
                              title={swatch.label[locale]}
                              onClick={() => setCustomColor(swatch.hex)}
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
                                    darkSwatch
                                      ? 'text-white'
                                      : 'text-[#1E1B2E]'
                                  }`}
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
                      className="ui-press min-h-[44px] w-full rounded-[var(--radius-control)] border border-border-strong bg-surface text-[0.875rem] font-medium text-ink hover:bg-surface-hover lg:min-h-0 lg:h-9"
                    >
                      {tr.catalog.addCustomItem}
                    </button>
                  </form>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}

export function CatalogDrawer() {
  const leftDrawerOpen = useUiStore((s) => s.leftDrawerOpen);
  const setLeftDrawerOpen = useUiStore((s) => s.setLeftDrawerOpen);
  const locale = useUiStore((s) => s.locale);
  const tr = getTranslations(locale);

  return (
    <aside
      aria-label={tr.catalog.title}
      aria-hidden={!leftDrawerOpen}
      inert={!leftDrawerOpen || undefined}
      className="pointer-events-none fixed bottom-3 left-3 top-[72px] z-20 hidden w-[300px] lg:block"
    >
      <div
        className={`flex h-full w-full flex-col overflow-hidden rounded-[var(--radius-panel)] border border-border-subtle bg-panel shadow-[var(--shadow-panel)] transition-[transform,opacity] ui-ease ${
          leftDrawerOpen
            ? 'pointer-events-auto translate-x-0 opacity-100'
            : 'pointer-events-none -translate-x-[calc(100%+16px)] opacity-0'
        }`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-border-subtle px-3 py-2.5">
          <h2 className="text-[0.875rem] font-semibold tracking-[-0.01em] text-ink">
            {tr.catalog.title}
          </h2>
          <button
            type="button"
            onClick={() => setLeftDrawerOpen(false)}
            aria-label={tr.catalog.collapseDrawer}
            title={tr.catalog.collapseDrawer}
            className="ui-press flex h-7 w-7 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-surface hover:text-ink"
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <CatalogDrawerContent />
      </div>
    </aside>
  );
}
