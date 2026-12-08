'use client';

import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  BASE_GRID_CM,
  GRID_CELL_CM,
  getBoundaryAreaCm2,
  getBoundaryPolygon,
  quantizeBoundaryToGrid,
  quantizeCmToStep,
} from '@/lib/geometry';
import type { BoundaryShape, CornerId } from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import {
  cmToDisplayValue,
  displayValueToCm,
  formatArea,
  formatDimensions,
  parseLengthInput,
} from '@/lib/units';
import { getActiveVariant, useLayoutStore } from '@/store/useLayoutStore';
import { useUiStore } from '@/store/useUiStore';

const MIN_ROOM_CM = 150;
const MAX_ROOM_CM = 1200;
const MIN_CUT_CM = 50;
const MIN_REMAINING_WALL_CM = 75;

const CORNERS: CornerId[] = ['tl', 'tr', 'bl', 'br'];

function CornerGlyph({ corner, active }: { corner: CornerId; active: boolean }) {
  const cutRect =
    corner === 'tl'
      ? { x: 2, y: 2 }
      : corner === 'tr'
        ? { x: 14, y: 2 }
        : corner === 'bl'
          ? { x: 2, y: 14 }
          : { x: 14, y: 14 };

  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5 shrink-0"
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="20"
        height="20"
        rx="2"
        fill="none"
        stroke={active ? 'var(--accent)' : 'var(--text-muted)'}
        strokeWidth="1.75"
      />
      <rect
        x={cutRect.x}
        y={cutRect.y}
        width="8"
        height="8"
        fill={active ? 'var(--accent)' : 'var(--border-strong)'}
      />
    </svg>
  );
}

