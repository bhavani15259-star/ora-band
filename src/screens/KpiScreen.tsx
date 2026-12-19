import React, { useMemo } from 'react';
import { CreditNote, DateRangeFilter, Order, Product } from '../types';
import { computeAnalytics } from '../utils/analytics';
import { downloadCsv, formatINR } from '../utils/format';
import { AnalyticsCards } from '../components/AnalyticsCards';
import { Icon } from '../components/Icon';

interface KpiScreenProps {
  orders: Order[];
  creditNotes: CreditNote[];
  products: Product[];
  gstRate: number;
  dateRange: DateRangeFilter;
  onChangeDateRange: (range: DateRangeFilter) => void;
}

const DATE_OPTIONS: { value: DateRangeFilter; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'all', label: 'All' },
];

export const KpiScreen: React.FC<KpiScreenProps> = ({
  orders,
  creditNotes,
  products,
  gstRate,
  dateRange,
  onChangeDateRange,
}) => {
  const analytics = useMemo(
    () => computeAnalytics(orders, creditNotes, products, dateRange, gstRate),
    [orders, creditNotes, products, dateRange, gstRate]
  );

  const summaryRows = [
    ['Net Revenue (INR)', Math.round(analytics.netRevenue)],
    ['Orders Count', analytics.ordersCount],
    ['Average Order Value (INR)', Math.round(analytics.aov)],
    ['Gross Margin % (ex-GST)', analytics.grossMarginPct !== null ? `${analytics.grossMarginPct.toFixed(1)}%` : '—'],
    ['Outstanding Payments (INR)', Math.round(analytics.outstandingPayments)],
    ['Low-Stock Items', analytics.lowStockCount],
    ['Out-of-Stock Items', analytics.outCount],
  ];

  const categoryRows = analytics.categoryRevenue.map((c) => [c.category, Math.round(c.revenue), `${c.sharePct}%`]);
  const splitRows = [
    ['Business (B2B)', analytics.businessOrders, Math.round(analytics.businessRevenue)],
    ['Retail (B2C)', analytics.retailOrders, Math.round(analytics.retailRevenue)],
  ];
  const healthRows = [
    ['Healthy (> 8 units)', analytics.healthyCount],
    ['Low Stock (1–8 units)', analytics.lowStockCount],
    ['Out of Stock (0 units)', analytics.outCount],
    ['Total Active SKUs', analytics.totalSkus],
  ];
  const productRows = analytics.topProducts.map((p) => [p.productId, p.name, p.units, Math.round(p.revenue)]);
  const returnRows = analytics.returnsByReason.map((r) => [r.reason, r.count, `${r.pct.toFixed(1)}%`, Math.round(r.creditTotal)]);

  const handleExportAll = () => {
    const combined: (string | number | boolean)[][] = [
      ['--- SUMMARY KPIs ---', '', '', ''],
      ['Metric', 'Value', '', ''],
      ...summaryRows.map((r) => [r[0], r[1], '', '']),
      ['', '', '', ''],
      ['--- REVENUE BY CATEGORY ---', '', '', ''],
      ['Category', 'Revenue (INR)', 'Relative Share', ''],
      ...categoryRows.map((r) => [r[0], r[1], r[2], '']),
      ['', '', '', ''],
      ['--- RETAIL VS BUSINESS SPLIT ---', '', '', ''],
      ['Segment', 'Orders', 'Revenue (INR)', ''],
      ...splitRows.map((r) => [r[0], r[1], r[2], '']),
      ['', '', '', ''],
      ['--- INVENTORY HEALTH ---', '', '', ''],
      ['Bucket', 'SKU Count', '', ''],
      ...healthRows.map((r) => [r[0], r[1], '', '']),
      ['', '', '', ''],
      ['--- TOP PRODUCTS ---', '', '', ''],
      ['Product ID', 'Product Name', 'Units Sold', 'Revenue (INR)'],
      ...productRows,
      ['', '', '', ''],
      ['--- RETURNS BY REASON ---', '', '', ''],
      ['Reason', 'Count', 'Share %', 'Credit Total (INR)'],
      ...returnRows,
    ];
    downloadCsv(`ora-band-kpi-all-${dateRange}.csv`, ['Section / Col 1', 'Col 2', 'Col 3', 'Col 4'], combined);
  };

  return (
    <div className="flex flex-col gap-section min-w-0">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 min-w-0">
        <div className="min-w-0">
          <h1 className="font-headline text-headline-lg text-on-surface">KPI Reports</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Structured performance tables and downloadable CSV exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Date range filter"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-surface-container-low border border-outline-variant"
          >
            {DATE_OPTIONS.map((opt) => {
              const active = dateRange === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onChangeDateRange(opt.value)}
                  aria-pressed={active}
                  className={`min-h-[36px] px-3 py-1 rounded font-label text-label-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-lowest'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleExportAll}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-dark font-label text-label-md transition-colors whitespace-nowrap"
          >
            <Icon name="download" className="text-[18px]" />
            <span>Export All CSV</span>
          </button>
        </div>
      </div>

      {/* Matching Visual Analytics Cards */}
      <AnalyticsCards analytics={analytics} />

      {/* 1. Summary KPIs */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-3 min-w-0">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-headline text-title-md text-on-surface">1. Summary KPIs</h2>
          <button
            type="button"
            onClick={() =>
              downloadCsv(`ora-band-summary-kpis-${dateRange}.csv`, ['Metric', 'Value'], summaryRows)
            }
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low font-label text-label-md text-on-surface whitespace-nowrap"
          >
            <Icon name="download" className="text-[16px]" />
            <span>CSV</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 md:hidden">
          {summaryRows.map(([metric, val]) => (
            <div
              key={String(metric)}
              className="rounded-lg bg-surface-container-low border border-outline-variant p-3 flex items-center justify-between gap-2"
            >
              <span className="font-body text-body-sm text-on-surface-variant">{metric}</span>
              <span className="font-label text-label-lg text-on-surface tabular-nums">
                {String(metric).includes('(INR)') ? formatINR(Number(val)) : val}
              </span>
            </div>
          ))}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant text-on-surface-variant">
                <th className="py-2.5 pr-4 font-label text-label-sm uppercase tracking-wider">Metric</th>
                <th className="py-2.5 pl-4 font-label text-label-sm uppercase tracking-wider text-right">Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {summaryRows.map(([metric, val]) => (
                <tr key={String(metric)}>
                  <td className="py-2.5 pr-4 font-body text-body-md text-on-surface">{metric}</td>
                  <td className="py-2.5 pl-4 font-label text-label-md text-on-surface text-right tabular-nums">
                    {String(metric).includes('(INR)') ? formatINR(Number(val)) : val}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Revenue by Category & 3. Retail vs Business Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
        <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-3 min-w-0">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-headline text-title-md text-on-surface">2. Revenue by Category</h2>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `ora-band-revenue-by-category-${dateRange}.csv`,
                  ['Category', 'Revenue (INR)', 'Relative Share'],
                  categoryRows
                )
              }
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low font-label text-label-md text-on-surface whitespace-nowrap"
            >
              <Icon name="download" className="text-[16px]" />
              <span>CSV</span>
            </button>
          </div>
          {analytics.categoryRevenue.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-variant py-3">No sales in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant text-on-surface-variant">
                    <th className="py-2 pr-3 font-label text-label-sm uppercase tracking-wider">Category</th>
                    <th className="py-2 pl-3 font-label text-label-sm uppercase tracking-wider text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {analytics.categoryRevenue.map((row) => (
                    <tr key={row.category}>
                      <td className="py-2.5 pr-3 font-body text-body-md text-on-surface">{row.category}</td>
                      <td className="py-2.5 pl-3 font-label text-label-md text-on-surface text-right tabular-nums">
                        {formatINR(row.revenue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-3 min-w-0">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-headline text-title-md text-on-surface">3. Retail vs Business Split</h2>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `ora-band-segment-split-${dateRange}.csv`,
                  ['Segment', 'Orders', 'Revenue (INR)'],
                  splitRows
                )
              }
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low font-label text-label-md text-on-surface whitespace-nowrap"
            >
              <Icon name="download" className="text-[16px]" />
              <span>CSV</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-outline-variant text-on-surface-variant">
                  <th className="py-2 pr-3 font-label text-label-sm uppercase tracking-wider">Segment</th>
                  <th className="py-2 px-3 font-label text-label-sm uppercase tracking-wider text-right">Orders</th>
                  <th className="py-2 pl-3 font-label text-label-sm uppercase tracking-wider text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {splitRows.map(([seg, count, rev]) => (
                  <tr key={String(seg)}>
                    <td className="py-2.5 pr-3 font-body text-body-md text-on-surface">{seg}</td>
                    <td className="py-2.5 px-3 font-body text-body-md text-on-surface text-right tabular-nums">{count}</td>
                    <td className="py-2.5 pl-3 font-label text-label-md text-on-surface text-right tabular-nums">
                      {formatINR(Number(rev))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* 4. Inventory Health & 5. Top Products */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
        <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-3 min-w-0">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-headline text-title-md text-on-surface">4. Inventory Health</h2>
            <button
              type="button"
              onClick={() =>
                downloadCsv(`ora-band-inventory-health.csv`, ['Bucket', 'SKU Count'], healthRows)
              }
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low font-label text-label-md text-on-surface whitespace-nowrap"
            >
              <Icon name="download" className="text-[16px]" />
              <span>CSV</span>
            </button>
          </div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant text-on-surface-variant">
                <th className="py-2 pr-3 font-label text-label-sm uppercase tracking-wider">Bucket</th>
                <th className="py-2 pl-3 font-label text-label-sm uppercase tracking-wider text-right">SKUs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {healthRows.map(([label, count]) => (
                <tr key={String(label)}>
                  <td className="py-2.5 pr-3 font-body text-body-md text-on-surface">{label}</td>
                  <td className="py-2.5 pl-3 font-label text-label-md text-on-surface text-right tabular-nums">{count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-3 min-w-0">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-headline text-title-md text-on-surface">5. Top Products</h2>
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  `ora-band-top-products-${dateRange}.csv`,
                  ['Product ID', 'Product Name', 'Units Sold', 'Revenue (INR)'],
                  productRows
                )
              }
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low font-label text-label-md text-on-surface whitespace-nowrap"
            >
              <Icon name="download" className="text-[16px]" />
              <span>CSV</span>
            </button>
          </div>
          {analytics.topProducts.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-variant py-3">No product sales in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant text-on-surface-variant">
                    <th className="py-2 pr-3 font-label text-label-sm uppercase tracking-wider">Product</th>
                    <th className="py-2 px-3 font-label text-label-sm uppercase tracking-wider text-right">Units</th>
                    <th className="py-2 pl-3 font-label text-label-sm uppercase tracking-wider text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {analytics.topProducts.map((p) => (
                    <tr key={p.productId}>
                      <td className="py-2.5 pr-3 font-body text-body-md text-on-surface">{p.name}</td>
                      <td className="py-2.5 px-3 font-body text-body-md text-on-surface text-right tabular-nums">{p.units}</td>
                      <td className="py-2.5 pl-3 font-label text-label-md text-on-surface text-right tabular-nums">{formatINR(p.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* 6. Returns by Reason */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-3 min-w-0">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-headline text-title-md text-on-surface">6. Returns by Reason</h2>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `ora-band-returns-by-reason-${dateRange}.csv`,
                ['Reason', 'Count', 'Share %', 'Credit Total (INR)'],
                returnRows
              )
            }
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low font-label text-label-md text-on-surface whitespace-nowrap"
          >
            <Icon name="download" className="text-[16px]" />
            <span>CSV</span>
          </button>
        </div>

        <div className="flex flex-col gap-2 md:hidden">
          {analytics.returnsByReason.map((row) => (
            <div
              key={row.reason}
              className="rounded-lg bg-surface-container-low border border-outline-variant p-3 flex items-center justify-between gap-3"
            >
              <div>
                <p className="font-label text-label-md text-on-surface">{row.reason}</p>
                <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                  {row.count} returns · {row.pct.toFixed(1)}%
                </p>
              </div>
              <span className="font-label text-label-md text-on-surface tabular-nums">
                {formatINR(row.creditTotal)}
              </span>
            </div>
          ))}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant text-on-surface-variant">
                <th className="py-2 pr-3 font-label text-label-sm uppercase tracking-wider">Reason</th>
                <th className="py-2 px-3 font-label text-label-sm uppercase tracking-wider text-right">Count</th>
                <th className="py-2 px-3 font-label text-label-sm uppercase tracking-wider text-right">Share %</th>
                <th className="py-2 pl-3 font-label text-label-sm uppercase tracking-wider text-right">Credit Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {analytics.returnsByReason.map((row) => (
                <tr key={row.reason}>
                  <td className="py-2.5 pr-3 font-body text-body-md text-on-surface">{row.reason}</td>
                  <td className="py-2.5 px-3 font-body text-body-md text-on-surface text-right tabular-nums">{row.count}</td>
                  <td className="py-2.5 px-3 font-body text-body-md text-on-surface text-right tabular-nums">{row.pct.toFixed(1)}%</td>
                  <td className="py-2.5 pl-3 font-label text-label-md text-on-surface text-right tabular-nums">{formatINR(row.creditTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
