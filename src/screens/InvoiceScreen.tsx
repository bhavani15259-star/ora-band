import React from 'react';
import { Icon } from '../components/Icon';
import { QrCodeDisplay } from '../components/QrCodeDisplay';
import { Order, ShopSettings } from '../types';
import { formatDisplayDate, formatINR, formatOrderStatus } from '../utils/format';

interface InvoiceScreenProps {
  order: Order | null;
  settings: ShopSettings;
  appUrl: string;
  onBack: () => void;
}

export const InvoiceScreen: React.FC<InvoiceScreenProps> = ({
  order,
  settings,
  appUrl,
  onBack,
}) => {
  if (!order) {
    return (
      <div className="max-w-3xl mx-auto p-6">
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-8 text-center flex flex-col items-center gap-4">
          <p className="font-headline text-title-md text-on-surface">Invoice not found</p>
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md"
          >
            Back to Orders
          </button>
        </div>
      </div>
    );
  }

  const isBusiness = order.customerType === 'business' || order.invoiceNo.startsWith('B2B-');
  const halfGst = settings.gstRate / 2;
  const cgst = order.gstIncluded / 2;
  const sgst = order.gstIncluded - cgst;

  return (
    <div className="min-h-screen flex flex-col bg-surface">
      {/* Top Action Bar (hidden when printing) */}
      <header className="print:hidden sticky top-0 z-30 h-14 bg-surface-container-lowest border-b border-outline-variant px-4 md:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low"
          >
            <Icon name="arrow_back" className="text-[18px]" />
            <span className="font-label text-label-md">Back to Order</span>
          </button>
          <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-label-sm">
            Hidden when printing
          </span>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-dark"
        >
          <Icon name="print" className="text-[18px]" />
          <span className="font-label text-label-md sm:text-label-lg">Print or Save as PDF</span>
        </button>
      </header>

      {/* Paper-Styled A4 Invoice Document */}
      <main className="flex-1 p-page-mobile md:p-8 flex justify-center">
        <article className="invoice-paper relative w-full max-w-3xl bg-surface-container-lowest border border-outline-variant rounded-xl p-6 md:p-10 flex flex-col gap-6 overflow-hidden">
          {order.status === 'pending_approval' && (
            <div className="pointer-events-none select-none text-center py-1.5 px-3 rounded bg-warning-container text-on-warning-container font-label text-label-sm">
              Draft — Pending Admin Approval
            </div>
          )}

          {/* Invoice Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-outline-variant">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded bg-primary text-on-primary flex items-center justify-center font-headline text-label-lg shrink-0">
                OB
              </div>
              <div>
                <h1 className="font-headline text-headline-lg text-on-surface tracking-tight">
                  {settings.shopName}
                </h1>
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  {settings.address}
                </p>
                {settings.gstin && (
                  <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    GSTIN: {settings.gstin}
                  </p>
                )}
              </div>
            </div>
            <div className="sm:text-right flex flex-col sm:items-end gap-1.5">
              <span className="font-headline text-headline-md text-primary uppercase tracking-wide">
                {isBusiness ? 'Tax Invoice' : 'Receipt'}
              </span>
              <span className="inline-flex px-3 py-1 rounded bg-primary-soft text-on-primary-soft font-label text-label-lg tabular-nums">
                {order.invoiceNo}
              </span>
              <div className="flex flex-wrap sm:justify-end gap-1.5 mt-1">
                <span
                  className={`inline-flex px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                    order.paymentStatus === 'paid'
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-warning-container text-on-warning-container'
                  }`}
                >
                  {order.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                </span>
                <span
                  className={`inline-flex px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                    order.status === 'approved'
                      ? 'bg-success-container text-on-success-container'
                      : order.status === 'pending_approval'
                        ? 'bg-warning-container text-on-warning-container'
                        : 'bg-info-container text-on-info-container'
                  }`}
                >
                  {formatOrderStatus(order.status)}
                </span>
              </div>
            </div>
          </div>

          {/* Buyer & Dates Block */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-4">
              <p className="font-label text-label-sm text-on-surface-variant uppercase mb-1.5">
                {isBusiness ? 'Bill To (Business)' : 'Bill To (Retail)'}
              </p>
              <p className="font-label text-label-lg text-on-surface">
                {order.customerName || order.customerId}
              </p>
              {isBusiness && order.customerGstin && (
                <p className="font-body text-body-sm text-on-surface-variant tabular-nums mt-0.5">
                  GSTIN: {order.customerGstin}
                </p>
              )}
              {(order.customerPhone || order.customerEmail) && (
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  {[order.customerPhone, order.customerEmail].filter(Boolean).join(' · ')}
                </p>
              )}
              {order.customerAddress && (
                <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                  {order.customerAddress}
                </p>
              )}
            </div>
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-4 flex flex-col justify-between gap-2 tabular-nums">
              <div className="flex items-center justify-between">
                <span className="font-body text-body-sm text-on-surface-variant">Invoice Date</span>
                <span className="font-label text-label-md text-on-surface">
                  {formatDisplayDate(order.createdAt)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-body text-body-sm text-on-surface-variant">Due Date</span>
                <span className="font-label text-label-md text-on-surface">
                  {formatDisplayDate(order.dueDate)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-body text-body-sm text-on-surface-variant">Payment Terms</span>
                <span className="font-label text-label-md text-on-surface">
                  {order.paymentTerms}
                </span>
              </div>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="border border-outline-variant rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container-low border-b border-outline-variant">
                <tr>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant">Item</th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant text-center">Qty</th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant text-right">Unit Price (₹)</th>
                  <th scope="col" className="px-4 py-3 font-label text-label-md text-on-surface-variant text-right">Line Total (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {order.lines.map((line) => (
                  <tr key={line.productId}>
                    <td className="px-4 py-3 font-body text-body-md text-on-surface">
                      {line.name}
                    </td>
                    <td className="px-4 py-3 font-body text-body-md text-on-surface text-center tabular-nums">
                      {line.qty}
                    </td>
                    <td className="px-4 py-3 font-body text-body-md text-on-surface text-right tabular-nums">
                      {formatINR(line.unitPrice)}
                    </td>
                    <td className="px-4 py-3 font-label text-label-md text-on-surface text-right tabular-nums">
                      {formatINR(line.qty * line.unitPrice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals Box */}
          <div className="flex justify-end">
            <div className="w-full sm:w-80 bg-surface-container-low border border-outline-variant rounded-lg p-4 flex flex-col gap-2 tabular-nums">
              <div className="flex items-center justify-between text-body-sm">
                <span className="text-on-surface-variant">Subtotal (ex-GST)</span>
                <span className="text-on-surface">{formatINR(order.subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-body-sm">
                <span className="text-on-surface-variant">CGST ({halfGst}%)</span>
                <span className="text-on-surface">{formatINR(cgst, true)}</span>
              </div>
              <div className="flex items-center justify-between text-body-sm">
                <span className="text-on-surface-variant">SGST ({halfGst}%)</span>
                <span className="text-on-surface">{formatINR(sgst, true)}</span>
              </div>
              <div className="pt-2 border-t border-outline-variant flex items-center justify-between">
                <span className="font-headline text-title-md text-on-surface">Grand Total (₹)</span>
                <span className="font-headline text-headline-md text-primary">
                  {formatINR(order.total)}
                </span>
              </div>
            </div>
          </div>

          {/* Footer with QR Code */}
          <footer className="pt-6 border-t border-outline-variant flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className="w-16 h-16 rounded border border-outline-variant bg-surface-container-lowest p-1.5 shrink-0 flex items-center justify-center"
                aria-label="App URL QR Code"
              >
                <QrCodeDisplay value={appUrl} size={64} label="ORA BAND App QR" />
              </div>
              <div>
                <p className="font-label text-label-md text-on-surface">
                  Thank you for your business with {settings.shopName}.
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Subject to Bengaluru jurisdiction. Goods once sold can be returned per policy.
                </p>
              </div>
            </div>
          </footer>
        </article>
      </main>
    </div>
  );
};
