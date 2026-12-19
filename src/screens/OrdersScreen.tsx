import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { CreditNote, Order, RETURN_REASONS, ReturnReason, UserRole } from '../types';
import { formatDisplayDate, formatINR, formatOrderStatus } from '../utils/format';

interface OrdersScreenProps {
  orders: Order[];
  creditNotes: CreditNote[];
  role: UserRole;
  onViewInvoice: (orderId: string) => void;
  onMarkPaid: (order: Order) => Promise<void>;
  onProcessReturn: (params: {
    orderId: string;
    productId: string;
    qty: number;
    reason: ReturnReason;
    restockSellable: boolean;
  }) => Promise<void>;
}

const STATUS_CHIPS: { label: string; value: string }[] = [
  { label: 'All', value: 'all' },
  { label: 'Pending Approval', value: 'pending_approval' },
  { label: 'Approved', value: 'approved' },
  { label: 'Rejected', value: 'rejected' },
  { label: 'Returned', value: 'returned' },
];

export const OrdersScreen: React.FC<OrdersScreenProps> = ({
  orders,
  creditNotes,
  role,
  onViewInvoice,
  onMarkPaid,
  onProcessReturn,
}) => {
  const [tab, setTab] = useState<'orders' | 'returns'>('orders');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedOrderId, setSelectedOrderId] = useState<string>(orders[0]?.id || '');

  // Return modal/panel state
  const [returnProductId, setReturnProductId] = useState('');
  const [returnQty, setReturnQty] = useState(1);
  const [returnReason, setReturnReason] = useState<ReturnReason>('Defective hardware');
  const [restockSellable, setRestockSellable] = useState(false);
  const [returnError, setReturnError] = useState<string | null>(null);
  const [returnSuccess, setReturnSuccess] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'all') return orders;
    return orders.filter((o) => o.status === statusFilter);
  }, [orders, statusFilter]);

  const selectedOrder =
    filteredOrders.find((o) => o.id === selectedOrderId) || filteredOrders[0] || null;

  useEffect(() => {
    if (selectedOrder && selectedOrder.lines.length > 0) {
      const firstReturnable =
        selectedOrder.lines.find((l) => l.qty - (l.returnedQty || 0) > 0) ||
        selectedOrder.lines[0];
      setReturnProductId(firstReturnable.productId);
      setReturnQty(1);
    }
    setReturnError(null);
    setReturnSuccess(null);
  }, [selectedOrder?.id]);

  // AUTO-DEFAULT OFF when Defective hardware or Damaged packaging is selected
  useEffect(() => {
    if (returnReason === 'Defective hardware' || returnReason === 'Damaged packaging') {
      setRestockSellable(false);
    } else {
      setRestockSellable(true);
    }
  }, [returnReason]);

  const selectedReturnLine = selectedOrder?.lines.find((l) => l.productId === returnProductId);
  const maxReturnable = selectedReturnLine
    ? Math.max(0, selectedReturnLine.qty - (selectedReturnLine.returnedQty || 0))
    : 0;
  const clampedQty = maxReturnable > 0 ? Math.min(Math.max(1, returnQty), maxReturnable) : 0;
  const creditPreview = selectedReturnLine ? clampedQty * selectedReturnLine.unitPrice : 0;

  const orderCreditNotes = selectedOrder
    ? creditNotes.filter(
        (cn) => cn.orderId === selectedOrder.id || cn.invoiceNo === selectedOrder.invoiceNo
      )
    : [];

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder || !selectedReturnLine || maxReturnable <= 0) return;
    setReturnError(null);
    setReturnSuccess(null);
    setIsProcessing(true);
    try {
      await onProcessReturn({
        orderId: selectedOrder.id,
        productId: selectedReturnLine.productId,
        qty: clampedQty,
        reason: returnReason,
        restockSellable,
      });
      setReturnSuccess(`Credit note issued for ${clampedQty} × ${selectedReturnLine.name}.`);
      setReturnQty(1);
    } catch (err) {
      setReturnError(err instanceof Error ? err.message : 'Failed to process return.');
    } finally {
      setIsProcessing(false);
    }
  };

  const statusBadgeClass = (status: string) => {
    switch (status) {
      case 'approved':
        return 'bg-success-container text-on-success-container';
      case 'pending_approval':
        return 'bg-warning-container text-on-warning-container';
      case 'rejected':
        return 'bg-error-container text-on-error-container';
      default:
        return 'bg-info-container text-on-info-container';
    }
  };

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-6 min-w-0">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
          Orders &amp; Returns
        </h1>
        <div className="inline-flex rounded-lg bg-surface-container-lowest border border-outline-variant p-1">
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`px-4 py-1.5 rounded font-label text-label-md transition-colors ${
              tab === 'orders' ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
            }`}
          >
            Orders ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('returns')}
            className={`px-4 py-1.5 rounded font-label text-label-md transition-colors ${
              tab === 'returns' ? 'bg-primary text-on-primary' : 'text-on-surface-variant'
            }`}
          >
            Returns Ledger ({creditNotes.length})
          </button>
        </div>
      </div>

      {tab === 'orders' ? (
        <>
          {/* Status Filter Chips */}
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_CHIPS.map((chip) => (
              <button
                key={chip.value}
                type="button"
                onClick={() => setStatusFilter(chip.value)}
                className={`min-h-[36px] px-3.5 py-1 rounded-full font-label text-label-md transition-colors ${
                  statusFilter === chip.value
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          {filteredOrders.length === 0 ? (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-8 text-center text-on-surface-variant">
              No orders found for this filter.
            </div>
          ) : (
            <>
              {/* Desktop DataTable */}
              <div className="hidden md:block bg-surface-container-lowest border border-outline-variant rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-surface-container-low border-b border-outline-variant">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Invoice No</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Customer</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Type</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Date</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant text-right">Total (₹)</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Payment</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Order Status</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {filteredOrders.map((o) => {
                      const active = selectedOrder?.id === o.id;
                      const isBiz = o.customerType === 'business' || o.invoiceNo.startsWith('B2B-');
                      return (
                        <tr
                          key={o.id}
                          onClick={() => setSelectedOrderId(o.id)}
                          className={`cursor-pointer transition-colors ${
                            active ? 'bg-primary-soft' : 'hover:bg-surface-container-low'
                          }`}
                        >
                          <td className="px-4 py-3 font-label text-label-md text-primary tabular-nums whitespace-nowrap">
                            {o.invoiceNo}
                          </td>
                          <td className="px-4 py-3 font-body text-body-md text-on-surface">
                            {o.customerName || o.customerId}
                          </td>
                          <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant">
                            {isBiz ? 'Business' : 'Retail'}
                          </td>
                          <td className="px-4 py-3 font-body text-body-sm text-on-surface-variant tabular-nums whitespace-nowrap">
                            {formatDisplayDate(o.createdAt)}
                          </td>
                          <td className="px-4 py-3 font-label text-label-md text-on-surface text-right tabular-nums whitespace-nowrap">
                            {formatINR(o.total)}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                                o.paymentStatus === 'paid'
                                  ? 'bg-success-container text-on-success-container'
                                  : 'bg-warning-container text-on-warning-container'
                              }`}
                            >
                              {o.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${statusBadgeClass(
                                o.status
                              )}`}
                            >
                              {formatOrderStatus(o.status)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedOrderId(o.id);
                              }}
                              className="font-label text-label-sm text-primary hover:underline"
                            >
                              View
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="md:hidden flex flex-col gap-3">
                {filteredOrders.map((o) => {
                  const active = selectedOrder?.id === o.id;
                  const isBiz = o.customerType === 'business' || o.invoiceNo.startsWith('B2B-');
                  return (
                    <article
                      key={o.id}
                      onClick={() => setSelectedOrderId(o.id)}
                      className={`bg-surface-container-lowest rounded-lg p-4 flex flex-col gap-2 cursor-pointer ${
                        active ? 'border-2 border-primary' : 'border border-outline-variant'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-lg text-primary tabular-nums">
                          {o.invoiceNo}
                        </span>
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full font-label text-label-sm ${statusBadgeClass(
                            o.status
                          )}`}
                        >
                          {formatOrderStatus(o.status)}
                        </span>
                      </div>
                      <p className="font-body text-body-md text-on-surface">
                        {o.customerName || o.customerId} · {isBiz ? 'Business' : 'Retail'}
                      </p>
                      <div className="flex items-center justify-between pt-2 border-t border-outline-variant tabular-nums">
                        <span className="font-body text-body-sm text-on-surface-variant">
                          {formatDisplayDate(o.createdAt)} · {o.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                        </span>
                        <span className="font-headline text-title-md text-on-surface">
                          {formatINR(o.total)}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Order Detail + Return Action Drawer */}
              {selectedOrder && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">
                  <section
                    aria-labelledby="order-detail-heading"
                    className={`${
                      role === 'admin' ? 'lg:col-span-7' : 'lg:col-span-12'
                    } bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-4 min-w-0`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-outline-variant">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2
                            id="order-detail-heading"
                            className="font-headline text-headline-md text-on-surface tabular-nums"
                          >
                            {selectedOrder.invoiceNo}
                          </h2>
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full font-label text-label-sm ${statusBadgeClass(
                              selectedOrder.status
                            )}`}
                          >
                            {formatOrderStatus(selectedOrder.status)}
                          </span>
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                              selectedOrder.paymentStatus === 'paid'
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-warning-container text-on-warning-container'
                            }`}
                          >
                            {selectedOrder.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-on-surface-variant mt-1">
                          {selectedOrder.customerName || selectedOrder.customerId} · Due:{' '}
                          {formatDisplayDate(selectedOrder.dueDate)} ({selectedOrder.paymentTerms})
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {role === 'admin' &&
                          selectedOrder.paymentStatus === 'unpaid' &&
                          selectedOrder.status === 'approved' && (
                            <button
                              type="button"
                              onClick={() => onMarkPaid(selectedOrder)}
                              className="min-h-[40px] px-3.5 py-2 rounded bg-success-container text-on-success-container font-label text-label-md hover:opacity-90"
                            >
                              Mark Paid
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => onViewInvoice(selectedOrder.id)}
                          className="min-h-[40px] px-3.5 py-2 rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-label text-label-md hover:bg-surface-container-low"
                        >
                          View Invoice
                        </button>
                      </div>
                    </div>

                    <div className="divide-y divide-outline-variant">
                      {selectedOrder.lines.map((line) => (
                        <div key={line.productId} className="py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-label text-label-md text-on-surface truncate">
                              {line.name}
                            </p>
                            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                              Ordered: {line.qty} · Returned: {line.returnedQty || 0} ·{' '}
                              {formatINR(line.unitPrice)} each
                            </p>
                          </div>
                          <span className="font-label text-label-lg text-on-surface tabular-nums shrink-0">
                            {formatINR(line.qty * line.unitPrice)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-3 border-t border-outline-variant flex items-center justify-between">
                      <span className="font-label text-label-md text-on-surface-variant">
                        Order Total (incl. GST)
                      </span>
                      <span className="font-headline text-headline-md text-primary tabular-nums">
                        {formatINR(selectedOrder.total)}
                      </span>
                    </div>

                    <div className="rounded-lg bg-surface-container-low border border-outline-variant p-3.5 flex flex-col gap-2">
                      <span className="font-label text-label-md text-on-surface">
                        Returns on this order
                      </span>
                      {orderCreditNotes.length === 0 ? (
                        <p className="font-body text-body-sm text-on-surface-variant">
                          No credit notes issued yet for {selectedOrder.invoiceNo}.
                        </p>
                      ) : (
                        orderCreditNotes.map((cn) => (
                          <div
                            key={cn.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-body-sm pt-2 border-t border-outline-variant first:border-t-0 first:pt-0"
                          >
                            <div>
                              <span className="font-label text-on-surface tabular-nums">{cn.id}</span>
                              <span className="text-on-surface-variant">
                                {' '}
                                · {cn.reason} · {cn.restocked ? 'Restocked' : 'Damaged / Not restocked'}
                              </span>
                            </div>
                            <span className="font-label text-error tabular-nums">
                              −{formatINR(cn.amount)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </section>

                  {/* Return Action Panel (Admin only per A8 rules) */}
                  {role === 'admin' && (
                    <section
                      aria-labelledby="return-modal-heading"
                      className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-4 min-w-0"
                    >
                      <div className="flex items-center justify-between pb-3 border-b border-outline-variant">
                        <h2 id="return-modal-heading" className="font-headline text-headline-md text-on-surface">
                          Process Return
                        </h2>
                        <span className="font-label text-label-sm text-on-surface-variant tabular-nums">
                          {selectedOrder.invoiceNo}
                        </span>
                      </div>

                      {returnSuccess && (
                        <div className="rounded bg-success-container text-on-success-container p-3 text-body-sm">
                          {returnSuccess}
                        </div>
                      )}
                      {returnError && (
                        <div className="rounded bg-error-container text-on-error-container p-3 text-body-sm">
                          {returnError}
                        </div>
                      )}

                      {selectedOrder.status === 'pending_approval' ||
                      selectedOrder.status === 'rejected' ? (
                        <p className="font-body text-body-sm text-on-surface-variant">
                          Returns can only be processed for approved orders.
                        </p>
                      ) : (
                        <form onSubmit={handleReturnSubmit} className="flex flex-col gap-3">
                          <div>
                            <label
                              className="block font-label text-label-md text-on-surface-variant mb-1"
                              htmlFor="return-item"
                            >
                              Select Item (Max returnable: {maxReturnable})
                            </label>
                            <select
                              id="return-item"
                              value={returnProductId}
                              onChange={(e) => {
                                setReturnProductId(e.target.value);
                                setReturnQty(1);
                              }}
                              className="w-full min-h-[44px] px-3 rounded text-body-md"
                            >
                              {selectedOrder.lines.map((l) => {
                                const rem = Math.max(0, l.qty - (l.returnedQty || 0));
                                return (
                                  <option key={l.productId} value={l.productId}>
                                    {l.name} (Max: {rem})
                                  </option>
                                );
                              })}
                            </select>
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label
                                className="block font-label text-label-md text-on-surface-variant mb-1"
                                htmlFor="return-qty"
                              >
                                Return Qty
                              </label>
                              <input
                                id="return-qty"
                                type="number"
                                min={maxReturnable > 0 ? 1 : 0}
                                max={maxReturnable}
                                value={clampedQty}
                                onChange={(e) => setReturnQty(Number(e.target.value))}
                                className="w-full min-h-[44px] px-3 rounded text-body-md tabular-nums"
                              />
                            </div>
                            <div>
                              <label
                                className="block font-label text-label-md text-on-surface-variant mb-1"
                                htmlFor="return-reason"
                              >
                                Reason
                              </label>
                              <select
                                id="return-reason"
                                value={returnReason}
                                onChange={(e) => setReturnReason(e.target.value as ReturnReason)}
                                className="w-full min-h-[44px] px-3 rounded text-body-md"
                              >
                                {RETURN_REASONS.map((r) => (
                                  <option key={r} value={r}>
                                    {r}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <label className="flex items-center justify-between gap-3 p-3 rounded-lg bg-surface-container-low border border-outline-variant cursor-pointer">
                            <div>
                              <span className="block font-label text-label-md text-on-surface">
                                Return to sellable stock
                              </span>
                              <span className="block font-body text-body-sm text-on-surface-variant">
                                {returnReason === 'Defective hardware' ||
                                returnReason === 'Damaged packaging'
                                  ? `Default OFF for ${returnReason}`
                                  : 'Adds returned units back to live stock'}
                              </span>
                            </div>
                            <input
                              type="checkbox"
                              checked={restockSellable}
                              onChange={(e) => setRestockSellable(e.target.checked)}
                              className="w-5 h-5 rounded border-outline-variant text-primary focus:ring-primary shrink-0"
                            />
                          </label>

                          <div className="rounded-lg bg-info-container p-3.5 flex items-center justify-between">
                            <span className="font-label text-label-md text-on-info-container">
                              Credit Amount (₹)
                            </span>
                            <span className="font-headline text-headline-md text-on-info-container tabular-nums">
                              {formatINR(creditPreview)}
                            </span>
                          </div>

                          <button
                            type="submit"
                            disabled={isProcessing || maxReturnable <= 0}
                            className="w-full min-h-[44px] px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-primary-dark font-label text-label-lg disabled:opacity-50 transition-colors"
                          >
                            {isProcessing
                              ? 'Processing...'
                              : maxReturnable <= 0
                                ? 'Fully Returned'
                                : 'Process Return & Issue Credit Note'}
                          </button>
                        </form>
                      )}
                    </section>
                  )}
                </div>
              )}
            </>
          )}
        </>
      ) : (
        /* Returns Ledger Tab */
        <section className="bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden">
          {creditNotes.length === 0 ? (
            <div className="p-8 text-center text-on-surface-variant">
              No credit notes issued yet.
            </div>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse tabular-nums">
                  <thead className="bg-surface-container-low border-b border-outline-variant">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Credit Note</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Invoice</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Items</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Reason</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Restocked</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Date</th>
                      <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant text-body-sm">
                    {creditNotes.map((cn) => (
                      <tr key={cn.id}>
                        <td className="px-4 py-3 font-label text-primary">{cn.id}</td>
                        <td className="px-4 py-3">{cn.invoiceNo}</td>
                        <td className="px-4 py-3">
                          {cn.lines.map((l) => `${l.qty} × ${l.name}`).join(', ')}
                        </td>
                        <td className="px-4 py-3">{cn.reason}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full font-label text-label-sm ${
                              cn.restocked
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-info-container text-on-info-container'
                            }`}
                          >
                            {cn.restocked ? 'Yes' : 'No'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-on-surface-variant">
                          {formatDisplayDate(cn.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right font-label text-error">
                          {formatINR(cn.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="md:hidden divide-y divide-outline-variant">
                {creditNotes.map((cn) => (
                  <div key={cn.id} className="p-4 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-label text-primary tabular-nums">{cn.id}</span>
                      <span className="font-label text-error tabular-nums">{formatINR(cn.amount)}</span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface">
                      {cn.invoiceNo} · {cn.reason}
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {formatDisplayDate(cn.createdAt)} · Restocked: {cn.restocked ? 'Yes' : 'No'}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
};
