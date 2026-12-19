import React, { useEffect, useState } from 'react';
import {
  PRODUCT_CATEGORIES,
  Product,
  ProductCategory,
  StockMovement,
  UserProfile,
} from '../types';
import { createProduct, restockProductTransaction } from '../lib/firestoreService';
import { categoryIconName, formatDateTime, formatINR } from '../utils/format';
import { Icon } from '../components/Icon';
import { SafeImage } from '../components/SafeImage';

interface RestockScreenProps {
  products: Product[];
  movements: StockMovement[];
  currentUser: UserProfile;
  approvalThreshold: number;
  initialProductId?: string;
}

export const RestockScreen: React.FC<RestockScreenProps> = ({
  products,
  movements,
  currentUser,
  approvalThreshold,
  initialProductId,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const activeProducts = products.filter((p) => p.status === 'active');

  // Restock form state
  const [selectedProductId, setSelectedProductId] = useState<string>(
    initialProductId || activeProducts[0]?.id || ''
  );

  useEffect(() => {
    if (initialProductId) {
      setSelectedProductId(initialProductId);
    }
  }, [initialProductId]);
  const [qtyToAdd, setQtyToAdd] = useState<string>('10');
  const [reason, setReason] = useState<string>('Supplier delivery');
  const [submittingRestock, setSubmittingRestock] = useState(false);
  const [restockMsg, setRestockMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add new product state (Admin only)
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState<ProductCategory>('Wearables');
  const [prodStock, setProdStock] = useState('10');
  const [prodPrice, setProdPrice] = useState('');
  const [prodCost, setProdCost] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [creatingProduct, setCreatingProduct] = useState(false);
  const [productMsg, setProductMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const selectedProduct =
    activeProducts.find((p) => p.id === selectedProductId) || activeProducts[0] || null;
  const parsedQty = Math.max(0, Math.floor(Number(qtyToAdd) || 0));
  const projectedStock = selectedProduct ? selectedProduct.stock + parsedQty : 0;
  const costValue = selectedProduct ? parsedQty * selectedProduct.cost : 0;
  const requiresApproval = costValue > approvalThreshold || !isAdmin;

  const handleRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    if (parsedQty < 1) {
      setRestockMsg({ type: 'err', text: 'Enter a valid quantity of at least 1.' });
      return;
    }
    setSubmittingRestock(true);
    setRestockMsg(null);
    try {
      const result = await restockProductTransaction({
        productId: selectedProduct.id,
        qtyToAdd: parsedQty,
        reason: reason.trim() || 'Supplier delivery',
        actor: currentUser,
        approvalThreshold,
      });
      setRestockMsg({
        type: 'ok',
        text: result.requiresApproval
          ? `Submitted approval request for +${parsedQty} ${selectedProduct.name} (cost ${formatINR(result.costValue)}).`
          : `Added +${parsedQty} units to ${selectedProduct.name}. Stock updated live.`,
      });
      setQtyToAdd('10');
    } catch (err) {
      setRestockMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to submit restock.',
      });
    } finally {
      setSubmittingRestock(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) {
      setProductMsg({ type: 'err', text: 'Product name is required.' });
      return;
    }
    setCreatingProduct(true);
    setProductMsg(null);
    try {
      const created = await createProduct(
        {
          name: prodName.trim(),
          category: prodCategory,
          price: Number(prodPrice) || 0,
          cost: Number(prodCost) || 0,
          stock: Math.max(0, Math.floor(Number(prodStock) || 0)),
          imageUrl: prodImageUrl.trim(),
          description: prodDesc.trim(),
          status: 'active',
        },
        currentUser
      );
      setProductMsg({ type: 'ok', text: `Created "${created.name}" successfully.` });
      setProdName('');
      setProdPrice('');
      setProdCost('');
      setProdStock('10');
      setProdImageUrl('');
      setProdDesc('');
    } catch (err) {
      setProductMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not create product.',
      });
    } finally {
      setCreatingProduct(false);
    }
  };

  return (
    <div className="flex flex-col gap-section min-w-0">
      <div className="min-w-0">
        <h1 className="font-headline text-headline-lg text-on-surface">Restock &amp; Products</h1>
        <p className="font-body text-body-md text-on-surface-variant">
          Replenish inventory stock with atomic tracking{isAdmin ? ' and add new SKUs to the catalog.' : '. Additions require Admin approval.'}
        </p>
      </div>

      <div className={`grid grid-cols-1 ${isAdmin ? 'lg:grid-cols-2' : ''} gap-6 min-w-0`}>
        {/* Restock / Add Stock Form */}
        <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-4 min-w-0">
          <div className="flex items-center gap-2">
            <Icon name="add_business" className="text-[22px] text-primary" />
            <h2 className="font-headline text-title-md text-on-surface">Restock / Add Stock</h2>
          </div>

          <form onSubmit={handleRestockSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="restock-product" className="font-label text-label-md text-on-surface">
                Product
              </label>
              <select
                id="restock-product"
                value={selectedProduct?.id || ''}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              >
                {activeProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.stock} in stock · cost {formatINR(p.cost)})
                  </option>
                ))}
              </select>
            </div>

            {selectedProduct && (
              <div className="rounded-lg bg-surface-container-low border border-outline-variant p-3.5 grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <p className="font-label text-label-sm text-on-surface-variant">Current stock</p>
                  <p className="font-headline text-title-md text-on-surface tabular-nums">
                    {selectedProduct.stock}
                  </p>
                </div>
                <div>
                  <p className="font-label text-label-sm text-on-surface-variant">Stock preview</p>
                  <p className="font-headline text-title-md text-primary tabular-nums">
                    {selectedProduct.stock} → {projectedStock}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <p className="font-label text-label-sm text-on-surface-variant">Cost value</p>
                  <p className="font-headline text-title-md text-on-surface tabular-nums">
                    {formatINR(costValue)}
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="restock-qty" className="font-label text-label-md text-on-surface">
                  Quantity to add
                </label>
                <input
                  id="restock-qty"
                  type="number"
                  min={1}
                  required
                  value={qtyToAdd}
                  onChange={(e) => setQtyToAdd(e.target.value)}
                  className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="restock-reason" className="font-label text-label-md text-on-surface">
                  Reason
                </label>
                <input
                  id="restock-reason"
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Supplier delivery, PO #..."
                  className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            {requiresApproval && selectedProduct && parsedQty > 0 && (
              <div className="rounded-lg bg-warning-container border border-warning px-3.5 py-2.5 flex items-start gap-2 text-on-warning-container">
                <Icon name="warning" className="text-[18px] shrink-0 mt-0.5" />
                <p className="font-body text-body-sm">
                  {!isAdmin
                    ? 'Worker stock additions are sent to the Admin Approvals Queue before stock changes.'
                    : `Cost value (${formatINR(costValue)}) exceeds approval threshold (${formatINR(approvalThreshold)}). This will be queued for Admin Approval.`}
                </p>
              </div>
            )}

            {restockMsg && (
              <div
                role="status"
                className={`rounded-lg px-3.5 py-2.5 font-body text-body-sm border ${
                  restockMsg.type === 'ok'
                    ? 'bg-success-container border-success text-on-success-container'
                    : 'bg-error-container border-error text-on-error-container'
                }`}
              >
                {restockMsg.text}
              </div>
            )}

            <button
              type="submit"
              disabled={submittingRestock || !selectedProduct}
              className="min-h-[44px] px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-primary-dark disabled:opacity-60 font-label text-label-lg inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Icon name="inventory" className="text-[18px]" />
              <span>
                {submittingRestock
                  ? 'Submitting...'
                  : requiresApproval
                  ? 'Submit for Approval'
                  : 'Add Stock Now'}
              </span>
            </button>
          </form>
        </section>

        {/* Admin-only Add New Product Form */}
        {isAdmin && (
          <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-4 min-w-0">
            <div className="flex items-center gap-2">
              <Icon name="add_box" className="text-[22px] text-primary" />
              <h2 className="font-headline text-title-md text-on-surface">Add New Product</h2>
            </div>

            <form onSubmit={handleCreateProduct} className="flex flex-col gap-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="prod-name" className="font-label text-label-md text-on-surface">
                    Product name
                  </label>
                  <input
                    id="prod-name"
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="e.g. ORA Pulse Band Pro"
                    className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="prod-cat" className="font-label text-label-md text-on-surface">
                    Category
                  </label>
                  <select
                    id="prod-cat"
                    value={prodCategory}
                    onChange={(e) => setProdCategory(e.target.value as ProductCategory)}
                    className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="prod-stock" className="font-label text-label-md text-on-surface">
                    Opening stock
                  </label>
                  <input
                    id="prod-stock"
                    type="number"
                    min={0}
                    required
                    value={prodStock}
                    onChange={(e) => setProdStock(e.target.value)}
                    className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="prod-price" className="font-label text-label-md text-on-surface">
                    Price (₹)
                  </label>
                  <input
                    id="prod-price"
                    type="number"
                    min={0}
                    required
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    placeholder="19999"
                    className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="prod-cost" className="font-label text-label-md text-on-surface">
                    Cost (₹)
                  </label>
                  <input
                    id="prod-cost"
                    type="number"
                    min={0}
                    required
                    value={prodCost}
                    onChange={(e) => setProdCost(e.target.value)}
                    placeholder="14000"
                    className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                  <label htmlFor="prod-img" className="font-label text-label-md text-on-surface">
                    Image URL (optional)
                  </label>
                  <input
                    id="prod-img"
                    type="url"
                    value={prodImageUrl}
                    onChange={(e) => setProdImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="min-h-[44px] rounded border border-outline bg-surface-container-lowest px-3 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
                <div className="w-16 h-16 rounded-lg overflow-hidden border border-outline-variant bg-surface-container-low shrink-0 mt-5">
                  <SafeImage
                    src={prodImageUrl}
                    alt={prodName || 'Product preview'}
                    fallbackIcon={categoryIconName(prodCategory)}
                    className="w-full h-full border-0"
                    iconSizeClass="text-[28px]"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="prod-desc" className="font-label text-label-md text-on-surface">
                  Description
                </label>
                <textarea
                  id="prod-desc"
                  rows={2}
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  placeholder="Short product summary for catalog and invoices..."
                  className="rounded border border-outline bg-surface-container-lowest px-3 py-2 font-body text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              {productMsg && (
                <div
                  role="status"
                  className={`rounded-lg px-3.5 py-2.5 font-body text-body-sm border ${
                    productMsg.type === 'ok'
                      ? 'bg-success-container border-success text-on-success-container'
                      : 'bg-error-container border-error text-on-error-container'
                  }`}
                >
                  {productMsg.text}
                </div>
              )}

              <button
                type="submit"
                disabled={creatingProduct}
                className="min-h-[44px] px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-primary-dark disabled:opacity-60 font-label text-label-lg inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Icon name="add_circle" className="text-[18px]" />
                <span>{creatingProduct ? 'Saving...' : 'Create Product'}</span>
              </button>
            </form>
          </section>
        )}
      </div>

      {/* Recent Stock Movements */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-3 min-w-0">
        <h2 className="font-headline text-title-md text-on-surface">Recent Stock Movements</h2>
        {movements.length === 0 ? (
          <p className="font-body text-body-sm text-on-surface-variant py-3">
            No stock movements recorded yet.
          </p>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="flex flex-col gap-2.5 md:hidden">
              {movements.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg bg-surface-container-low border border-outline-variant p-3 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-label text-label-lg text-on-surface truncate">
                      {m.productName || m.productId}
                    </p>
                    <span
                      className={`font-label text-label-md tabular-nums whitespace-nowrap ${
                        m.change >= 0 ? 'text-success' : 'text-error'
                      }`}
                    >
                      {m.change >= 0 ? `+${m.change}` : m.change}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-on-surface-variant">{m.reason}</p>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="font-body text-body-sm text-on-surface-variant">
                      {formatDateTime(m.createdAt)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-label text-label-sm ${
                        m.status === 'approved'
                          ? 'bg-success-container text-on-success-container'
                          : m.status === 'pending'
                          ? 'bg-warning-container text-on-warning-container'
                          : 'bg-error-container text-on-error-container'
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant text-on-surface-variant">
                    <th className="py-2.5 pr-4 font-label text-label-sm uppercase tracking-wider">Product</th>
                    <th className="py-2.5 px-3 font-label text-label-sm uppercase tracking-wider text-right">Change</th>
                    <th className="py-2.5 px-3 font-label text-label-sm uppercase tracking-wider">Reason</th>
                    <th className="py-2.5 px-3 font-label text-label-sm uppercase tracking-wider">Status</th>
                    <th className="py-2.5 pl-3 font-label text-label-sm uppercase tracking-wider text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {movements.map((m) => (
                    <tr key={m.id}>
                      <td className="py-3 pr-4 font-label text-label-md text-on-surface">
                        {m.productName || m.productId}
                      </td>
                      <td
                        className={`py-3 px-3 font-label text-label-md text-right tabular-nums ${
                          m.change >= 0 ? 'text-success' : 'text-error'
                        }`}
                      >
                        {m.change >= 0 ? `+${m.change}` : m.change}
                      </td>
                      <td className="py-3 px-3 font-body text-body-md text-on-surface-variant">
                        {m.reason}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full font-label text-label-sm ${
                            m.status === 'approved'
                              ? 'bg-success-container text-on-success-container'
                              : m.status === 'pending'
                              ? 'bg-warning-container text-on-warning-container'
                              : 'bg-error-container text-on-error-container'
                          }`}
                        >
                          {m.status}
                        </span>
                      </td>
                      <td className="py-3 pl-3 font-body text-body-sm text-on-surface-variant text-right tabular-nums whitespace-nowrap">
                        {formatDateTime(m.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
