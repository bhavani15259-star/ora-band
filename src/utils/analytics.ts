import { CreditNote, DateRangeFilter, Order, Product, ProductCategory, ReturnReason } from '../types';

export interface DashboardAnalytics {
  netRevenue: number;
  ordersCount: number;
  aov: number;
  grossMarginPct: number | null;
  outstandingPayments: number;
  lowStockCount: number;
  healthyCount: number;
  outCount: number;
  totalSkus: number;
  categoryRevenue: { category: ProductCategory; revenue: number; sharePct: number }[];
  businessRevenue: number;
  businessOrders: number;
  retailRevenue: number;
  retailOrders: number;
  topProducts: { productId: string; name: string; units: number; revenue: number }[];
  returnsByReason: { reason: ReturnReason; count: number; creditTotal: number; pct: number }[];
}

export const LOW_STOCK_THRESHOLD = 8;

function isWithinRange(isoDate: string, range: DateRangeFilter): boolean {
  if (range === 'all') return true;
  if (!isoDate) return false;
  const now = new Date();
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return false;
  if (range === 'today') {
    return (
      target.getFullYear() === now.getFullYear() &&
      target.getMonth() === now.getMonth() &&
      target.getDate() === now.getDate()
    );
  }
  const diffDays = (now.getTime() - target.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays <= (range === '7d' ? 7 : 30);
}

export function computeAnalytics(
  orders: Order[],
  creditNotes: CreditNote[],
  products: Product[],
  range: DateRangeFilter,
  gstRate: number
): DashboardAnalytics {
  const productById = new Map(products.map((p) => [p.id, p]));

  const eligibleOrders = orders.filter(
    (o) => (o.status === 'approved' || o.status === 'returned') && isWithinRange(o.createdAt, range)
  );
  const filteredReturns = creditNotes.filter((r) => isWithinRange(r.createdAt, range));

  const grossSales = eligibleOrders.reduce((acc, o) => acc + o.total, 0);
  const creditTotalAll = filteredReturns.reduce((acc, r) => acc + r.amount, 0);
  const netRevenue = grossSales - creditTotalAll;

  const ordersCount = eligibleOrders.length;
  const aov = ordersCount > 0 ? Math.round(netRevenue / ordersCount) : 0;

  let revenueExGst = 0;
  let cogs = 0;
  const catMap = new Map<ProductCategory, number>();
  const prodMap = new Map<string, { productId: string; name: string; units: number; revenue: number }>();

  let businessRevenue = 0;
  let businessOrders = 0;
  let retailRevenue = 0;
  let retailOrders = 0;
  let outstandingPayments = 0;

  for (const o of eligibleOrders) {
    if (o.paymentStatus === 'unpaid' && o.status === 'approved') {
      outstandingPayments += o.total;
    }
    const isBusiness = o.customerType === 'business' || o.invoiceNo.startsWith('B2B-');
    if (isBusiness) {
      businessRevenue += o.total;
      businessOrders += 1;
    } else {
      retailRevenue += o.total;
      retailOrders += 1;
    }

    for (const line of o.lines) {
      const lineRev = line.qty * line.unitPrice;
      const lineExGst = lineRev / (1 + gstRate / 100);
      revenueExGst += lineExGst;
      cogs += line.qty * line.unitCost;

      const prodCat =
        line.category || productById.get(line.productId)?.category || 'Accessories';
      catMap.set(prodCat, (catMap.get(prodCat) ?? 0) + lineRev);

      const prev = prodMap.get(line.productId) ?? {
        productId: line.productId,
        name: line.name,
        units: 0,
        revenue: 0,
      };
      prev.units += line.qty;
      prev.revenue += lineRev;
      prodMap.set(line.productId, prev);
    }
  }

  const grossMarginPct =
    revenueExGst > 0 ? Math.round(((revenueExGst - cogs) / revenueExGst) * 1000) / 10 : null;

  const sortedCategories = Array.from(catMap.entries())
    .map(([category, revenue]) => ({ category, revenue, sharePct: 0 }))
    .sort((a, b) => b.revenue - a.revenue);

  const maxCat = sortedCategories[0]?.revenue ?? 1;
  const categoryRevenue = sortedCategories.map((c) => ({
    ...c,
    sharePct: maxCat > 0 ? Math.max(4, Math.round((c.revenue / maxCat) * 100)) : 0,
  }));

  const topProducts = Array.from(prodMap.values()).sort((a, b) => b.revenue - a.revenue);

  const allReasons: ReturnReason[] = [
    'Defective hardware',
    'Wrong model',
    'Damaged packaging',
    'Changed mind',
  ];
  const totalReturnCount = filteredReturns.length;
  const returnsByReason = allReasons.map((reason) => {
    const matched = filteredReturns.filter((r) => r.reason === reason);
    const count = matched.length;
    const creditTotal = matched.reduce((acc, r) => acc + r.amount, 0);
    const pct = totalReturnCount > 0 ? Math.round((count / totalReturnCount) * 1000) / 10 : 0;
    return { reason, count, creditTotal, pct };
  });

  const activeProducts = products.filter((p) => p.status === 'active');
  const healthyCount = activeProducts.filter((p) => p.stock > LOW_STOCK_THRESHOLD).length;
  const lowStockCount = activeProducts.filter((p) => p.stock > 0 && p.stock <= LOW_STOCK_THRESHOLD).length;
  const outCount = activeProducts.filter((p) => p.stock <= 0).length;

  return {
    netRevenue,
    ordersCount,
    aov,
    grossMarginPct,
    outstandingPayments,
    lowStockCount,
    healthyCount,
    outCount,
    totalSkus: activeProducts.length,
    categoryRevenue,
    businessRevenue,
    businessOrders,
    retailRevenue,
    retailOrders,
    topProducts,
    returnsByReason,
  };
}
