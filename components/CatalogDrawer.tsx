'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Box,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Plug,
  Plus,
  Search,
  SquareSplitHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PresetIllustration } from '@/components/PresetIllustration';
import {
  DEFAULT_CUSTOM_COLOR,
  FLOOR_FINISHES,
  FURNITURE_COLOR_SWATCHES,
  ROOM_CATEGORIES,
  WALL_FINISHES,
  createPlacedItemFromPreset,
  isDarkHex,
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
  BASE_GRID_CM,
  MIN_TABLETOP_DIM_CM,
  clampOpeningOffset,
  findBestPlacementForNewItem,
  findBestWallPlacement,
  getBoundaryRects,
  getWallSegments,
  isWallMountedItem,
  quantizeCmToStep,
} from '@/lib/geometry';
import type {
  CatalogPreset,
  FloorFinishId,
  OpeningKind,
} from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import { MAX_ITEM_HEIGHT_CM, MIN_ITEM_HEIGHT_CM } from '@/lib/share';
import {
  cmToDisplayValue,
  formatDimensions,
  parseLengthOrFallbackCm,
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

const MIN_CUSTOM_DIM_CM = MIN_TABLETOP_DIM_CM;
const MAX_CUSTOM_DIM_CM = 500;
const RAIL_SCROLL_STEP_PX = 340;

function clampCustomDim(cm: number | null, fallback: number): number {
  const source = cm === null || !Number.isFinite(cm) || cm <= 0 ? fallback : cm;
  return quantizeCmToStep(
    source,
    BASE_GRID_CM,
    MIN_CUSTOM_DIM_CM,
    MAX_CUSTOM_DIM_CM,
  );
}

function clampCustomHeight(cm: number | null, fallback: number): number {
  if (cm === null || !Number.isFinite(cm) || cm <= 0) return fallback;
  return Math.min(MAX_ITEM_HEIGHT_CM, Math.max(MIN_ITEM_HEIGHT_CM, cm));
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

function useCatalogLogic(onAfterAdd?: () => void) {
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
  const setDraggingCatalogPresetId = useUiStore(
    (s) => s.setDraggingCatalogPresetId,
  );

  const tr = getTranslations(locale);
  const activeVariant = useMemo(() => getActiveVariant({ project }), [project]);
  const roomStyle = activeVariant.roomStyle ?? DEFAULT_ROOM_STYLE;

  // Tab 1: Furniture search & category filter
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  // Tab 3: Upload .glb/.gltf state (defaults quantized to 5 cm grid multiples)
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

  // Tab 3: Custom box furniture state (defaults quantized to 5 cm grid multiples)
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
        const cm = parseLengthOrFallbackCm(prev, oldUnit);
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

  const searchedPresets = useMemo(
    () => searchPresets('room', query, locale),
    [query, locale],
  );

  const visiblePresets = useMemo(() => {
    if (selectedCategory === 'all') {
      // Order items cleanly by ROOM_CATEGORIES order so decor leads the tray
      const categoryOrder = new Map<string, number>(
        ROOM_CATEGORIES.map((cat, idx) => [cat.id, idx]),
      );
      return [...searchedPresets].sort((a, b) => {
        const orderA = categoryOrder.get(a.category) ?? 99;
        const orderB = categoryOrder.get(b.category) ?? 99;
        return orderA - orderB;
      });
    }
    return searchedPresets.filter((p) => p.category === selectedCategory);
  }, [searchedPresets, selectedCategory]);

  const getPreferredRoomCenter = () => {
    const rects = getBoundaryRects(activeVariant.boundary);
    const largest = rects.reduce((best, r) =>
      r.width * r.height > best.width * best.height ? r : best,
    );
    return {
      x: largest.x + largest.width / 2,
      y: largest.y + largest.height / 2,
    };
  };

  const findCenterTilePlacement = (
    width: number,
    depth: number,
    height?: number,
    nonBlocking?: boolean,
  ) => {
    const quantizedW = quantizeCmToStep(
      width,
      BASE_GRID_CM,
      MIN_CUSTOM_DIM_CM,
      MAX_CUSTOM_DIM_CM,
    );
    const quantizedD = quantizeCmToStep(
      depth,
      BASE_GRID_CM,
      MIN_CUSTOM_DIM_CM,
      MAX_CUSTOM_DIM_CM,
    );

    return findBestPlacementForNewItem({
      item: {
        id: 'draft-catalog-item',
        presetId: 'custom',
        category: 'custom',
        width: quantizedW,
        depth: quantizedD,
        height,
        rotation: 0,
        nonBlocking,
      },
      boundary: activeVariant.boundary,
      otherItems: activeVariant.items,
      openings: activeVariant.openings,
      preferredCenterCm: getPreferredRoomCenter(),
    });
  };

  const handleAddPreset = (preset: CatalogPreset) => {
    const draftIsWall =
      preset.placementZone === 'wall' ||
      isWallMountedItem({
        presetId: preset.id,
        category: preset.category,
        placementZone: preset.placementZone,
      });

    if (draftIsWall) {
      const wallWidth = quantizeCmToStep(
        preset.defaultWidth,
        BASE_GRID_CM,
        MIN_TABLETOP_DIM_CM,
        MAX_CUSTOM_DIM_CM,
      );
      const wallDepth = Math.max(4, Math.round(preset.defaultDepth));
      const wallPlacement = findBestWallPlacement({
        item: {
          id: 'draft-catalog-item',
          presetId: preset.id,
          category: preset.category,
          width: wallWidth,
          depth: wallDepth,
          height: preset.defaultHeight,
          placementZone: 'wall',
          nonBlocking: preset.nonBlocking,
          elevationCm: preset.defaultElevationCm,
        },
        boundary: activeVariant.boundary,
        otherItems: activeVariant.items,
        openings: activeVariant.openings,
      });
      if (!wallPlacement) {
        showToast(tr.tileGrid.wallNoSpace, 'error');
        return;
      }

      const created = createPlacedItemFromPreset(preset, {
        id: '',
        x: wallPlacement.itemX,
        y: wallPlacement.itemY,
        rotation: wallPlacement.rotation,
        elevationCm: wallPlacement.elevationCm,
        wallSide: wallPlacement.wallSide,
        locale,
      });
      const { id: _unusedId, ...payload } = created;
      void _unusedId;

      const newId = addItem({
        ...payload,
        width: wallWidth,
        depth: wallDepth,
        x: wallPlacement.itemX,
        y: wallPlacement.itemY,
        rotation: wallPlacement.rotation,
        placementZone: 'wall',
        elevationCm: wallPlacement.elevationCm,
        wallSide: wallPlacement.wallSide,
      });
      selectItem(newId);
      showToast(tr.toasts.itemAdded, 'success');
      onAfterAdd?.();
      return;
    }

    const quantizedW = quantizeCmToStep(
      preset.defaultWidth,
      BASE_GRID_CM,
      MIN_TABLETOP_DIM_CM,
      MAX_CUSTOM_DIM_CM,
    );
    const quantizedD = quantizeCmToStep(
      preset.defaultDepth,
      BASE_GRID_CM,
      MIN_TABLETOP_DIM_CM,
      MAX_CUSTOM_DIM_CM,
    );
    const placement = findBestPlacementForNewItem({
      item: {
        id: 'draft-catalog-item',
        presetId: preset.id,
        category: preset.category,
        width: quantizedW,
        depth: quantizedD,
        height: preset.defaultHeight,
        rotation: 0,
        placementZone: preset.placementZone,
        nonBlocking: preset.nonBlocking,
      },
      boundary: activeVariant.boundary,
      otherItems: activeVariant.items,
      openings: activeVariant.openings,
      preferredCenterCm: getPreferredRoomCenter(),
    });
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
      ...(preset.placementZone ? { placementZone: preset.placementZone } : {}),
      ...(placement.elevationCm > 0
        ? { elevationCm: placement.elevationCm }
        : {}),
      ...(placement.supportItemId
        ? { supportItemId: placement.supportItemId }
        : {}),
    });
    selectItem(newId);
    onAfterAdd?.();
  };

  const handlePresetDragStart = (
    e: React.DragEvent<HTMLButtonElement>,
    preset: CatalogPreset,
  ) => {
    e.dataTransfer.setData('application/x-room-preset', preset.id);
    e.dataTransfer.effectAllowed = 'copy';
    setDraggingCatalogPresetId(preset.id);
  };

  const handlePresetDragEnd = () => {
    setDraggingCatalogPresetId(null);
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

  const handleClearPendingFile = () => {
    setPendingFile(null);
    setModelName('');
    setUploadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handlePlaceUploadedModel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingFile || isUploading) return;

    const width = clampCustomDim(
      parseLengthOrFallbackCm(modelWidthInput, project.unit),
      75,
    );
    const depth = clampCustomDim(
      parseLengthOrFallbackCm(modelDepthInput, project.unit),
      75,
    );
    const height = clampCustomHeight(
      parseLengthOrFallbackCm(modelHeightInput, project.unit),
      90,
    );

    const placement = findCenterTilePlacement(width, depth, height);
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
        ...(placement.elevationCm > 0
          ? { elevationCm: placement.elevationCm }
          : {}),
        ...(placement.supportItemId
          ? { supportItemId: placement.supportItemId }
          : {}),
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
      parseLengthOrFallbackCm(modelWidthInput, project.unit),
      75,
    );
    const depth = clampCustomDim(
      parseLengthOrFallbackCm(modelDepthInput, project.unit),
      75,
    );
    const height = clampCustomHeight(
      parseLengthOrFallbackCm(modelHeightInput, project.unit),
      90,
    );
    const placement = findCenterTilePlacement(width, depth, height);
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
      ...(placement.elevationCm > 0
        ? { elevationCm: placement.elevationCm }
        : {}),
      ...(placement.supportItemId
        ? { supportItemId: placement.supportItemId }
        : {}),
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
      parseLengthOrFallbackCm(customWidthInput, project.unit),
      100,
    );
    const depth = clampCustomDim(
      parseLengthOrFallbackCm(customDepthInput, project.unit),
      50,
    );
    const height = clampCustomHeight(
      parseLengthOrFallbackCm(customHeightInput, project.unit),
      75,
    );
    const label = customName.trim() || tr.catalog.defaultCustomLabel;

    const placement = findCenterTilePlacement(width, depth, height);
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
      ...(placement.elevationCm > 0
        ? { elevationCm: placement.elevationCm }
        : {}),
      ...(placement.supportItemId
        ? { supportItemId: placement.supportItemId }
        : {}),
    });

    selectItem(newId);
    setCustomName('');
    setCustomWidthInput(String(cmToDisplayValue(width, project.unit)));
    setCustomDepthInput(String(cmToDisplayValue(depth, project.unit)));
    setCustomHeightInput(String(cmToDisplayValue(height, project.unit)));
    setCustomBoxOpen(false);
    showToast(tr.toasts.itemAdded, 'success');
    onAfterAdd?.();
  };

  const snapTileDimInput = (
    raw: string,
    fallback: number,
    setter: React.Dispatch<React.SetStateAction<string>>,
  ) => {
    const quantized = clampCustomDim(
      parseLengthOrFallbackCm(raw, project.unit),
      fallback,
    );
    setter(String(cmToDisplayValue(quantized, project.unit)));
  };

  const unitSuffix =
    project.unit === 'metric' ? tr.topBar.unitMetric : tr.topBar.unitImperial;
  const hasQuery = query.trim().length > 0;

  const tabs: Array<{ id: CatalogTab; label: string }> = [
    { id: 'furniture', label: tr.catalog.furnitureTab },
    { id: 'room', label: tr.catalog.finishesTab },
    { id: 'upload', label: tr.catalog.upload3dTab },
  ];

  const categories = useMemo(
    () => [
      { id: 'all', label: tr.catalog.allCategories },
      ...ROOM_CATEGORIES.map((cat) => ({
        id: cat.id,
        label: cat.label[locale],
      })),
    ],
    [locale, tr.catalog.allCategories],
  );

  return {
    project,
    locale,
    tr,
    roomStyle,
    catalogTab,
    setCatalogTab,
    updateRoomStyle,
    showToast,
    tabs,
    categories,
    selectedCategory,
    setSelectedCategory,
    query,
    setQuery,
    hasQuery,
    visiblePresets,
    handleAddPreset,
    handlePresetDragStart,
    handlePresetDragEnd,
    handleAddOpening,
    fileInputRef,
    pendingFile,
    modelName,
    setModelName,
    modelWidthInput,
    setModelWidthInput,
    modelDepthInput,
    setModelDepthInput,
    modelHeightInput,
    setModelHeightInput,
    uploadError,
    isUploading,
    isDragOverDropzone,
    setIsDragOverDropzone,
    storedModels,
    handleSelectModelFile,
    handleClearPendingFile,
    handlePlaceUploadedModel,
    handlePlaceStoredModel,
    handleDeleteStoredModel,
    customBoxOpen,
    setCustomBoxOpen,
    customName,
    setCustomName,
    customWidthInput,
    setCustomWidthInput,
    customDepthInput,
    setCustomDepthInput,
    customHeightInput,
    setCustomHeightInput,
    customColor,
    setCustomColor,
    handleCreateCustomItem,
    snapTileDimInput,
    unitSuffix,
  };
}

