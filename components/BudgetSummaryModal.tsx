'use client';

import { useEffect, useMemo } from 'react';
import { Copy, ExternalLink, FileSpreadsheet, X } from 'lucide-react';
import type { Currency } from '@/lib/geometry/types';
import { getTranslations } from '@/lib/i18n';
import { sanitizeProductUrl } from '@/lib/share';
import { formatDimensions, formatPrice } from '@/lib/units';
import { getActiveVariant, useLayoutStore } from '@/store/useLayoutStore';
import { useUiStore } from '@/store/useUiStore';

interface GroupedBudgetRow {
  key: string;
  label: string;
  width: number;
  depth: number;
  qty: number;
  unitPrice?: number;
  subtotal?: number;
  link?: string;
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function BudgetSummaryModal() {
  const project = useLayoutStore((s) => s.project);
  const setCurrency = useLayoutStore((s) => s.setCurrency);

  const activeModal = useUiStore((s) => s.activeModal);
  const locale = useUiStore((s) => s.locale);
  const setActiveModal = useUiStore((s) => s.setActiveModal);
  const showToast = useUiStore((s) => s.showToast);

  const isOpen = activeModal === 'budget';
  const tr = getTranslations(locale);
  const activeVariant = useMemo(() => getActiveVariant({ project }), [project]);
  const currency: Currency = project.currency ?? 'VND';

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

  const { rows, totalCost, pricedItemCount, totalItemCount } = useMemo(() => {
    const map = new Map<string, GroupedBudgetRow>();
    let total = 0;
    let pricedCount = 0;

    for (const item of activeVariant.items) {
      const safeLink = sanitizeProductUrl(item.link);
      const priceKey = item.price !== undefined ? String(item.price) : 'none';
      const key = `${item.label.trim().toLowerCase()}|${item.width}|${item.depth}|${priceKey}|${safeLink ?? ''}`;

      const existing = map.get(key);
      if (existing) {
        existing.qty += 1;
        if (existing.unitPrice !== undefined) {
          existing.subtotal = existing.unitPrice * existing.qty;
        }
      } else {
        map.set(key, {
          key,
          label: item.label,
          width: item.width,
          depth: item.depth,
          qty: 1,
          ...(item.price !== undefined
            ? { unitPrice: item.price, subtotal: item.price }
            : {}),
          ...(safeLink ? { link: safeLink } : {}),
        });
      }

      if (item.price !== undefined) {
        total += item.price;
        pricedCount += 1;
      }
    }

    return {
      rows: Array.from(map.values()),
      totalCost: total,
      pricedItemCount: pricedCount,
      totalItemCount: activeVariant.items.length,
    };
  }, [activeVariant.items]);

  const handleCopyMarkdown = async () => {
    const header = [
      `# ${project.name} (${activeVariant.label})`,
      '',
      `| ${tr.budget.colItem} | ${tr.budget.colSize} | ${tr.budget.colQty} | ${tr.budget.colUnitPrice} | ${tr.budget.colSubtotal} | ${tr.budget.colLink} |`,
      '| :--- | :--- | ---: | ---: | ---: | :--- |',
    ];

    const body = rows.map((row) => {
      const size = formatDimensions(row.width, row.depth, project.unit);
      const unitStr =
        row.unitPrice !== undefined
          ? formatPrice(row.unitPrice, currency, locale)
          : tr.budget.unpriced;
      const subStr =
        row.subtotal !== undefined
          ? formatPrice(row.subtotal, currency, locale)
          : tr.budget.unpriced;
      const linkStr = row.link ? `[${tr.budget.visitLink}](${row.link})` : '-';
      return `| ${row.label.replace(/\|/g, '\\|')} | ${size} | ${row.qty} | ${unitStr} | ${subStr} | ${linkStr} |`;
    });

    const footer = [
      '',
      `**${tr.budget.totalLabel}:** ${formatPrice(totalCost, currency, locale)}`,
    ];

    try {
      await navigator.clipboard.writeText([...header, ...body, ...footer].join('\n'));
      showToast(tr.toasts.markdownCopied, 'success');
    } catch {
      showToast(tr.toasts.copyFailed, 'error');
    }
  };

  const handleCopyCsv = async () => {
    const header = [
      tr.budget.colItem,
      tr.budget.colSize,
      tr.budget.colQty,
      tr.budget.colUnitPrice,
      tr.budget.colSubtotal,
      tr.budget.colLink,
    ]
      .map(escapeCsvCell)
      .join(',');

    const body = rows.map((row) => {
      const size = formatDimensions(row.width, row.depth, project.unit);
      const unitStr =
        row.unitPrice !== undefined
          ? formatPrice(row.unitPrice, currency, locale)
          : '';
      const subStr =
        row.subtotal !== undefined
          ? formatPrice(row.subtotal, currency, locale)
          : '';
      return [
        row.label,
        size,
        String(row.qty),
        unitStr,
        subStr,
        row.link ?? '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const totalRow = [
      tr.budget.totalLabel,
      '',
      String(totalItemCount),
      '',
      formatPrice(totalCost, currency, locale),
      '',
    ]
      .map(escapeCsvCell)
      .join(',');

    try {
      await navigator.clipboard.writeText([header, ...body, totalRow].join('\n'));
      showToast(tr.toasts.csvCopied, 'success');
    } catch {
      showToast(tr.toasts.copyFailed, 'error');
    }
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
        aria-labelledby="budget-modal-title"
        className={`flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--radius-panel)] border border-border-subtle bg-panel shadow-[var(--shadow-modal)] transition-[opacity,transform] ui-ease ${
          isOpen
            ? 'scale-100 opacity-100'
            : 'scale-[var(--popover-scale)] opacity-0'
        }`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
          <div>
            <h2
              id="budget-modal-title"
              className="text-[1rem] font-semibold tracking-[-0.015em] text-ink"
            >
              {tr.budget.title}
            </h2>
            <p className="mt-0.5 text-[0.8125rem] text-muted">
              {activeVariant.label} · {tr.budget.subtitle}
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

        {/* Currency Switcher Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-canvas px-5 py-3">
          <div className="min-w-0">
            <p className="text-[0.8125rem] font-medium text-ink">
              {tr.budget.currencyLabel}
            </p>
            <p className="text-[0.8125rem] text-muted">
              {tr.budget.currencyNote}
            </p>
          </div>

          <div
            role="radiogroup"
            aria-label={tr.budget.currencyLabel}
            className="flex shrink-0 items-center rounded-[var(--radius-control)] border border-border-subtle bg-surface p-0.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={currency === 'VND'}
              onClick={() => setCurrency('VND')}
              className={`min-h-[44px] rounded-[var(--radius-inner)] px-3 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease lg:min-h-0 lg:h-8 ${
                currency === 'VND'
                  ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                  : 'text-muted hover:text-ink'
              }`}
            >
              VND ₫
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={currency === 'USD'}
              onClick={() => setCurrency('USD')}
              className={`min-h-[44px] rounded-[var(--radius-inner)] px-3 text-[0.8125rem] font-medium transition-[background-color,color] ui-ease lg:min-h-0 lg:h-8 ${
                currency === 'USD'
                  ? 'bg-panel text-ink shadow-[var(--shadow-sm)]'
                  : 'text-muted hover:text-ink'
              }`}
            >
              USD $
            </button>
          </div>
        </div>

        {/* Table Body or Empty State */}
        <div className="min-h-0 flex-1 overflow-auto px-5 py-4">
          {rows.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <p className="text-[1rem] font-semibold text-ink">
                {tr.budget.emptyTitle}
              </p>
              <p className="mt-1.5 max-w-sm text-[0.875rem] text-muted">
                {tr.budget.emptyDescription}
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[520px] border-collapse text-left">
              <thead>
                <tr className="border-b border-border-subtle text-[0.8125rem] font-medium text-muted">
                  <th className="pb-2.5 pr-3 font-medium">{tr.budget.colItem}</th>
                  <th className="pb-2.5 pr-3 font-medium">{tr.budget.colSize}</th>
                  <th className="pb-2.5 pr-3 text-right font-medium">
                    {tr.budget.colQty}
                  </th>
                  <th className="pb-2.5 pr-3 text-right font-medium">
                    {tr.budget.colUnitPrice}
                  </th>
                  <th className="pb-2.5 pr-3 text-right font-medium">
                    {tr.budget.colSubtotal}
                  </th>
                  <th className="pb-2.5 text-right font-medium">
                    {tr.budget.colLink}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-[0.875rem]">
                {rows.map((row) => (
                  <tr key={row.key}>
                    <td className="py-2.5 pr-3 font-medium text-ink">
                      {row.label}
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-[0.8125rem] tabular-nums text-muted">
                      {formatDimensions(row.width, row.depth, project.unit)}
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-3 text-right font-mono tabular-nums text-ink">
                      {row.qty}
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-3 text-right font-mono tabular-nums text-muted">
                      {row.unitPrice !== undefined
                        ? formatPrice(row.unitPrice, currency, locale)
                        : tr.budget.unpriced}
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-3 text-right font-mono font-medium tabular-nums text-ink">
                      {row.subtotal !== undefined
                        ? formatPrice(row.subtotal, currency, locale)
                        : tr.budget.unpriced}
                    </td>
                    <td className="whitespace-nowrap py-2.5 text-right">
                      {row.link ? (
                        <a
                          href={row.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[0.8125rem] font-medium text-accent hover:underline"
                        >
                          <span>{tr.budget.visitLink}</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="text-[0.8125rem] text-muted">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer: Total + Copy Markdown / CSV */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle px-5 py-3.5">
          <div>
            <p className="text-[0.8125rem] text-muted">
              {tr.budget.totalLabel} ({tr.budget.pricedSummary}:{' '}
              <span className="font-mono tabular-nums">
                {pricedItemCount}/{totalItemCount}
              </span>
              )
            </p>
            <p className="font-mono text-[1rem] font-semibold tabular-nums text-ink">
              {formatPrice(totalCost, currency, locale)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={handleCopyMarkdown}
              className="ui-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-3 text-[0.8125rem] font-medium text-ink hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-45 lg:min-h-0 lg:h-9"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr.budget.copyMarkdown}</span>
            </button>

            <button
              type="button"
              disabled={rows.length === 0}
              onClick={handleCopyCsv}
              className="ui-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-3 text-[0.8125rem] font-medium text-ink hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-45 lg:min-h-0 lg:h-9"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr.budget.copyCsv}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