export function RoomConfigModal() {
  const project = useLayoutStore((s) => s.project);
  const updateBoundary = useLayoutStore((s) => s.updateBoundary);

  const activeModal = useUiStore((s) => s.activeModal);
  const locale = useUiStore((s) => s.locale);
  const setActiveModal = useUiStore((s) => s.setActiveModal);
  const requestCameraReset = useUiStore((s) => s.requestCameraReset);

  const isOpen = activeModal === 'room-config';
  const tr = getTranslations(locale);
  const activeVariant = useMemo(() => getActiveVariant({ project }), [project]);

  const [shapeType, setShapeType] = useState<'rect' | 'l-shape'>('rect');
  const [widthInput, setWidthInput] = useState('350');
  const [heightInput, setHeightInput] = useState('450');
  const [cutWidthInput, setCutWidthInput] = useState('125');
  const [cutHeightInput, setCutHeightInput] = useState('150');
  const [cutCorner, setCutCorner] = useState<CornerId>('tr');

  // Re-initialize draft values whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    const b = quantizeBoundaryToGrid(activeVariant.boundary, BASE_GRID_CM);
    setShapeType(b.type);
    setWidthInput(String(cmToDisplayValue(b.width, project.unit)));
    setHeightInput(String(cmToDisplayValue(b.height, project.unit)));
    if (b.type === 'l-shape') {
      setCutWidthInput(String(cmToDisplayValue(b.cutWidth, project.unit)));
      setCutHeightInput(String(cmToDisplayValue(b.cutHeight, project.unit)));
      setCutCorner(b.cutCorner);
    } else {
      const maxCutW = Math.max(MIN_CUT_CM, b.width - MIN_REMAINING_WALL_CM);
      const maxCutH = Math.max(MIN_CUT_CM, b.height - MIN_REMAINING_WALL_CM);
      const defaultCutW = quantizeCmToStep(
        Math.min(125, Math.round(b.width / 3)),
        BASE_GRID_CM,
        MIN_CUT_CM,
        maxCutW,
      );
      const defaultCutH = quantizeCmToStep(
        Math.min(150, Math.round(b.height / 3)),
        BASE_GRID_CM,
        MIN_CUT_CM,
        maxCutH,
      );
      setCutWidthInput(String(cmToDisplayValue(defaultCutW, project.unit)));
      setCutHeightInput(String(cmToDisplayValue(defaultCutH, project.unit)));
      setCutCorner('tr');
    }
  }, [isOpen, activeVariant.boundary, project.unit]);

  // Close on Escape while open
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setActiveModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, setActiveModal]);

  const parseFieldCm = (raw: string): number | null => {
    const parsed = parseLengthInput(raw, project.unit);
    if (parsed !== null) return parsed;
    const num = Number(raw);
    if (Number.isFinite(num) && num > 0) {
      return displayValueToCm(num, project.unit);
    }
    return null;
  };

  const parsedWidth = parseFieldCm(widthInput);
  const parsedHeight = parseFieldCm(heightInput);
  const parsedCutWidth = parseFieldCm(cutWidthInput);
  const parsedCutHeight = parseFieldCm(cutHeightInput);

  const validationError = useMemo(() => {
    if (
      parsedWidth === null ||
      parsedHeight === null ||
      parsedWidth < MIN_ROOM_CM ||
      parsedWidth > MAX_ROOM_CM ||
      parsedHeight < MIN_ROOM_CM ||
      parsedHeight > MAX_ROOM_CM
    ) {
      return tr.roomConfig.validationMinSize;
    }

    if (shapeType === 'l-shape') {
      const qW = quantizeCmToStep(
        parsedWidth,
        BASE_GRID_CM,
        MIN_ROOM_CM,
        MAX_ROOM_CM,
      );
      const qH = quantizeCmToStep(
        parsedHeight,
        BASE_GRID_CM,
        MIN_ROOM_CM,
        MAX_ROOM_CM,
      );
      if (
        parsedCutWidth === null ||
        parsedCutHeight === null ||
        parsedCutWidth < MIN_CUT_CM ||
        parsedCutHeight < MIN_CUT_CM ||
        parsedCutWidth > qW - MIN_REMAINING_WALL_CM ||
        parsedCutHeight > qH - MIN_REMAINING_WALL_CM
      ) {
        return tr.roomConfig.validationCutTooLarge;
      }
    }

    return null;
  }, [
    parsedWidth,
    parsedHeight,
    parsedCutWidth,
    parsedCutHeight,
    shapeType,
    tr.roomConfig.validationMinSize,
    tr.roomConfig.validationCutTooLarge,
  ]);

  // Safe quantized 5 cm boundary for live SVG preview and submission
  const previewBoundary: BoundaryShape = useMemo(() => {
    const safeW = quantizeCmToStep(
      parsedWidth ?? activeVariant.boundary.width,
      BASE_GRID_CM,
      MIN_ROOM_CM,
      MAX_ROOM_CM,
    );
    const safeH = quantizeCmToStep(
      parsedHeight ?? activeVariant.boundary.height,
      BASE_GRID_CM,
      MIN_ROOM_CM,
      MAX_ROOM_CM,
    );

    if (shapeType === 'rect') {
      return { type: 'rect', width: safeW, height: safeH };
    }

    const maxCutW = Math.max(MIN_CUT_CM, safeW - MIN_REMAINING_WALL_CM);
    const maxCutH = Math.max(MIN_CUT_CM, safeH - MIN_REMAINING_WALL_CM);
    const safeCutW = quantizeCmToStep(
      parsedCutWidth ?? 125,
      BASE_GRID_CM,
      MIN_CUT_CM,
      maxCutW,
    );
    const safeCutH = quantizeCmToStep(
      parsedCutHeight ?? 150,
      BASE_GRID_CM,
      MIN_CUT_CM,
      maxCutH,
    );

    return quantizeBoundaryToGrid(
      {
        type: 'l-shape',
        width: safeW,
        height: safeH,
        cutWidth: safeCutW,
        cutHeight: safeCutH,
        cutCorner,
      },
      BASE_GRID_CM,
    );
  }, [
    shapeType,
    parsedWidth,
    parsedHeight,
    parsedCutWidth,
    parsedCutHeight,
    cutCorner,
    activeVariant.boundary.width,
    activeVariant.boundary.height,
  ]);

  const previewPolygonPoints = useMemo(() => {
    const pts = getBoundaryPolygon(previewBoundary);
    return pts.map((p) => `${p.x},${p.y}`).join(' ');
  }, [previewBoundary]);

  const previewAreaCm2 = useMemo(
    () => getBoundaryAreaCm2(previewBoundary),
    [previewBoundary],
  );

  const snapRoomInput = (
    raw: string,
    minCm: number,
    maxCm: number,
    fallbackCm: number,
    setter: React.Dispatch<React.SetStateAction<string>>,
  ) => {
    const parsed = parseFieldCm(raw);
    const quantized = quantizeCmToStep(
      parsed ?? fallbackCm,
      BASE_GRID_CM,
      minCm,
      maxCm,
    );
    setter(String(cmToDisplayValue(quantized, project.unit)));
  };

  const svgPad = Math.max(previewBoundary.width, previewBoundary.height) * 0.14;
  const viewBox = `${-svgPad} ${-svgPad} ${previewBoundary.width + svgPad * 2} ${
    previewBoundary.height + svgPad * 2
  }`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validationError) return;
    updateBoundary(previewBoundary);
    requestCameraReset();
    setActiveModal(null);
  };

  const unitSuffix =
    project.unit === 'metric' ? tr.topBar.unitMetric : tr.topBar.unitImperial;
  const isMetric = project.unit === 'metric';
  const maxCutWidthCm = Math.max(
    MIN_CUT_CM,
    previewBoundary.width - MIN_REMAINING_WALL_CM,
  );
  const maxCutHeightCm = Math.max(
    MIN_CUT_CM,
    previewBoundary.height - MIN_REMAINING_WALL_CM,
  );

  return (
    <div
      aria-hidden={!isOpen}
      inert={!isOpen || undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setActiveModal(null);
        }
      }}
      className={`fixed inset-0 z-40 flex items-center justify-center bg-[#121626]/55 p-4 transition-opacity ui-ease ${
        isOpen
          ? 'pointer-events-auto opacity-100'
          : 'pointer-events-none opacity-0'
      }`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="room-config-title"
        className={`flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-[var(--radius-panel)] border border-border-subtle bg-panel shadow-[var(--shadow-modal)] transition-[opacity,transform] ui-ease ${
          isOpen
            ? 'scale-100 opacity-100'
            : 'scale-[var(--popover-scale)] opacity-0'
        }`}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
          <div>
            <h2
              id="room-config-title"
              className="text-[1rem] font-semibold tracking-[-0.015em] text-ink"
            >
              {tr.roomConfig.title}
            </h2>
            <p className="mt-0.5 text-[0.8125rem] text-muted">
              {tr.roomConfig.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveModal(null)}
            aria-label={tr.common.close}
            className="ui-press flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted hover:bg-surface hover:text-ink lg:h-8 lg:w-8"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {/* Shape Connected Segmented Toggle */}
            <div>
              <span className="mb-1.5 block text-[0.8125rem] font-medium text-muted">
                {tr.roomConfig.shapeLabel}
              </span>
              <div
                role="radiogroup"
                aria-label={tr.roomConfig.shapeLabel}
                className="grid grid-cols-2 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-0.5"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={shapeType === 'rect'}
                  onClick={() => setShapeType('rect')}
                  className={`min-h-[44px] rounded-[var(--radius-inner)] text-[0.875rem] font-medium transition-[background-color,color] ui-ease lg:min-h-0 lg:h-9 ${
                    shapeType === 'rect'
                      ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {tr.roomConfig.rectOption}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={shapeType === 'l-shape'}
                  onClick={() => setShapeType('l-shape')}
                  className={`min-h-[44px] rounded-[var(--radius-inner)] text-[0.875rem] font-medium transition-[background-color,color] ui-ease lg:min-h-0 lg:h-9 ${
                    shapeType === 'l-shape'
                      ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {tr.roomConfig.lShapeOption}
                </button>
              </div>
            </div>

            {/* Outer Dimensions */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="room-cfg-width"
                  className="mb-1 block text-[0.8125rem] font-medium text-muted"
                >
                  {tr.roomConfig.widthLabel} ({unitSuffix})
                </label>
                <input
                  id="room-cfg-width"
                  type={isMetric ? 'number' : 'text'}
                  inputMode="decimal"
                  step={isMetric ? BASE_GRID_CM : undefined}
                  min={isMetric ? MIN_ROOM_CM : undefined}
                  max={isMetric ? MAX_ROOM_CM : undefined}
                  value={widthInput}
                  onChange={(e) => setWidthInput(e.target.value)}
                  onBlur={() =>
                    snapRoomInput(
                      widthInput,
                      MIN_ROOM_CM,
                      MAX_ROOM_CM,
                      activeVariant.boundary.width,
                      setWidthInput,
                    )
                  }
                  className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-3 font-mono text-[0.875rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel"
                />
              </div>

              <div>
                <label
                  htmlFor="room-cfg-height"
                  className="mb-1 block text-[0.8125rem] font-medium text-muted"
                >
                  {tr.roomConfig.heightLabel} ({unitSuffix})
                </label>
                <input
                  id="room-cfg-height"
                  type={isMetric ? 'number' : 'text'}
                  inputMode="decimal"
                  step={isMetric ? BASE_GRID_CM : undefined}
                  min={isMetric ? MIN_ROOM_CM : undefined}
                  max={isMetric ? MAX_ROOM_CM : undefined}
                  value={heightInput}
                  onChange={(e) => setHeightInput(e.target.value)}
                  onBlur={() =>
                    snapRoomInput(
                      heightInput,
                      MIN_ROOM_CM,
                      MAX_ROOM_CM,
                      activeVariant.boundary.height,
                      setHeightInput,
                    )
                  }
                  className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-3 font-mono text-[0.875rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel"
                />
              </div>
            </div>

            {/* L-Shape Cutout Options */}
            {shapeType === 'l-shape' && (
              <div className="space-y-3 border-t border-border-subtle pt-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="room-cfg-cut-width"
                      className="mb-1 block text-[0.8125rem] font-medium text-muted"
                    >
                      {tr.roomConfig.cutWidthLabel} ({unitSuffix})
                    </label>
                    <input
                      id="room-cfg-cut-width"
                      type={isMetric ? 'number' : 'text'}
                      inputMode="decimal"
                      step={isMetric ? BASE_GRID_CM : undefined}
                      min={isMetric ? MIN_CUT_CM : undefined}
                      max={isMetric ? maxCutWidthCm : undefined}
                      value={cutWidthInput}
                      onChange={(e) => setCutWidthInput(e.target.value)}
                      onBlur={() =>
                        snapRoomInput(
                          cutWidthInput,
                          MIN_CUT_CM,
                          maxCutWidthCm,
                          125,
                          setCutWidthInput,
                        )
                      }
                      className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-3 font-mono text-[0.875rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="room-cfg-cut-height"
                      className="mb-1 block text-[0.8125rem] font-medium text-muted"
                    >
                      {tr.roomConfig.cutHeightLabel} ({unitSuffix})
                    </label>
                    <input
                      id="room-cfg-cut-height"
                      type={isMetric ? 'number' : 'text'}
                      inputMode="decimal"
                      step={isMetric ? BASE_GRID_CM : undefined}
                      min={isMetric ? MIN_CUT_CM : undefined}
                      max={isMetric ? maxCutHeightCm : undefined}
                      value={cutHeightInput}
                      onChange={(e) => setCutHeightInput(e.target.value)}
                      onBlur={() =>
                        snapRoomInput(
                          cutHeightInput,
                          MIN_CUT_CM,
                          maxCutHeightCm,
                          150,
                          setCutHeightInput,
                        )
                      }
                      className="h-9 w-full rounded-[var(--radius-control)] border border-border-subtle bg-surface px-3 font-mono text-[0.875rem] tabular-nums text-ink transition-[background-color,border-color] ui-ease focus:border-border-strong focus:bg-panel"
                    />
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-[0.8125rem] font-medium text-muted">
                    {tr.roomConfig.cutCornerLabel}
                  </span>
                  <div
                    role="radiogroup"
                    aria-label={tr.roomConfig.cutCornerLabel}
                    className="grid grid-cols-2 gap-1 rounded-[var(--radius-control)] border border-border-subtle bg-surface p-1"
                  >
                    {CORNERS.map((corner) => {
                      const active = cutCorner === corner;
                      return (
                        <button
                          key={corner}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setCutCorner(corner)}
                          className={`flex min-h-[44px] items-center gap-2 rounded-[var(--radius-inner)] px-2.5 py-2 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease lg:min-h-0 ${
                            active
                              ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                              : 'text-muted hover:text-ink'
                          }`}
                        >
                          <CornerGlyph corner={corner} active={active} />
                          <span>{tr.roomConfig.cornerNames[corner]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Live Mini SVG Blueprint Preview with legible 25 cm visual grid squares */}
            <div className="flex items-center justify-between gap-4 rounded-[var(--radius-control)] bg-canvas px-4 py-3">
              <svg
                viewBox={viewBox}
                className="h-28 w-36 shrink-0"
                aria-hidden="true"
              >
                <defs>
                  <pattern
                    id="room-config-tile-grid"
                    width={GRID_CELL_CM}
                    height={GRID_CELL_CM}
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d={`M ${GRID_CELL_CM} 0 L 0 0 0 ${GRID_CELL_CM}`}
                      fill="none"
                      stroke="var(--canvas-grid-major)"
                      strokeWidth={Math.max(previewBoundary.width, previewBoundary.height) * 0.005}
                    />
                  </pattern>
                </defs>
                <polygon
                  points={previewPolygonPoints}
                  fill="var(--canvas-floor)"
                />
                <polygon
                  points={previewPolygonPoints}
                  fill="url(#room-config-tile-grid)"
                  stroke="var(--canvas-wall)"
                  strokeWidth={Math.max(previewBoundary.width, previewBoundary.height) * 0.024}
                  strokeLinejoin="miter"
                />
              </svg>

              <div className="min-w-0 flex-1 space-y-1 text-right">
                <p className="text-[0.8125rem] text-muted">
                  {tr.roomConfig.previewAreaLabel}
                </p>
                <p className="font-mono text-[1rem] font-semibold tabular-nums text-ink">
                  {formatArea(previewAreaCm2, project.unit)}
                </p>
                <p className="font-mono text-[0.8125rem] font-medium tabular-nums text-accent">
                  {formatDimensions(
                    previewBoundary.width,
                    previewBoundary.height,
                    project.unit,
                  )}
                </p>
              </div>
            </div>

            {validationError && (
              <p
                role="alert"
                className="text-[0.8125rem] font-medium text-status-error-text"
              >
                {validationError}
              </p>
            )}
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-border-subtle px-5 py-3.5">
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="ui-press min-h-[44px] rounded-[var(--radius-control)] border border-border-subtle bg-panel px-3.5 text-[0.875rem] font-medium text-muted hover:bg-surface hover:text-ink lg:min-h-0 lg:h-9"
            >
              {tr.common.cancel}
            </button>
            <button
              type="submit"
              disabled={Boolean(validationError)}
              className="ui-press min-h-[44px] rounded-[var(--radius-control)] bg-accent-solid px-4 text-[0.875rem] font-semibold text-accent-fg hover:bg-accent-solid-hover disabled:cursor-not-allowed disabled:opacity-45 lg:min-h-0 lg:h-9"
            >
              {tr.roomConfig.applyButton}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
