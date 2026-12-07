'use client';

import { useEffect, useMemo } from 'react';
import { Moon, Sun, Sunset, X } from 'lucide-react';
import {
  DEFAULT_ROOM_STYLE,
  FLOOR_FINISHES,
  WALL_FINISHES,
} from '@/lib/catalog';
import {
  getBoundaryAreaCm2,
  getBoundaryPolygon,
  getOpeningGeometry,
} from '@/lib/geometry';
import type { LayoutVariant } from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import {
  ROOM_TEMPLATES,
  createProjectFromTemplate,
} from '@/lib/templates';
import { formatArea, formatWallLength } from '@/lib/units';
import { useLayoutStore } from '@/store/useLayoutStore';
import { useUiStore } from '@/store/useUiStore';

function TemplateMiniPlan({ variant }: { variant: LayoutVariant }) {
  const { boundary, items, openings } = variant;
  const polyPoints = getBoundaryPolygon(boundary)
    .map((p) => `${p.x},${p.y}`)
    .join(' ');
  const maxDim = Math.max(boundary.width, boundary.height);
  const pad = maxDim * 0.1;
  const viewBox = `${-pad} ${-pad} ${boundary.width + pad * 2} ${
    boundary.height + pad * 2
  }`;

  const floorHex =
    FLOOR_FINISHES.find(
      (f) => f.id === (variant.roomStyle?.floorFinish ?? DEFAULT_ROOM_STYLE.floorFinish),
    )?.previewHex ?? 'var(--canvas-floor)';

  return (
    <svg viewBox={viewBox} className="h-36 w-full" aria-hidden="true">
      {/* Floor outline tinted with template floor finish */}
      <polygon
        points={polyPoints}
        fill={floorHex}
        fillOpacity={0.38}
        stroke="var(--canvas-wall)"
        strokeWidth={maxDim * 0.018}
        strokeLinejoin="miter"
      />

      {/* Furniture silhouettes */}
      {items.map((item) => {
        const cx = item.x + item.width / 2;
        const cy = item.y + item.depth / 2;
        return (
          <rect
            key={item.id}
            x={item.x}
            y={item.y}
            width={item.width}
            height={item.depth}
            rx={3}
            fill={item.color}
            fillOpacity={item.nonBlocking ? 0.5 : 0.94}
            stroke="var(--item-stroke)"
            strokeWidth={maxDim * 0.006}
            transform={
              item.rotation !== 0
                ? `rotate(${item.rotation} ${cx} ${cy})`
                : undefined
            }
          />
        );
      })}

      {/* Wall openings */}
      {openings.map((opening) => {
        const geom = getOpeningGeometry(opening, boundary);
        if (!geom) return null;
        return (
          <g key={opening.id}>
            <line
              x1={geom.start.x}
              y1={geom.start.y}
              x2={geom.end.x}
              y2={geom.end.y}
              stroke={
                opening.kind === 'window'
                  ? 'var(--accent)'
                  : opening.kind === 'door'
                    ? 'var(--canvas-floor)'
                    : 'var(--text-muted)'
              }
              strokeWidth={maxDim * 0.022}
            />
            {geom.doorArc && (
              <path
                d={geom.doorArc.arcPath}
                fill="none"
                stroke="var(--text-muted)"
                strokeWidth={maxDim * 0.008}
                strokeDasharray={`${maxDim * 0.02} ${maxDim * 0.016}`}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function TemplatePickerModal() {
  const unit = useLayoutStore((s) => s.project.unit);
  const loadProject = useLayoutStore((s) => s.loadProject);

  const activeModal = useUiStore((s) => s.activeModal);
  const locale = useUiStore((s) => s.locale);
  const setActiveModal = useUiStore((s) => s.setActiveModal);
  const clearSelection = useUiStore((s) => s.clearSelection);
  const requestCameraReset = useUiStore((s) => s.requestCameraReset);
  const showToast = useUiStore((s) => s.showToast);

  const isOpen = activeModal === 'templates';
  const tr = getTranslations(locale);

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

  const previewItems = useMemo(
    () =>
      ROOM_TEMPLATES.map((template) => {
        const sampleProject = template.createProject(locale);
        const firstVariant = sampleProject.variants[0];
        const style = firstVariant?.roomStyle ?? DEFAULT_ROOM_STYLE;
        const floorFinish = FLOOR_FINISHES.find(
          (f) => f.id === style.floorFinish,
        );
        const wallFinish = WALL_FINISHES.find((w) => w.id === style.wallFinish);

        return {
          template,
          variant: firstVariant,
          areaCm2: getBoundaryAreaCm2(template.boundary),
          lightingMood: style.lightingMood,
          floorHex: floorFinish?.previewHex ?? '#D8B384',
          wallHex: wallFinish?.previewHex ?? '#F7F1E5',
          floorLabel: floorFinish?.name[locale] ?? '',
          wallLabel: wallFinish?.name[locale] ?? '',
        };
      }),
    [locale],
  );

  const handleSelectTemplate = (templateId: string) => {
    const nextProject = createProjectFromTemplate(templateId, locale);
    loadProject(nextProject, { resetHistory: true, markHydrated: true });
    clearSelection();
    requestCameraReset();
    setActiveModal(null);
    showToast(tr.toasts.templateLoaded, 'success');
  };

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
        aria-labelledby="templates-modal-title"
        className={`flex max-h-[88dvh] w-full max-w-3xl flex-col overflow-hidden rounded-[var(--radius-panel)] border border-border-subtle bg-panel shadow-[var(--shadow-modal)] transition-[opacity,transform] ui-ease ${
          isOpen
            ? 'scale-100 opacity-100'
            : 'scale-[var(--popover-scale)] opacity-0'
        }`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
          <div>
            <h2
              id="templates-modal-title"
              className="text-[1rem] font-semibold tracking-[-0.015em] text-ink"
            >
              {tr.templates.title}
            </h2>
            <p className="mt-0.5 text-[0.8125rem] text-muted">
              {tr.templates.subtitle}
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

        {/* Template Grid */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {previewItems.map(
              ({
                template,
                variant,
                areaCm2,
                lightingMood,
                floorHex,
                wallHex,
                floorLabel,
                wallLabel,
              }) => {
                const MoodIcon =
                  lightingMood === 'morning'
                    ? Sun
                    : lightingMood === 'afternoon'
                      ? Sunset
                      : Moon;

                return (
                  <div
                    key={template.id}
                    className="flex flex-col overflow-hidden rounded-[var(--radius-panel)] border border-border-subtle bg-panel transition-[border-color] ui-ease hover:border-border-strong"
                  >
                    <div className="flex items-center justify-center border-b border-border-subtle bg-canvas p-3">
                      {variant && <TemplateMiniPlan variant={variant} />}
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <h3 className="text-[1rem] font-semibold tracking-[-0.015em] text-ink">
                        {template.name[locale]}
                      </h3>

                      <p className="mt-1 font-mono text-[0.8125rem] tabular-nums text-muted">
                        {formatWallLength(template.boundary.width, unit)} ×{' '}
                        {formatWallLength(template.boundary.height, unit)} ·{' '}
                        {formatArea(areaCm2, unit)}
                      </p>

                      {/* Default Lighting Mood & Cozy Finish Palette */}
                      <div className="mt-2 flex items-center justify-between gap-2 text-[0.8125rem] text-muted">
                        <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                          <MoodIcon
                            className="h-3.5 w-3.5 shrink-0 text-accent"
                            aria-hidden="true"
                          />
                          <span>{tr.scene3d.lightingMoods[lightingMood]}</span>
                        </span>
                        <span
                          className="inline-flex items-center gap-1"
                          title={`${floorLabel} / ${wallLabel}`}
                        >
                          <span
                            aria-hidden="true"
                            className="h-3.5 w-3.5 rounded-[4px] border border-border-strong"
                            style={{ backgroundColor: floorHex }}
                          />
                          <span
                            aria-hidden="true"
                            className="h-3.5 w-3.5 rounded-[4px] border border-border-strong"
                            style={{ backgroundColor: wallHex }}
                          />
                        </span>
                      </div>

                      <p className="mt-2 flex-1 text-[0.8125rem] leading-relaxed text-muted">
                        {template.description[locale]}
                      </p>

                      <p className="mt-3 text-[0.8125rem] tabular-nums text-muted">
                        {template.variantCount} {tr.common.variants} ·{' '}
                        {template.itemCount} {tr.common.items}
                      </p>

                      <button
                        type="button"
                        onClick={() => handleSelectTemplate(template.id)}
                        className="ui-press mt-3 min-h-[44px] w-full rounded-[var(--radius-control)] border border-border-strong bg-surface text-[0.875rem] font-medium text-ink hover:border-accent hover:bg-accent-soft hover:text-accent lg:min-h-0 lg:h-9"
                      >
                        {tr.templates.useTemplate}
                      </button>
                    </div>
                  </div>
                );
              },
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-border-subtle px-5 py-3">
          <p className="text-[0.8125rem] text-muted">
            {tr.templates.replaceNotice}
          </p>
        </div>
      </div>
    </div>
  );
}
