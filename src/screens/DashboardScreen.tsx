import React, { useMemo } from 'react';
import {
  CreditNote,
  DateRangeFilter,
  Order,
  Product,
} from '../types';
import { computeAnalytics } from '../utils/analytics';
import { formatINR } from '../utils/format';
import { AnalyticsCards } from '../components/AnalyticsCards';
import { Icon } from '../components/Icon';

interface DashboardScreenProps {
  orders: Order[];
  creditNotes: CreditNote[];
  products: Product[];
  gstRate: number;
  dateRange: DateRangeFilter;
  onChangeDateRange: (range: DateRangeFilter) => void;
  onNavigate: (path: string) => void;
  pendingApprovalsCount: number;
}

const DATE_OPTIONS: { value: DateRangeFilter; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'all', label: 'All' },
];

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  orders,
  creditNotes,
  products,
  gstRate,
  dateRange,
  onChangeDateRange,
  onNavigate,
  pendingApprovalsCount,
}) => {
  const analytics = useMemo(
    () => computeAnalytics(orders, creditNotes, products, dateRange, gstRate),
    [orders, creditNotes, products, dateRange, gstRate]
  );

  const totalSplitRev = analytics.businessRevenue + analytics.retailRevenue;
  const businessSharePct =
    totalSplitRev > 0 ? Math.round((analytics.businessRevenue / totalSplitRev) * 100) : 0;
  const retailSharePct = totalSplitRev > 0 ? 100 - businessSharePct : 0;

  return (
    <div className="flex flex-col gap-section min-w-0">
      {/* Header & Date Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
        <div className="min-w-0">
          <h1 className="font-headline text-headline-lg text-on-surface">Admin Dashboard</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Live revenue, inventory health, and order performance from Firestore.
          </p>
        </div>

        <div
          role="group"
          aria-label="Date range filter"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-surface-container-low border border-outline-variant self-start sm:self-auto"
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
      </div>

      {/* Quick Action Bar for pending approvals & navigation */}
      {pendingApprovalsCount > 0 && (
        <div className="rounded-xl bg-warning-container border border-warning p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-on-warning-container min-w-0">
            <Icon name="pending_actions" className="text-[20px] shrink-0" />
            <p className="font-label text-label-lg">
              {pendingApprovalsCount} pending {pendingApprovalsCount === 1 ? 'request' : 'requests'} awaiting approval
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/approvals')}
            className="min-h-[40px] px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-dark font-label text-label-md transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            Review Approvals
          </button>
        </div>
      )}

      {/* 6 KPI Cards (STRICT: NO invented trend percentages) */}
      <section
        aria-label="Key Performance Indicators"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 min-w-0"
      >
        <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">Net Revenue</span>
            <Icon name="payments" className="text-[20px] text-primary shrink-0" />
          </div>
          <p className="font-headline text-kpi-md text-on-surface tabular-nums">
            {formatINR(analytics.netRevenue)}
          </p>
          <p className="font-body text-body-sm text-on-surface-variant">
            Approved &amp; returned orders net of credit notes
          </p>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">Orders</span>
            <Icon name="receipt_long" className="text-[20px] text-primary shrink-0" />
          </div>
          <p className="font-headline text-kpi-md text-on-surface tabular-nums">
            {analytics.ordersCount}
          </p>
          <p className="font-body text-body-sm text-on-surface-variant">
            Eligible orders in selected period
          </p>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">Average Order Value</span>
            <Icon name="calculate" className="text-[20px] text-primary shrink-0" />
          </div>
          <p className="font-headline text-kpi-md text-on-surface tabular-nums">
            {formatINR(analytics.aov)}
          </p>
          <p className="font-body text-body-sm text-on-surface-variant">
            Net revenue divided by order count
          </p>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">Gross Margin %</span>
            <Icon name="trending_up" className="text-[20px] text-primary shrink-0" />
          </div>
          <p className="font-headline text-kpi-md text-on-surface tabular-nums">
            {analytics.grossMarginPct !== null ? `${analytics.grossMarginPct.toFixed(1)}%` : '—'}
          </p>
          <p className="font-body text-body-sm text-on-surface-variant">
            Computed ex-GST ({gstRate}% GST rate)
          </p>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">Outstanding Payments</span>
            <Icon name="account_balance_wallet" className="text-[20px] text-warning shrink-0" />
          </div>
          <p className="font-headline text-kpi-md text-on-surface tabular-nums">
            {formatINR(analytics.outstandingPayments)}
          </p>
          <p className="font-body text-body-sm text-on-surface-variant">
            Unpaid approved orders awaiting settlement
          </p>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-label-md text-on-surface-variant">Low-Stock Items</span>
            <Icon name="warning" className="text-[20px] text-error shrink-0" />
          </div>
          <p className="font-headline text-kpi-md text-on-surface tabular-nums">
            {analytics.lowStockCount + analytics.outCount}
          </p>
          <div className="flex items-center justify-between gap-2">
            <p className="font-body text-body-sm text-on-surface-variant">
              {analytics.lowStockCount} low · {analytics.outCount} out of stock
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/restock')}
              className="font-label text-label-sm text-primary hover:underline whitespace-nowrap"
            >
              Restock
            </button>
          </div>
        </article>
      </section>

      {/* Matching Visual Analytics Cards */}
      <AnalyticsCards analytics={analytics} />

      {/* Retail vs Business Split + Top Products */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
        <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-title-md text-on-surface">Retail vs Business split</h2>
            <button
              type="button"
              onClick={() => onNavigate('/kpi')}
              className="font-label text-label-sm text-primary hover:underline whitespace-nowrap"
            >
              Full KPI report
            </button>
          </div>

          <div className="h-4 w-full rounded-full overflow-hidden flex bg-surface-container-low border border-outline-variant">
            {analytics.businessRevenue > 0 && (
              <div
                className="h-full bg-primary border-r border-surface-container-lowest"
                style={{ width: `${businessSharePct}%` }}
                title={`Business: ${businessSharePct}%`}
              />
            )}
            {analytics.retailRevenue > 0 && (
              <div
                className="h-full bg-info"
                style={{ width: `${retailSharePct}%` }}
                title={`Retail: ${retailSharePct}%`}
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-4 pt-2 border-t border-outline-variant">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-primary shrink-0" />
                <span className="font-label text-label-md text-on-surface">Business (B2B)</span>
              </div>
              <p className="font-headline text-title-md text-on-surface tabular-nums mt-1">
                {formatINR(analytics.businessRevenue)}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                {analytics.businessOrders} {analytics.businessOrders === 1 ? 'order' : 'orders'} · {businessSharePct}%
              </p>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-info shrink-0" />
                <span className="font-label text-label-md text-on-surface">Retail (B2C)</span>
              </div>
              <p className="font-headline text-title-md text-on-surface tabular-nums mt-1">
                {formatINR(analytics.retailRevenue)}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                {analytics.retailOrders} {analytics.retailOrders === 1 ? 'order' : 'orders'} · {retailSharePct}%
              </p>
            </div>
          </div>
        </article>

        <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-3 min-w-0">
          <h2 className="font-headline text-title-md text-on-surface">Top products</h2>
          {analytics.topProducts.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-variant py-4">
              No product sales recorded in this date range.
            </p>
          ) : (
            <div className="flex flex-col divide-y divide-outline-variant">
              {analytics.topProducts.slice(0, 5).map((item) => (
                <div
                  key={item.productId}
                  className="py-2.5 flex items-center justify-between gap-3 min-w-0"
                >
                  <div className="min-w-0">
                    <p className="font-label text-label-lg text-on-surface truncate">{item.name}</p>
                    <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                      {item.units} {item.units === 1 ? 'unit' : 'units'} sold
                    </p>
                  </div>
                  <span className="font-label text-label-lg text-on-surface tabular-nums whitespace-nowrap">
                    {formatINR(item.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>

      {/* Returns by Reason */}
      <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-3 min-w-0">
        <h2 className="font-headline text-title-md text-on-surface">Returns by reason</h2>

        {/* Mobile Cards (<768px) */}
        <div className="flex flex-col gap-2 md:hidden">
          {analytics.returnsByReason.map((row) => (
            <div
              key={row.reason}
              className="rounded-lg bg-surface-container-low border border-outline-variant p-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="font-label text-label-md text-on-surface">{row.reason}</p>
                <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                  {row.count} returns · {row.pct.toFixed(1)}%
                </p>
              </div>
              <span className="font-label text-label-md text-on-surface tabular-nums whitespace-nowrap">
                {formatINR(row.creditTotal)}
              </span>
            </div>
          ))}
        </div>

        {/* Desktop Table (>=768px) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant text-on-surface-variant">
                <th className="py-2.5 pr-4 font-label text-label-sm uppercase tracking-wider">Reason</th>
                <th className="py-2.5 px-4 font-label text-label-sm uppercase tracking-wider text-right">Count</th>
                <th className="py-2.5 px-4 font-label text-label-sm uppercase tracking-wider text-right">Share %</th>
                <th className="py-2.5 pl-4 font-label text-label-sm uppercase tracking-wider text-right">Credit Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {analytics.returnsByReason.map((row) => (
                <tr key={row.reason}>
                  <td className="py-3 pr-4 font-body text-body-md text-on-surface">{row.reason}</td>
                  <td className="py-3 px-4 font-body text-body-md text-on-surface text-right tabular-nums">{row.count}</td>
                  <td className="py-3 px-4 font-body text-body-md text-on-surface text-right tabular-nums">{row.pct.toFixed(1)}%</td>
                  <td className="py-3 pl-4 font-label text-label-md text-on-surface text-right tabular-nums">{formatINR(row.creditTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
};
