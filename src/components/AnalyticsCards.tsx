import React from 'react';
import { DashboardAnalytics } from '../utils/analytics';
import { formatINR } from '../utils/format';

interface AnalyticsCardsProps {
  analytics: DashboardAnalytics;
}

export const AnalyticsCards: React.FC<AnalyticsCardsProps> = ({ analytics }) => {
  const totalSkus = analytics.totalSkus || 0;
  const healthyPct = totalSkus > 0 ? Math.round((analytics.healthyCount / totalSkus) * 100) : 0;
  const lowPct = totalSkus > 0 ? Math.round((analytics.lowStockCount / totalSkus) * 100) : 0;
  const outPct = totalSkus > 0 ? Math.max(0, 100 - healthyPct - lowPct) : 0;

  return (
    <section
      aria-label="Visual Analytics"
      className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch min-w-0"
    >
      {/* 1. Revenue by category */}
      <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-4 min-w-0">
        <h2 className="font-headline text-title-md text-on-surface">Revenue by category</h2>
        {analytics.categoryRevenue.length === 0 ? (
          <p className="font-body text-body-sm text-on-surface-variant py-4">
            No approved orders in this date range.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {analytics.categoryRevenue.map((row) => (
              <div key={row.category} className="grid grid-cols-12 items-center gap-2 sm:gap-3 min-w-0">
                <span className="col-span-4 font-body text-body-sm text-on-surface truncate">
                  {row.category}
                </span>
                <div className="col-span-5 h-3 rounded-full bg-surface-container-low border border-outline-variant overflow-hidden">
                  <div
                    className="h-full bg-primary rounded-full transition-all duration-300"
                    style={{ width: `${row.sharePct}%` }}
                  />
                </div>
                <span className="col-span-3 font-label text-label-md text-on-surface text-right tabular-nums whitespace-nowrap">
                  {formatINR(row.revenue)}
                </span>
              </div>
            ))}
          </div>
        )}
      </article>

      {/* 2. Inventory health */}
      <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col justify-between gap-4 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-headline text-title-md text-on-surface">Inventory health</h2>
          <span className="font-body text-body-sm text-on-surface-variant tabular-nums whitespace-nowrap">
            {totalSkus} total SKUs
          </span>
        </div>

        <div className="h-4 w-full rounded-full overflow-hidden flex bg-surface-container-low border border-outline-variant">
          {analytics.healthyCount > 0 && (
            <div
              className="h-full bg-success border-r border-surface-container-lowest"
              style={{ width: `${healthyPct}%` }}
              title={`Healthy: ${analytics.healthyCount}`}
            />
          )}
          {analytics.lowStockCount > 0 && (
            <div
              className="h-full bg-warning border-r border-surface-container-lowest"
              style={{ width: `${lowPct}%` }}
              title={`Low: ${analytics.lowStockCount}`}
            />
          )}
          {analytics.outCount > 0 && (
            <div
              className="h-full bg-error"
              style={{ width: `${outPct}%` }}
              title={`Out: ${analytics.outCount}`}
            />
          )}
        </div>

        <div className="pt-4 border-t border-outline-variant grid grid-cols-3 gap-3 sm:gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-3 h-3 rounded-sm bg-success shrink-0" />
            <div className="min-w-0">
              <p className="font-body text-body-sm text-on-surface-variant truncate">Healthy</p>
              <p className="font-headline text-title-md text-on-surface tabular-nums">
                {analytics.healthyCount}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-3 h-3 rounded-sm bg-warning shrink-0" />
            <div className="min-w-0">
              <p className="font-body text-body-sm text-on-surface-variant truncate">Low</p>
              <p className="font-headline text-title-md text-on-surface tabular-nums">
                {analytics.lowStockCount}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-3 h-3 rounded-sm bg-error shrink-0" />
            <div className="min-w-0">
              <p className="font-body text-body-sm text-on-surface-variant truncate">Out</p>
              <p className="font-headline text-title-md text-on-surface tabular-nums">
                {analytics.outCount}
              </p>
            </div>
          </div>
        </div>
      </article>
    </section>
  );
};