/**
 * Mobile horizontal swipeable Build Shelf rendered inside MobileInspectorSheet (< lg).
 */
export function CatalogDrawerContent({
  onAfterAdd,
}: CatalogDrawerContentProps) {
  const c = useCatalogLogic(onAfterAdd);
  const mobileRailRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (mobileRailRef.current) {
      mobileRailRef.current.scrollLeft = 0;
    }
  }, [c.catalogTab, c.selectedCategory]);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-panel">
      {/* Compact top controls: 3-tab switcher + search & category strip */}
      <div className="shrink-0 space-y-2 border-b border-border-subtle px-3 py-2.5">
        <div
          role="tablist"
          aria-label={c.tr.catalog.title}
          className="grid grid-cols-3 gap-0.5 rounded-[var(--radius-control)] bg-surface p-0.5"
        >
          {c.tabs.map((tab) => {
            const active = c.catalogTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                title={tab.label}
                onClick={() => c.setCatalogTab(tab.id)}
                className={`flex min-h-[44px] min-w-0 items-center justify-center rounded-[var(--radius-inner)] px-1.5 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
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

        {c.catalogTab === 'furniture' && (
          <div className="space-y-2">
            {/* Search input */}
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              />
              <input
                type="search"
                value={c.query}
                onChange={(e) => c.setQuery(e.target.value)}
                placeholder={c.tr.catalog.searchPlaceholder}
                aria-label={c.tr.common.search}
                className="h-11 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface pl-9 pr-11 text-[0.875rem] text-ink transition-[background-color,border-color] ui-ease placeholder:text-muted focus:border-border-strong focus:bg-panel"
              />
              {c.hasQuery && (
                <button
                  type="button"
                  onClick={() => c.setQuery('')}
                  aria-label={c.tr.catalog.clearSearch}
                  className="ui-press absolute right-0.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-surface-hover hover:text-ink"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Horizontal swipeable category radio strip */}
            <div
              role="radiogroup"
              aria-label={c.tr.catalog.allCategories}
              className="no-scrollbar flex items-center gap-1 overflow-x-auto"
            >
              {c.categories.map((cat) => {
                const active = c.selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => c.setSelectedCategory(cat.id)}
                    className={`ui-press flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-[var(--radius-control)] px-3 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
                      active
                        ? 'bg-accent-soft text-accent'
                        : 'bg-surface text-muted hover:text-ink'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Tab Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {c.catalogTab === 'furniture' && (
          <>
            {c.visiblePresets.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-6 text-center">
                <p className="text-[0.875rem] text-muted">
                  {c.tr.catalog.noResults}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    c.setQuery('');
                    c.setSelectedCategory('all');
                  }}
                  className="ui-press mt-2.5 min-h-[44px] rounded-[var(--radius-control)] bg-surface px-4 text-[0.8125rem] font-medium text-ink hover:bg-surface-hover"
                >
                  {c.tr.catalog.clearSearch}
                </button>
              </div>
            ) : (
              <div
                ref={mobileRailRef}
                className="no-scrollbar flex items-stretch gap-2.5 overflow-x-auto pb-1"
              >
                {c.visiblePresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => c.handleAddPreset(preset)}
                    title={c.tr.catalog.clickToAddHint}
                    className="ui-press flex min-h-[124px] w-[118px] shrink-0 flex-col items-center justify-between rounded-[var(--radius-control)] bg-surface px-2 py-2.5 text-center transition-[background-color] ui-ease hover:bg-surface-hover"
                  >
                    <PresetIllustration
                      svgKind={preset.svgKind}
                      color={preset.defaultColor}
                      className="h-12 w-14 shrink-0"
                    />
                    <span className="mt-1 w-full truncate text-[0.8125rem] font-medium leading-tight text-ink">
                      {preset.name[c.locale]}
                    </span>
                    <span className="w-full truncate font-mono text-[0.8125rem] leading-tight tabular-nums text-muted">
                      {formatDimensions(
                        preset.defaultWidth,
                        preset.defaultDepth,
                        c.project.unit,
                      )}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {c.catalogTab === 'room' && (
          <div className="space-y-4">
            {/* Horizontal Floor Finishes */}
            <section className="space-y-1.5">
              <h3 className="text-[0.8125rem] font-semibold text-muted">
                {c.tr.finishes.floorFinishLabel}
              </h3>
              <div
                role="radiogroup"
                aria-label={c.tr.finishes.floorFinishLabel}
                className="no-scrollbar flex items-stretch gap-2 overflow-x-auto pb-0.5"
              >
                {FLOOR_FINISHES.map((finish) => {
                  const selected = c.roomStyle.floorFinish === finish.id;
                  return (
                    <button
                      key={finish.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        c.updateRoomStyle({ floorFinish: finish.id });
                        c.showToast(c.tr.toasts.roomStyleUpdated, 'info');
                      }}
                      className={`ui-press relative flex min-h-[104px] w-[106px] shrink-0 flex-col justify-between rounded-[var(--radius-control)] p-2 text-left transition-[background-color,box-shadow] ui-ease ${
                        selected
                          ? 'bg-accent-soft ring-1 ring-accent'
                          : 'bg-surface hover:bg-surface-hover'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="relative block h-14 w-full rounded-[var(--radius-inner)] ring-1 ring-inset ring-black/10"
                        style={getFloorSwatchStyle(
                          finish.id,
                          finish.previewHex,
                          finish.accentHex,
                        )}
                      >
                        {selected && (
                          <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-panel text-accent shadow-[var(--shadow-sm)]">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        )}
                      </span>
                      <span className="mt-1.5 block w-full truncate text-[0.8125rem] font-medium text-ink">
                        {finish.name[c.locale]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Horizontal Wall Finishes */}
            <section className="space-y-1.5 border-t border-border-subtle pt-3">
              <h3 className="text-[0.8125rem] font-semibold text-muted">
                {c.tr.finishes.wallFinishLabel}
              </h3>
              <div
                role="radiogroup"
                aria-label={c.tr.finishes.wallFinishLabel}
                className="no-scrollbar flex items-stretch gap-2 overflow-x-auto pb-0.5"
              >
                {WALL_FINISHES.map((finish) => {
                  const selected = c.roomStyle.wallFinish === finish.id;
                  return (
                    <button
                      key={finish.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        c.updateRoomStyle({ wallFinish: finish.id });
                        c.showToast(c.tr.toasts.roomStyleUpdated, 'info');
                      }}
                      className={`ui-press relative flex min-h-[100px] w-[98px] shrink-0 flex-col justify-between rounded-[var(--radius-control)] p-2 text-left transition-[background-color,box-shadow] ui-ease ${
                        selected
                          ? 'bg-accent-soft ring-1 ring-accent'
                          : 'bg-surface hover:bg-surface-hover'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="relative block h-12 w-full rounded-[var(--radius-inner)] ring-1 ring-inset ring-black/10"
                        style={{ backgroundColor: finish.previewHex }}
                      >
                        {selected && (
                          <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-panel text-accent shadow-[var(--shadow-sm)]">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        )}
                      </span>
                      <span className="mt-1.5 block w-full truncate text-[0.8125rem] font-medium text-ink">
                        {finish.name[c.locale]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Wall Openings Quick-Add */}
            <section className="space-y-1.5 border-t border-border-subtle pt-3">
              <h3 className="text-[0.8125rem] font-semibold text-muted">
                {c.tr.finishes.openingsLabel}
              </h3>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => c.handleAddOpening('door')}
                  className="ui-press flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-[var(--radius-control)] bg-surface px-2 py-2 text-[0.8125rem] font-medium text-ink hover:bg-surface-hover"
                >
                  <DoorOpen
                    className="h-4 w-4 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                  <span className="truncate">{c.tr.catalog.addDoor}</span>
                </button>
                <button
                  type="button"
                  onClick={() => c.handleAddOpening('window')}
                  className="ui-press flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-[var(--radius-control)] bg-surface px-2 py-2 text-[0.8125rem] font-medium text-ink hover:bg-surface-hover"
                >
                  <SquareSplitHorizontal
                    className="h-4 w-4 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                  <span className="truncate">{c.tr.catalog.addWindow}</span>
                </button>
                <button
                  type="button"
                  onClick={() => c.handleAddOpening('outlet')}
                  className="ui-press flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-[var(--radius-control)] bg-surface px-2 py-2 text-[0.8125rem] font-medium text-ink hover:bg-surface-hover"
                >
                  <Plug
                    className="h-4 w-4 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                  <span className="truncate">{c.tr.catalog.addOutlet}</span>
                </button>
              </div>
            </section>
          </div>
        )}

        {c.catalogTab === 'upload' && (
          <div className="space-y-3.5">
            <input
              ref={c.fileInputRef}
              type="file"
              accept=".glb,.gltf"
              onChange={(e) => c.handleSelectModelFile(e.target.files?.[0])}
              className="sr-only"
              aria-label={c.tr.customModel.uploadButton}
            />

            <div className="grid grid-cols-2 gap-2">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  c.setIsDragOverDropzone(true);
                }}
                onDragLeave={() => c.setIsDragOverDropzone(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  c.setIsDragOverDropzone(false);
                  c.handleSelectModelFile(e.dataTransfer.files?.[0]);
                }}
                onClick={() => c.fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    c.fileInputRef.current?.click();
                  }
                }}
                className={`flex min-h-[84px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[var(--radius-control)] border border-dashed px-2.5 py-2.5 text-center transition-[background-color,border-color] ui-ease ${
                  c.isDragOverDropzone
                    ? 'border-accent bg-accent-soft'
                    : 'border-border-strong bg-surface hover:bg-surface-hover'
                }`}
              >
                <Upload className="h-4 w-4 text-accent" aria-hidden="true" />
                <span className="max-w-full truncate text-[0.8125rem] font-medium text-ink">
                  {c.pendingFile
                    ? c.pendingFile.name
                    : c.tr.customModel.uploadButton}
                </span>
                <span className="font-mono text-[0.8125rem] tabular-nums text-muted">
                  {c.pendingFile
                    ? formatFileSize(c.pendingFile.size)
                    : c.tr.customModel.supportedFormats}
                </span>
              </div>

              <button
                type="button"
                onClick={() => c.setCustomBoxOpen((prev) => !prev)}
                aria-expanded={c.customBoxOpen}
                className={`ui-press flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-[var(--radius-control)] px-2.5 py-2.5 text-center transition-[background-color,color] ui-ease ${
                  c.customBoxOpen
                    ? 'bg-accent-soft text-accent'
                    : 'bg-surface text-ink hover:bg-surface-hover'
                }`}
              >
                <Box className="h-4 w-4 text-accent" aria-hidden="true" />
                <span className="text-[0.8125rem] font-medium leading-tight">
                  {c.tr.catalog.quickAddCustom}
                </span>
              </button>
            </div>

            {c.uploadError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[var(--radius-control)] border-l-2 border-status-error bg-status-error-soft px-2.5 py-2 text-[0.8125rem] text-status-error-text"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{c.uploadError}</span>
              </div>
            )}

            {c.pendingFile && (
              <form
                onSubmit={c.handlePlaceUploadedModel}
                className="space-y-2.5 border-t border-border-subtle pt-3"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={c.modelName}
                    onChange={(e) => c.setModelName(e.target.value)}
                    placeholder={c.tr.customModel.modelNamePlaceholder}
                    aria-label={c.tr.customModel.modelNameLabel}
                    className="h-11 min-w-0 flex-1 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.875rem] text-ink placeholder:text-muted focus:border-border-strong focus:bg-panel"
                  />
                  <button
                    type="button"
                    onClick={c.handleClearPendingFile}
                    aria-label={c.tr.common.cancel}
                    className="ui-press flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted hover:bg-surface hover:text-ink"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <input
                    type={c.project.unit === 'metric' ? 'number' : 'text'}
                    inputMode="decimal"
                    step={c.project.unit === 'metric' ? BASE_GRID_CM : undefined}
                    min={
                      c.project.unit === 'metric' ? MIN_CUSTOM_DIM_CM : undefined
                    }
                    max={
                      c.project.unit === 'metric' ? MAX_CUSTOM_DIM_CM : undefined
                    }
                    value={c.modelWidthInput}
                    onChange={(e) => c.setModelWidthInput(e.target.value)}
                    onBlur={() =>
                      c.snapTileDimInput(
                        c.modelWidthInput,
                        75,
                        c.setModelWidthInput,
                      )
                    }
                    aria-label={`${c.tr.customModel.widthLabel} (${c.unitSuffix})`}
                    placeholder={`${c.tr.customModel.widthLabel} (${c.unitSuffix})`}
                    className="h-11 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 font-mono text-[0.8125rem] tabular-nums text-ink focus:border-border-strong focus:bg-panel"
                  />
                  <input
                    type={c.project.unit === 'metric' ? 'number' : 'text'}
                    inputMode="decimal"
                    step={c.project.unit === 'metric' ? BASE_GRID_CM : undefined}
                    min={
                      c.project.unit === 'metric' ? MIN_CUSTOM_DIM_CM : undefined
                    }
                    max={
                      c.project.unit === 'metric' ? MAX_CUSTOM_DIM_CM : undefined
                    }
                    value={c.modelDepthInput}
                    onChange={(e) => c.setModelDepthInput(e.target.value)}
                    onBlur={() =>
                      c.snapTileDimInput(
                        c.modelDepthInput,
                        75,
                        c.setModelDepthInput,
                      )
                    }
                    aria-label={`${c.tr.customModel.depthLabel} (${c.unitSuffix})`}
                    placeholder={`${c.tr.customModel.depthLabel} (${c.unitSuffix})`}
                    className="h-11 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 font-mono text-[0.8125rem] tabular-nums text-ink focus:border-border-strong focus:bg-panel"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={c.modelHeightInput}
                    onChange={(e) => c.setModelHeightInput(e.target.value)}
                    aria-label={`${c.tr.customModel.heightLabel} (${c.unitSuffix})`}
                    placeholder={`${c.tr.customModel.heightLabel} (${c.unitSuffix})`}
                    className="h-11 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 font-mono text-[0.8125rem] tabular-nums text-ink focus:border-border-strong focus:bg-panel"
                  />
                </div>

                <button
                  type="submit"
                  disabled={c.isUploading}
                  className="ui-press min-h-[44px] w-full rounded-[var(--radius-control)] bg-accent-solid text-[0.875rem] font-semibold text-accent-fg hover:bg-accent-solid-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {c.isUploading
                    ? c.tr.customModel.uploading
                    : c.tr.customModel.placeInRoom}
                </button>
              </form>
            )}

            {c.customBoxOpen && (
              <form
                onSubmit={c.handleCreateCustomItem}
                className="space-y-2.5 border-t border-border-subtle pt-3"
              >
                <input
                  type="text"
                  value={c.customName}
                  onChange={(e) => c.setCustomName(e.target.value)}
                  placeholder={c.tr.catalog.customNamePlaceholder}
                  aria-label={c.tr.catalog.customNameLabel}
                  className="h-11 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 text-[0.875rem] text-ink placeholder:text-muted focus:border-border-strong focus:bg-panel"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type={c.project.unit === 'metric' ? 'number' : 'text'}
                    inputMode="decimal"
                    step={c.project.unit === 'metric' ? BASE_GRID_CM : undefined}
                    min={
                      c.project.unit === 'metric' ? MIN_CUSTOM_DIM_CM : undefined
                    }
                    max={
                      c.project.unit === 'metric' ? MAX_CUSTOM_DIM_CM : undefined
                    }
                    value={c.customWidthInput}
                    onChange={(e) => c.setCustomWidthInput(e.target.value)}
                    onBlur={() =>
                      c.snapTileDimInput(
                        c.customWidthInput,
                        100,
                        c.setCustomWidthInput,
                      )
                    }
                    aria-label={`${c.tr.catalog.customWidthLabel} (${c.unitSuffix})`}
                    className="h-11 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 font-mono text-[0.8125rem] tabular-nums text-ink focus:border-border-strong focus:bg-panel"
                  />
                  <input
                    type={c.project.unit === 'metric' ? 'number' : 'text'}
                    inputMode="decimal"
                    step={c.project.unit === 'metric' ? BASE_GRID_CM : undefined}
                    min={
                      c.project.unit === 'metric' ? MIN_CUSTOM_DIM_CM : undefined
                    }
                    max={
                      c.project.unit === 'metric' ? MAX_CUSTOM_DIM_CM : undefined
                    }
                    value={c.customDepthInput}
                    onChange={(e) => c.setCustomDepthInput(e.target.value)}
                    onBlur={() =>
                      c.snapTileDimInput(
                        c.customDepthInput,
                        50,
                        c.setCustomDepthInput,
                      )
                    }
                    aria-label={`${c.tr.catalog.customDepthLabel} (${c.unitSuffix})`}
                    className="h-11 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 font-mono text-[0.8125rem] tabular-nums text-ink focus:border-border-strong focus:bg-panel"
                  />
                  <input
                    type="text"
                    inputMode="decimal"
                    value={c.customHeightInput}
                    onChange={(e) => c.setCustomHeightInput(e.target.value)}
                    aria-label={`${c.tr.catalog.customHeightLabel} (${c.unitSuffix})`}
                    className="h-11 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-2.5 font-mono text-[0.8125rem] tabular-nums text-ink focus:border-border-strong focus:bg-panel"
                  />
                </div>

                <div
                  role="radiogroup"
                  aria-label={c.tr.catalog.customColorLabel}
                  className="grid grid-cols-8 gap-1.5"
                >
                  {FURNITURE_COLOR_SWATCHES.map((swatch) => {
                    const selected = c.customColor === swatch.hex;
                    const darkSwatch = isDarkHex(swatch.hex);
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        aria-label={swatch.label[c.locale]}
                        title={swatch.label[c.locale]}
                        onClick={() => c.setCustomColor(swatch.hex)}
                        className={`ui-press flex h-11 w-full items-center justify-center rounded-[var(--radius-inner)] ring-1 ring-inset ${
                          selected
                            ? 'ring-2 ring-accent'
                            : 'ring-black/15'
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

                <button
                  type="submit"
                  className="ui-press min-h-[44px] w-full rounded-[var(--radius-control)] bg-accent-solid text-[0.875rem] font-semibold text-accent-fg hover:bg-accent-solid-hover"
                >
                  {c.tr.catalog.addCustomItem}
                </button>
              </form>
            )}

            {c.storedModels.length > 0 && (
              <section className="space-y-1.5 border-t border-border-subtle pt-3">
                <h3 className="text-[0.8125rem] font-semibold text-muted">
                  {c.tr.customModel.libraryTitle}
                </h3>
                <div className="no-scrollbar flex items-stretch gap-2 overflow-x-auto pb-0.5">
                  {c.storedModels.map((meta) => (
                    <div
                      key={meta.id}
                      className="flex min-h-[64px] w-[164px] shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] bg-surface px-2.5 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => c.handlePlaceStoredModel(meta)}
                        className="flex min-h-[44px] min-w-0 flex-1 flex-col justify-center text-left"
                      >
                        <span className="w-full truncate text-[0.8125rem] font-medium text-ink">
                          {stripModelExtension(meta.name)}
                        </span>
                        <span className="font-mono text-[0.8125rem] tabular-nums text-muted">
                          {formatFileSize(meta.sizeBytes)}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => c.handleDeleteStoredModel(meta.id)}
                        aria-label={`${c.tr.common.delete} ${meta.name}`}
                        className="ui-press flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-status-error-soft hover:text-status-error-text"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Desktop Game-Style Collapsible Horizontal Bottom Build Dock (>= lg).
 */
export function CatalogDrawer() {
  const leftDrawerOpen = useUiStore((s) => s.leftDrawerOpen);
  const setLeftDrawerOpen = useUiStore((s) => s.setLeftDrawerOpen);
  const selectedItemId = useUiStore((s) => s.selectedItemId);
  const selectedOpeningId = useUiStore((s) => s.selectedOpeningId);

  const c = useCatalogLogic();
  const railRef = useRef<HTMLDivElement | null>(null);
  const categoryStripRef = useRef<HTMLDivElement | null>(null);
  const [categoryScrollFade, setCategoryScrollFade] = useState({
    left: false,
    right: false,
  });

  const hasRightDock = Boolean(selectedItemId || selectedOpeningId);

  const updateCategoryScrollFade = useCallback(() => {
    const el = categoryStripRef.current;
    if (!el) {
      setCategoryScrollFade((prev) =>
        prev.left || prev.right ? { left: false, right: false } : prev,
      );
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    const nextLeft = el.scrollLeft > 2;
    const nextRight = maxScroll - el.scrollLeft > 2;
    setCategoryScrollFade((prev) =>
      prev.left === nextLeft && prev.right === nextRight
        ? prev
        : { left: nextLeft, right: nextRight },
    );
  }, []);

  useEffect(() => {
    if (railRef.current) {
      railRef.current.scrollLeft = 0;
    }
  }, [c.catalogTab, c.selectedCategory]);

  useEffect(() => {
    if (c.catalogTab !== 'furniture') return;
    const el = categoryStripRef.current;
    if (!el) return;

    const rafId = window.requestAnimationFrame(updateCategoryScrollFade);
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => updateCategoryScrollFade())
        : null;
    observer?.observe(el);
    window.addEventListener('resize', updateCategoryScrollFade);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', updateCategoryScrollFade);
    };
  }, [
    c.catalogTab,
    c.categories.length,
    c.locale,
    hasRightDock,
    leftDrawerOpen,
    updateCategoryScrollFade,
  ]);

  const scrollRailBy = (deltaPx: number) => {
    railRef.current?.scrollBy({ left: deltaPx, behavior: 'smooth' });
  };

  const handleRailWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = railRef.current;
    if (!el) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) {
      e.stopPropagation();
      el.scrollLeft += e.deltaY;
    }
  };

  const handleCategoryWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = categoryStripRef.current;
    if (!el) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) {
      e.stopPropagation();
      el.scrollLeft += e.deltaY;
      updateCategoryScrollFade();
    }
  };

  const categoryScrollable =
    categoryScrollFade.left || categoryScrollFade.right;
  const categoryMaskImage =
    categoryScrollFade.left && categoryScrollFade.right
      ? 'linear-gradient(to right, transparent, black 16px, black calc(100% - 20px), transparent)'
      : categoryScrollFade.right
        ? 'linear-gradient(to right, black calc(100% - 20px), transparent)'
        : categoryScrollFade.left
          ? 'linear-gradient(to right, transparent, black 16px, black)'
          : undefined;

  return (
    <aside
      aria-label={c.tr.catalog.title}
      aria-hidden={!leftDrawerOpen}
      inert={!leftDrawerOpen || undefined}
      className={`pointer-events-none fixed bottom-3 left-3 z-20 hidden lg:block ${
        hasRightDock ? 'right-[324px]' : 'right-3'
      }`}
    >
      <div
        className={`hud-surface flex h-[192px] w-full flex-col overflow-hidden rounded-[var(--radius-panel)] transition-[transform,opacity] ui-ease ${
          leftDrawerOpen
            ? 'pointer-events-auto translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-[calc(100%+20px)] opacity-0'
        }`}
      >
        {/* Top Dock Bar: 3-Tab Switcher, Category Radio Strip, Search, Scroll & Collapse */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border-subtle px-3 py-2">
          {/* Left: 3-Tab Segmented Switcher */}
          <div
            role="tablist"
            aria-label={c.tr.catalog.title}
            className="flex shrink-0 items-center gap-0.5 rounded-[var(--radius-control)] bg-surface p-0.5"
          >
            {c.tabs.map((tab) => {
              const active = c.catalogTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => c.setCatalogTab(tab.id)}
                  className={`flex h-8 shrink-0 items-center justify-center whitespace-nowrap rounded-[var(--radius-inner)] px-2.5 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
                    active
                      ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Center: Horizontal Category Radio Strip (Furniture tab only) */}
          {c.catalogTab === 'furniture' ? (
            <div
              ref={categoryStripRef}
              role="radiogroup"
              aria-label={c.tr.catalog.allCategories}
              onWheel={handleCategoryWheel}
              onScroll={updateCategoryScrollFade}
              style={
                categoryMaskImage
                  ? {
                      maskImage: categoryMaskImage,
                      WebkitMaskImage: categoryMaskImage,
                    }
                  : undefined
              }
              className={`no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto ${
                categoryScrollable ? 'pr-4' : ''
              }`}
            >
              {c.categories.map((cat) => {
                const active = c.selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => c.setSelectedCategory(cat.id)}
                    className={`ui-press flex h-8 shrink-0 items-center whitespace-nowrap rounded-[var(--radius-inner)] px-2.5 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease ${
                      active
                        ? 'bg-accent-soft text-accent'
                        : 'text-muted hover:bg-surface hover:text-ink'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="min-w-0 flex-1" />
          )}

          {/* Right: Compact Search, Rail Scroll Controls, Collapse Button */}
          <div className="flex shrink-0 items-center gap-1">
            {c.catalogTab === 'furniture' && (
              <div className="relative w-[152px] xl:w-[196px]">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
                />
                <input
                  type="search"
                  value={c.query}
                  onChange={(e) => c.setQuery(e.target.value)}
                  placeholder={c.tr.catalog.searchPlaceholder}
                  aria-label={c.tr.common.search}
                  className="h-8 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface pl-8 pr-7 text-[0.8125rem] text-ink transition-[background-color,border-color] ui-ease placeholder:text-muted focus:border-border-strong focus:bg-panel"
                />
                {c.hasQuery && (
                  <button
                    type="button"
                    onClick={() => c.setQuery('')}
                    aria-label={c.tr.catalog.clearSearch}
                    className="ui-press absolute right-1 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-surface-hover hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => scrollRailBy(-RAIL_SCROLL_STEP_PX)}
              aria-label={c.tr.catalog.scrollLeft}
              title={c.tr.catalog.scrollLeft}
              className="ui-press flex h-8 w-8 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-surface hover:text-ink"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollRailBy(RAIL_SCROLL_STEP_PX)}
              aria-label={c.tr.catalog.scrollRight}
              title={c.tr.catalog.scrollRight}
              className="ui-press flex h-8 w-8 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-surface hover:text-ink"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <span
              aria-hidden="true"
              className="mx-0.5 h-4 w-px bg-border-subtle"
            />

            <button
              type="button"
              onClick={() => setLeftDrawerOpen(false)}
              aria-label={c.tr.catalog.closeDock}
              title={c.tr.catalog.closeDock}
              className="ui-press flex h-8 w-8 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-surface hover:text-ink"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Horizontal Scroll Rail */}
        <div
          ref={railRef}
          onWheel={handleRailWheel}
          className="no-scrollbar flex flex-1 items-center gap-2 overflow-x-auto px-3 py-2"
        >
          {/* Tab 1: Furniture & Decor Illustrated Cards */}
          {c.catalogTab === 'furniture' && (
            <>
              {c.visiblePresets.length === 0 ? (
                <div className="flex w-full items-center justify-center gap-3 text-center">
                  <p className="text-[0.875rem] text-muted">
                    {c.tr.catalog.noResults}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      c.setQuery('');
                      c.setSelectedCategory('all');
                    }}
                    className="ui-press h-8 rounded-[var(--radius-control)] bg-surface px-3 text-[0.8125rem] font-medium text-ink hover:bg-surface-hover"
                  >
                    {c.tr.catalog.clearSearch}
                  </button>
                </div>
              ) : (
                c.visiblePresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    draggable
                    onDragStart={(e) => c.handlePresetDragStart(e, preset)}
                    onDragEnd={c.handlePresetDragEnd}
                    onClick={() => c.handleAddPreset(preset)}
                    title={`${preset.name[c.locale]} (${c.tr.catalog.clickToAddHint})`}
                    className="ui-press group flex h-[116px] w-[116px] shrink-0 cursor-grab flex-col items-center justify-between rounded-[var(--radius-control)] bg-surface px-2 py-2 text-center transition-[background-color,box-shadow] ui-ease hover:bg-surface-hover hover:ring-1 hover:ring-border-strong active:cursor-grabbing"
                  >
                    <PresetIllustration
                      svgKind={preset.svgKind}
                      color={preset.defaultColor}
                      className="h-12 w-14 shrink-0"
                    />
                    <span className="w-full truncate text-[0.8125rem] font-medium leading-tight text-ink">
                      {preset.name[c.locale]}
                    </span>
                    <span className="w-full truncate font-mono text-[0.8125rem] leading-tight tabular-nums text-muted">
                      {formatDimensions(
                        preset.defaultWidth,
                        preset.defaultDepth,
                        c.project.unit,
                      )}
                    </span>
                  </button>
                ))
              )}
            </>
          )}

          {/* Tab 2: Floor Finishes, Wall Finishes & Wall Openings */}
          {c.catalogTab === 'room' && (
            <>
              <div
                role="radiogroup"
                aria-label={c.tr.finishes.floorFinishLabel}
                className="flex shrink-0 items-center gap-2"
              >
                {FLOOR_FINISHES.map((finish) => {
                  const selected = c.roomStyle.floorFinish === finish.id;
                  return (
                    <button
                      key={finish.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        c.updateRoomStyle({ floorFinish: finish.id });
                        c.showToast(c.tr.toasts.roomStyleUpdated, 'info');
                      }}
                      className={`ui-press flex h-[112px] w-[104px] shrink-0 flex-col justify-between rounded-[var(--radius-control)] p-2 text-left transition-[background-color,box-shadow] ui-ease ${
                        selected
                          ? 'bg-accent-soft ring-1 ring-accent'
                          : 'bg-surface hover:bg-surface-hover hover:ring-1 hover:ring-border-strong'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="relative block h-16 w-full rounded-[var(--radius-inner)] ring-1 ring-inset ring-black/10"
                        style={getFloorSwatchStyle(
                          finish.id,
                          finish.previewHex,
                          finish.accentHex,
                        )}
                      >
                        {selected && (
                          <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-panel text-accent shadow-[var(--shadow-sm)]">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        )}
                      </span>
                      <span className="block w-full truncate text-[0.8125rem] font-medium text-ink">
                        {finish.name[c.locale]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <span
                aria-hidden="true"
                className="mx-1 h-20 w-px shrink-0 bg-border-subtle"
              />

              <div
                role="radiogroup"
                aria-label={c.tr.finishes.wallFinishLabel}
                className="flex shrink-0 items-center gap-2"
              >
                {WALL_FINISHES.map((finish) => {
                  const selected = c.roomStyle.wallFinish === finish.id;
                  return (
                    <button
                      key={finish.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        c.updateRoomStyle({ wallFinish: finish.id });
                        c.showToast(c.tr.toasts.roomStyleUpdated, 'info');
                      }}
                      className={`ui-press flex h-[112px] w-[96px] shrink-0 flex-col justify-between rounded-[var(--radius-control)] p-2 text-left transition-[background-color,box-shadow] ui-ease ${
                        selected
                          ? 'bg-accent-soft ring-1 ring-accent'
                          : 'bg-surface hover:bg-surface-hover hover:ring-1 hover:ring-border-strong'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="relative block h-16 w-full rounded-[var(--radius-inner)] ring-1 ring-inset ring-black/10"
                        style={{ backgroundColor: finish.previewHex }}
                      >
                        {selected && (
                          <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-panel text-accent shadow-[var(--shadow-sm)]">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        )}
                      </span>
                      <span className="block w-full truncate text-[0.8125rem] font-medium text-ink">
                        {finish.name[c.locale]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <span
                aria-hidden="true"
                className="mx-1 h-20 w-px shrink-0 bg-border-subtle"
              />

              <div
                aria-label={c.tr.finishes.openingsLabel}
                className="flex shrink-0 items-center gap-2"
              >
                <button
                  type="button"
                  onClick={() => c.handleAddOpening('door')}
                  className="ui-press flex h-[112px] w-[96px] shrink-0 flex-col items-center justify-center gap-2 rounded-[var(--radius-control)] bg-surface px-2 py-2 text-center text-[0.8125rem] font-medium text-ink transition-[background-color,box-shadow] ui-ease hover:bg-surface-hover hover:ring-1 hover:ring-border-strong"
                >
                  <DoorOpen
                    className="h-6 w-6 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                  <span className="w-full truncate">
                    {c.tr.catalog.addDoor}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => c.handleAddOpening('window')}
                  className="ui-press flex h-[112px] w-[96px] shrink-0 flex-col items-center justify-center gap-2 rounded-[var(--radius-control)] bg-surface px-2 py-2 text-center text-[0.8125rem] font-medium text-ink transition-[background-color,box-shadow] ui-ease hover:bg-surface-hover hover:ring-1 hover:ring-border-strong"
                >
                  <SquareSplitHorizontal
                    className="h-6 w-6 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                  <span className="w-full truncate">
                    {c.tr.catalog.addWindow}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => c.handleAddOpening('outlet')}
                  className="ui-press flex h-[112px] w-[96px] shrink-0 flex-col items-center justify-center gap-2 rounded-[var(--radius-control)] bg-surface px-2 py-2 text-center text-[0.8125rem] font-medium text-ink transition-[background-color,box-shadow] ui-ease hover:bg-surface-hover hover:ring-1 hover:ring-border-strong"
                >
                  <Plug
                    className="h-6 w-6 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                  <span className="w-full truncate">
                    {c.tr.catalog.addOutlet}
                  </span>
                </button>
              </div>
            </>
          )}

          {/* Tab 3: Upload .glb/.gltf, Custom Block Creator & Local Library */}
          {c.catalogTab === 'upload' && (
            <>
              <input
                ref={c.fileInputRef}
                type="file"
                accept=".glb,.gltf"
                onChange={(e) => c.handleSelectModelFile(e.target.files?.[0])}
                className="sr-only"
                aria-label={c.tr.customModel.uploadButton}
              />

              {/* Dropzone card */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  c.setIsDragOverDropzone(true);
                }}
                onDragLeave={() => c.setIsDragOverDropzone(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  c.setIsDragOverDropzone(false);
                  c.handleSelectModelFile(e.dataTransfer.files?.[0]);
                }}
                onClick={() => c.fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    c.fileInputRef.current?.click();
                  }
                }}
                className={`flex h-[116px] w-[176px] shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-[var(--radius-control)] border border-dashed px-3 py-2 text-center transition-[background-color,border-color] ui-ease ${
                  c.isDragOverDropzone
                    ? 'border-accent bg-accent-soft'
                    : 'border-border-strong bg-surface hover:bg-surface-hover'
                }`}
              >
                <Upload className="h-5 w-5 text-accent" aria-hidden="true" />
                <span className="w-full truncate text-[0.8125rem] font-medium text-ink">
                  {c.pendingFile
                    ? c.pendingFile.name
                    : c.tr.customModel.uploadButton}
                </span>
                <span className="w-full truncate font-mono text-[0.8125rem] tabular-nums text-muted">
                  {c.pendingFile
                    ? formatFileSize(c.pendingFile.size)
                    : c.tr.customModel.supportedFormats}
                </span>
              </div>

              {c.uploadError && (
                <div
                  role="alert"
                  className="flex h-[116px] max-w-[210px] shrink-0 items-center gap-2 rounded-[var(--radius-control)] border-l-2 border-status-error bg-status-error-soft px-3 py-2 text-[0.8125rem] text-status-error-text"
                >
                  <AlertCircle
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="line-clamp-4 leading-snug">
                    {c.uploadError}
                  </span>
                </div>
              )}

              {/* Inline pending .glb placement form */}
              {c.pendingFile && (
                <form
                  onSubmit={c.handlePlaceUploadedModel}
                  className="flex h-[116px] shrink-0 flex-col justify-between rounded-[var(--radius-control)] bg-surface px-3 py-2"
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={c.modelName}
                      onChange={(e) => c.setModelName(e.target.value)}
                      placeholder={c.tr.customModel.modelNamePlaceholder}
                      aria-label={c.tr.customModel.modelNameLabel}
                      className="h-8 w-[160px] rounded-[var(--radius-inner)] border border-border-subtle bg-panel px-2 text-[0.8125rem] text-ink placeholder:text-muted focus:border-border-strong"
                    />
                    <button
                      type="submit"
                      disabled={c.isUploading}
                      className="ui-press h-8 shrink-0 rounded-[var(--radius-inner)] bg-accent-solid px-3 text-[0.8125rem] font-semibold text-accent-fg hover:bg-accent-solid-hover disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {c.isUploading
                        ? c.tr.customModel.uploading
                        : c.tr.customModel.placeInRoom}
                    </button>
                    <button
                      type="button"
                      onClick={c.handleClearPendingFile}
                      aria-label={c.tr.common.cancel}
                      className="ui-press flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-inner)] text-muted hover:bg-surface-hover hover:text-ink"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1 text-[0.8125rem] text-muted">
                      <span>{c.tr.customModel.widthLabel}</span>
                      <input
                        type={c.project.unit === 'metric' ? 'number' : 'text'}
                        inputMode="decimal"
                        step={
                          c.project.unit === 'metric' ? BASE_GRID_CM : undefined
                        }
                        min={
                          c.project.unit === 'metric'
                            ? MIN_CUSTOM_DIM_CM
                            : undefined
                        }
                        max={
                          c.project.unit === 'metric'
                            ? MAX_CUSTOM_DIM_CM
                            : undefined
                        }
                        value={c.modelWidthInput}
                        onChange={(e) => c.setModelWidthInput(e.target.value)}
                        onBlur={() =>
                          c.snapTileDimInput(
                            c.modelWidthInput,
                            75,
                            c.setModelWidthInput,
                          )
                        }
                        className="h-8 w-16 rounded-[var(--radius-inner)] border border-border-subtle bg-panel px-1.5 font-mono text-[0.8125rem] tabular-nums text-ink focus:border-border-strong"
                      />
                    </label>
                    <label className="flex items-center gap-1 text-[0.8125rem] text-muted">
                      <span>{c.tr.customModel.depthLabel}</span>
                      <input
                        type={c.project.unit === 'metric' ? 'number' : 'text'}
                        inputMode="decimal"
                        step={
                          c.project.unit === 'metric' ? BASE_GRID_CM : undefined
                        }
                        min={
                          c.project.unit === 'metric'
                            ? MIN_CUSTOM_DIM_CM
                            : undefined
                        }
                        max={
                          c.project.unit === 'metric'
                            ? MAX_CUSTOM_DIM_CM
                            : undefined
                        }
                        value={c.modelDepthInput}
                        onChange={(e) => c.setModelDepthInput(e.target.value)}
                        onBlur={() =>
                          c.snapTileDimInput(
                            c.modelDepthInput,
                            75,
                            c.setModelDepthInput,
                          )
                        }
                        className="h-8 w-16 rounded-[var(--radius-inner)] border border-border-subtle bg-panel px-1.5 font-mono text-[0.8125rem] tabular-nums text-ink focus:border-border-strong"
                      />
                    </label>
                    <label className="flex items-center gap-1 text-[0.8125rem] text-muted">
                      <span>{c.tr.customModel.heightLabel}</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={c.modelHeightInput}
                        onChange={(e) => c.setModelHeightInput(e.target.value)}
                        className="h-8 w-16 rounded-[var(--radius-inner)] border border-border-subtle bg-panel px-1.5 font-mono text-[0.8125rem] tabular-nums text-ink focus:border-border-strong"
                      />
                    </label>
                    <span className="font-mono text-[0.8125rem] text-muted">
                      {c.unitSuffix}
                    </span>
                  </div>
                </form>
              )}

              {/* Quick Custom Block Toggle Card */}
              <button
                type="button"
                onClick={() => c.setCustomBoxOpen((prev) => !prev)}
                aria-expanded={c.customBoxOpen}
                className={`ui-press flex h-[116px] w-[124px] shrink-0 flex-col items-center justify-center gap-2 rounded-[var(--radius-control)] px-2.5 py-2 text-center transition-[background-color,box-shadow] ui-ease ${
                  c.customBoxOpen
                    ? 'bg-accent-soft text-accent ring-1 ring-accent'
                    : 'bg-surface text-ink hover:bg-surface-hover hover:ring-1 hover:ring-border-strong'
                }`}
              >
                <Plus className="h-5 w-5 text-accent" aria-hidden="true" />
                <span className="line-clamp-2 text-[0.8125rem] font-medium leading-snug">
                  {c.tr.catalog.quickAddCustom}
                </span>
              </button>

              {/* Inline Custom Block Creator Row */}
              {c.customBoxOpen && (
                <form
                  onSubmit={c.handleCreateCustomItem}
                  className="flex h-[116px] shrink-0 flex-col justify-between rounded-[var(--radius-control)] bg-surface px-3 py-2"
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={c.customName}
                      onChange={(e) => c.setCustomName(e.target.value)}
                      placeholder={c.tr.catalog.customNamePlaceholder}
                      aria-label={c.tr.catalog.customNameLabel}
                      className="h-8 w-[144px] rounded-[var(--radius-inner)] border border-border-subtle bg-panel px-2 text-[0.8125rem] text-ink placeholder:text-muted focus:border-border-strong"
                    />
                    <div
                      role="radiogroup"
                      aria-label={c.tr.catalog.customColorLabel}
                      className="flex items-center gap-1"
                    >
                      {FURNITURE_COLOR_SWATCHES.map((swatch) => {
                        const selected = c.customColor === swatch.hex;
                        const darkSwatch = isDarkHex(swatch.hex);
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            aria-label={swatch.label[c.locale]}
                            title={swatch.label[c.locale]}
                            onClick={() => c.setCustomColor(swatch.hex)}
                            className={`ui-press flex h-6 w-6 items-center justify-center rounded-[var(--radius-chip)] ring-1 ring-inset ${
                              selected
                                ? 'ring-2 ring-accent'
                                : 'ring-black/15'
                            }`}
                            style={{ backgroundColor: swatch.hex }}
                          >
                            {selected && (
                              <Check
                                className={`h-3 w-3 ${
                                  darkSwatch ? 'text-white' : 'text-[#1E1B2E]'
                                }`}
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1 text-[0.8125rem] text-muted">
                      <span>{c.tr.catalog.customWidthLabel}</span>
                      <input
                        type={c.project.unit === 'metric' ? 'number' : 'text'}
                        inputMode="decimal"
                        step={
                          c.project.unit === 'metric' ? BASE_GRID_CM : undefined
                        }
                        min={
                          c.project.unit === 'metric'
                            ? MIN_CUSTOM_DIM_CM
                            : undefined
                        }
                        max={
                          c.project.unit === 'metric'
                            ? MAX_CUSTOM_DIM_CM
                            : undefined
                        }
                        value={c.customWidthInput}
                        onChange={(e) => c.setCustomWidthInput(e.target.value)}
                        onBlur={() =>
                          c.snapTileDimInput(
                            c.customWidthInput,
                            100,
                            c.setCustomWidthInput,
                          )
                        }
                        className="h-8 w-16 rounded-[var(--radius-inner)] border border-border-subtle bg-panel px-1.5 font-mono text-[0.8125rem] tabular-nums text-ink focus:border-border-strong"
                      />
                    </label>
                    <label className="flex items-center gap-1 text-[0.8125rem] text-muted">
                      <span>{c.tr.catalog.customDepthLabel}</span>
                      <input
                        type={c.project.unit === 'metric' ? 'number' : 'text'}
                        inputMode="decimal"
                        step={
                          c.project.unit === 'metric' ? BASE_GRID_CM : undefined
                        }
                        min={
                          c.project.unit === 'metric'
                            ? MIN_CUSTOM_DIM_CM
                            : undefined
                        }
                        max={
                          c.project.unit === 'metric'
                            ? MAX_CUSTOM_DIM_CM
                            : undefined
                        }
                        value={c.customDepthInput}
                        onChange={(e) => c.setCustomDepthInput(e.target.value)}
                        onBlur={() =>
                          c.snapTileDimInput(
                            c.customDepthInput,
                            50,
                            c.setCustomDepthInput,
                          )
                        }
                        className="h-8 w-16 rounded-[var(--radius-inner)] border border-border-subtle bg-panel px-1.5 font-mono text-[0.8125rem] tabular-nums text-ink focus:border-border-strong"
                      />
                    </label>
                    <label className="flex items-center gap-1 text-[0.8125rem] text-muted">
                      <span>{c.tr.catalog.customHeightLabel}</span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={c.customHeightInput}
                        onChange={(e) => c.setCustomHeightInput(e.target.value)}
                        className="h-8 w-16 rounded-[var(--radius-inner)] border border-border-subtle bg-panel px-1.5 font-mono text-[0.8125rem] tabular-nums text-ink focus:border-border-strong"
                      />
                    </label>
                    <button
                      type="submit"
                      className="ui-press h-8 shrink-0 rounded-[var(--radius-inner)] bg-accent-solid px-3 text-[0.8125rem] font-semibold text-accent-fg hover:bg-accent-solid-hover"
                    >
                      {c.tr.common.add}
                    </button>
                  </div>
                </form>
              )}

              {/* Stored Local IndexedDB .glb Models */}
              {c.storedModels.length > 0 ? (
                <>
                  <span
                    aria-hidden="true"
                    className="mx-1 h-20 w-px shrink-0 bg-border-subtle"
                  />
                  {c.storedModels.map((meta) => (
                    <div
                      key={meta.id}
                      className="group relative flex h-[116px] w-[132px] shrink-0 flex-col rounded-[var(--radius-control)] bg-surface transition-[background-color,box-shadow] ui-ease hover:bg-surface-hover hover:ring-1 hover:ring-border-strong"
                    >
                      <button
                        type="button"
                        onClick={() => c.handlePlaceStoredModel(meta)}
                        title={c.tr.customModel.placeInRoom}
                        className="ui-press flex h-full w-full flex-col items-center justify-between px-2.5 py-2.5 text-center"
                      >
                        <Box
                          className="mt-1 h-7 w-7 shrink-0 text-accent"
                          aria-hidden="true"
                        />
                        <span className="w-full truncate text-[0.8125rem] font-medium leading-tight text-ink">
                          {stripModelExtension(meta.name)}
                        </span>
                        <span className="w-full truncate font-mono text-[0.8125rem] leading-tight tabular-nums text-muted">
                          {formatFileSize(meta.sizeBytes)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => c.handleDeleteStoredModel(meta.id)}
                        aria-label={`${c.tr.common.delete} ${meta.name}`}
                        title={c.tr.common.delete}
                        className="ui-press absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-[var(--radius-chip)] text-muted hover:bg-status-error-soft hover:text-status-error-text"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </>
              ) : (
                !c.pendingFile &&
                !c.customBoxOpen && (
                  <p className="max-w-[260px] shrink-0 px-2 text-[0.8125rem] leading-snug text-muted">
                    {c.tr.customModel.localOnlyNotice}
                  </p>
                )
              )}
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
