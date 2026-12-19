import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { SafeImage } from '../components/SafeImage';
import {
  CartItem,
  Customer,
  GSTIN_REGEX,
  Product,
  PRODUCT_CATEGORIES,
  ProductCategory,
  ShopSettings,
  UserRole,
} from '../types';
import { LOW_STOCK_THRESHOLD } from '../utils/analytics';
import { calcExGstAndTax, categoryIconName, formatINR } from '../utils/format';

interface CatalogScreenProps {
  products: Product[];
  cart: CartItem[];
  role: UserRole;
  settings: ShopSettings;
  userEmail: string;
  userName: string;
  initialSearch?: string;
  initialCategory?: ProductCategory | 'All';
  initialProductId?: string;
  onAddToCart: (productId: string, qty: number) => void;
  onUpdateCartQty: (productId: string, qty: number) => void;
  onRemoveFromCart: (productId: string) => void;
  onPlaceOrder: (customer: Omit<Customer, 'id'>) => Promise<void>;
}

export const CatalogScreen: React.FC<CatalogScreenProps> = ({
  products,
  cart,
  role,
  settings,
  userEmail,
  userName,
  initialSearch = '',
  initialCategory = 'All',
  initialProductId,
  onAddToCart,
  onUpdateCartQty,
  onRemoveFromCart,
  onPlaceOrder,
}) => {
  const isStaff = role === 'admin' || role === 'worker';
  const activeProducts = useMemo(() => products.filter((p) => p.status === 'active'), [products]);

  const [searchTerm, setSearchTerm] = useState(initialSearch);
  const [category, setCategory] = useState<ProductCategory | 'All'>(initialCategory);
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc'>('featured');
  const [selectedId, setSelectedId] = useState<string>(initialProductId || activeProducts[0]?.id || '');
  const [detailQty, setDetailQty] = useState(1);

  // Checkout state
  const [customerType, setCustomerType] = useState<'retail' | 'business'>('business');
  const [retailName, setRetailName] = useState(userName || '');
  const [retailEmail, setRetailEmail] = useState(userEmail || '');
  const [businessName, setBusinessName] = useState('');
  const [gstin, setGstin] = useState('');
  const [contact, setContact] = useState('');
  const [address, setAddress] = useState('');
  const [paymentTerms, setPaymentTerms] = useState<'Due on receipt' | 'Net 15' | 'Net 30'>('Net 15');

  const [isPlacing, setIsPlacing] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [checkoutSuccess, setCheckoutSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (initialProductId) setSelectedId(initialProductId);
  }, [initialProductId]);

  useEffect(() => {
    if (!selectedId && activeProducts.length > 0) {
      setSelectedId(activeProducts[0].id);
    }
  }, [activeProducts, selectedId]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = activeProducts.filter((p) => {
      const catOk = category === 'All' || p.category === category;
      const searchOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return catOk && searchOk;
    });
    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price-desc') return [...list].sort((a, b) => b.price - a.price);
    return list;
  }, [activeProducts, searchTerm, category, sortBy]);

  const selectedProduct = activeProducts.find((p) => p.id === selectedId) || filteredProducts[0];

  useEffect(() => {
    setDetailQty(1);
  }, [selectedProduct?.id]);

  const cartLines = useMemo(() => {
    return cart
      .map((item) => {
        const product = activeProducts.find((p) => p.id === item.productId);
        if (!product) return null;
        return { item, product, lineTotal: product.price * item.qty };
      })
      .filter((x): x is { item: CartItem; product: Product; lineTotal: number } => Boolean(x));
  }, [cart, activeProducts]);

  const grandTotal = cartLines.reduce((acc, l) => acc + l.lineTotal, 0);
  const { exGst, tax } = calcExGstAndTax(grandTotal, settings.gstRate);
  const totalItems = cart.reduce((acc, c) => acc + c.qty, 0);
  const exceedsThreshold = grandTotal > settings.approvalThreshold;

  const gstinValid = customerType === 'retail' || GSTIN_REGEX.test(gstin.trim().toUpperCase());

  const handlePlaceOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    setCheckoutSuccess(null);

    if (cartLines.length === 0) {
      setCheckoutError('Add at least one item to your cart before placing an order.');
      return;
    }

    if (customerType === 'retail') {
      if (!retailName.trim() || !retailEmail.trim()) {
        setCheckoutError('Please enter both customer name and email.');
        return;
      }
    } else {
      if (!businessName.trim() || !contact.trim() || !address.trim()) {
        setCheckoutError('Please complete business name, contact, and full address.');
        return;
      }
      if (!GSTIN_REGEX.test(gstin.trim().toUpperCase())) {
        setCheckoutError('Invalid GSTIN format. Expected 15-character code like 22AAAAA0000A1Z5.');
        return;
      }
    }

    setIsPlacing(true);
    try {
      await onPlaceOrder(
        customerType === 'retail'
          ? {
              type: 'retail',
              name: retailName.trim(),
              email: retailEmail.trim(),
              phone: contact.trim(),
              businessName: '',
              gstin: '',
              address: address.trim(),
              paymentTerms: 'Due on receipt',
            }
          : {
              type: 'business',
              name: contact.trim(),
              email: retailEmail.trim(),
              phone: contact.trim(),
              businessName: businessName.trim(),
              gstin: gstin.trim().toUpperCase(),
              address: address.trim(),
              paymentTerms,
            }
      );
      setCheckoutSuccess(
        exceedsThreshold || role !== 'admin'
          ? 'Order submitted and queued for Admin approval.'
          : 'Order placed successfully and stock updated.'
      );
      setBusinessName('');
      setGstin('');
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Failed to place order.');
    } finally {
      setIsPlacing(false);
    }
  };

  const renderStockBadge = (stock: number) => {
    const isOut = stock <= 0;
    const isLow = stock > 0 && stock <= LOW_STOCK_THRESHOLD;
    // Client ("User"): ONLY "In stock" or "Out of stock" — NEVER exact stock number in DOM
    const label = isStaff
      ? isOut
        ? 'Out of stock'
        : isLow
          ? `Low: ${stock} left`
          : 'In stock'
      : isOut
        ? 'Out of stock'
        : 'In stock';
    const cls = isOut
      ? 'bg-error-container text-on-error-container'
      : isStaff && isLow
        ? 'bg-warning-container text-on-warning-container'
        : 'bg-success-container text-on-success-container';
    return (
      <span
        className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-md whitespace-nowrap ${
          isStaff ? 'tabular-nums' : ''
        } ${cls}`}
      >
        {label}
      </span>
    );
  };

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-8 min-w-0">
      {/* Header + Cart Anchor */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Catalog &amp; Checkout
          </h1>
          <p className="font-body text-body-sm text-on-surface-variant">
            Browse products, inspect availability, and place retail or B2B GST orders.
          </p>
        </div>
        <a
          href="#cart-checkout"
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-dark transition-colors shrink-0"
        >
          <Icon name="shopping_cart" className="text-[18px]" />
          <span className="font-label text-label-lg">Cart</span>
          <span className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-surface-container-lowest text-primary font-label text-label-sm tabular-nums">
            {totalItems}
          </span>
        </a>
      </div>

      {/* Filter Toolbar */}
      <section
        aria-label="Catalog Filters"
        className="bg-surface-container-lowest border border-outline-variant rounded-xl p-4 flex flex-col gap-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-8 relative">
            <Icon
              name="search"
              className="text-[20px] text-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search catalog by product name or ID..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded bg-surface-container-low border border-outline-variant text-body-md text-on-surface"
            />
          </div>
          <div className="md:col-span-4">
            <select
              aria-label="Sort products"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'featured' | 'price-asc' | 'price-desc')}
              className="w-full min-h-[44px] px-3 py-2 rounded bg-surface-container-low border border-outline-variant text-body-md text-on-surface"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCategory('All')}
            className={`min-h-[36px] px-3 py-1 rounded-full font-label text-label-md transition-colors ${
              category === 'All'
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container'
            }`}
          >
            All
          </button>
          {PRODUCT_CATEGORIES.map((c) => (
            <button
              key={c.name}
              type="button"
              onClick={() => setCategory(c.name)}
              className={`min-h-[36px] px-3 py-1 rounded-full font-label text-label-md transition-colors ${
                category === c.name
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </section>

      {/* Catalog Grid + Product Detail Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
          {filteredProducts.length === 0 ? (
            <div className="sm:col-span-2 bg-surface-container-lowest border border-outline-variant rounded-xl p-6 text-center text-on-surface-variant">
              No matching products found.
            </div>
          ) : (
            filteredProducts.map((p) => {
              const isSelected = selectedProduct?.id === p.id;
              return (
                <article
                  key={p.id}
                  onClick={() => setSelectedId(p.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(p.id);
                    }
                  }}
                  className={`bg-surface-container-lowest rounded-lg p-4 flex flex-col gap-3 cursor-pointer transition-colors min-w-0 ${
                    isSelected
                      ? 'border-2 border-primary'
                      : 'border border-outline-variant hover:border-primary/60'
                  }`}
                >
                  <SafeImage
                    src={p.imageUrl}
                    alt={p.name}
                    fallbackIcon={categoryIconName(p.category)}
                    className="w-full h-32 rounded"
                    iconSizeClass="text-[36px]"
                  />
                  <div className="min-w-0">
                    <span className="inline-block px-2 py-0.5 rounded bg-surface-container text-on-surface-variant font-label text-label-sm mb-1">
                      {p.category}
                    </span>
                    <h3 className="font-headline text-title-md text-on-surface truncate">{p.name}</h3>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant">
                    <span className="font-headline text-headline-md text-on-surface tabular-nums">
                      {formatINR(p.price)}
                    </span>
                    {renderStockBadge(p.stock)}
                  </div>
                </article>
              );
            })
          )}
        </div>

        {/* Product Detail View */}
        {selectedProduct && (
          <aside
            aria-label="Product Detail"
            className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-xl p-5 flex flex-col gap-4 lg:sticky lg:top-20 min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-label-md text-primary">Product Detail</span>
              {isStaff ? (
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-label text-label-md tabular-nums ${
                    selectedProduct.stock <= 0
                      ? 'bg-error-container text-on-error-container'
                      : selectedProduct.stock <= LOW_STOCK_THRESHOLD
                        ? 'bg-warning-container text-on-warning-container'
                        : 'bg-success-container text-on-success-container'
                  }`}
                >
                  {selectedProduct.stock <= 0
                    ? 'Out of stock'
                    : `In stock (${selectedProduct.stock})`}
                </span>
              ) : (
                renderStockBadge(selectedProduct.stock)
              )}
            </div>

            <SafeImage
              src={selectedProduct.imageUrl}
              alt={selectedProduct.name}
              fallbackIcon={categoryIconName(selectedProduct.category)}
              className="w-full h-44 rounded-lg"
              iconSizeClass="text-[48px]"
            />

            <div>
              <span className="inline-block px-2 py-0.5 rounded bg-surface-container text-on-surface-variant font-label text-label-sm mb-1">
                {selectedProduct.category}
              </span>
              <h2 className="font-headline text-headline-md text-on-surface">
                {selectedProduct.name}
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">
                {selectedProduct.description}
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant">
              <span className="font-headline text-headline-lg text-on-surface tabular-nums">
                {formatINR(selectedProduct.price)}
              </span>
              <div className="inline-flex items-center border border-outline-variant rounded">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  disabled={detailQty <= 1 || selectedProduct.stock <= 0}
                  onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                  className="w-[44px] h-[44px] flex items-center justify-center hover:bg-surface-container-low disabled:opacity-40"
                >
                  <Icon name="remove" className="text-[18px]" />
                </button>
                <span className="w-10 text-center font-label text-label-lg tabular-nums">
                  {selectedProduct.stock <= 0 ? 0 : detailQty}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={selectedProduct.stock <= 0 || detailQty >= selectedProduct.stock}
                  onClick={() => setDetailQty((q) => Math.min(selectedProduct.stock, q + 1))}
                  className="w-[44px] h-[44px] flex items-center justify-center hover:bg-surface-container-low disabled:opacity-40"
                >
                  <Icon name="add" className="text-[18px]" />
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={selectedProduct.stock <= 0}
              onClick={() => onAddToCart(selectedProduct.id, detailQty)}
              className="w-full min-h-[44px] px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-primary-dark font-label text-label-lg disabled:opacity-50 transition-colors"
            >
              {selectedProduct.stock <= 0 ? 'Out of stock' : 'Add to cart'}
            </button>
          </aside>
        )}
      </div>

      {/* Cart & Checkout */}
      <section
        id="cart-checkout"
        aria-labelledby="checkout-heading"
        className="bg-surface-container-lowest border border-outline-variant rounded-xl p-4 md:p-6 flex flex-col gap-6 min-w-0"
      >
        <h2 id="checkout-heading" className="font-headline text-headline-md text-on-surface">
          Cart &amp; Checkout
        </h2>

        {(exceedsThreshold || role !== 'admin') && (
          <div
            role="note"
            className="rounded-lg bg-warning-container border border-warning p-3.5 flex items-start gap-2.5 text-on-warning-container"
          >
            <Icon name="info" className="text-[20px] shrink-0 mt-0.5" />
            <p className="font-body text-body-sm">
              {exceedsThreshold
                ? `Orders above ${formatINR(settings.approvalThreshold)} require Admin approval before stock is deducted and invoice is final.`
                : 'Orders submitted by non-admin accounts are queued for Admin approval before stock is deducted.'}
            </p>
          </div>
        )}

        {checkoutSuccess && (
          <div
            role="status"
            className="rounded-lg bg-success-container border border-success p-3.5 flex items-center gap-2.5 text-on-success-container"
          >
            <Icon name="check_circle" className="text-[20px] shrink-0" />
            <p className="font-label text-label-md">{checkoutSuccess}</p>
          </div>
        )}

        {checkoutError && (
          <div
            role="alert"
            className="rounded-lg bg-error-container border border-error p-3.5 flex items-start gap-2.5 text-on-error-container"
          >
            <Icon name="error" className="text-[20px] shrink-0 mt-0.5" />
            <p className="font-body text-body-sm">{checkoutError}</p>
          </div>
        )}

        <form onSubmit={handlePlaceOrderSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start min-w-0">
          {/* Left: Cart Items + Customer Details */}
          <div className="lg:col-span-7 flex flex-col gap-4 min-w-0">
            {cartLines.length === 0 ? (
              <div className="border border-outline-variant rounded-lg p-6 text-center text-on-surface-variant font-body text-body-sm">
                Your cart is empty. Select a product above and click &ldquo;Add to cart&rdquo;.
              </div>
            ) : (
              <>
                {/* Desktop Cart Table */}
                <div className="hidden md:block border border-outline-variant rounded-lg overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-surface-container-low border-b border-outline-variant">
                      <tr>
                        <th scope="col" className="px-3 py-2.5 font-label text-label-md text-on-surface-variant">Item</th>
                        <th scope="col" className="px-3 py-2.5 font-label text-label-md text-on-surface-variant text-right">Unit Price</th>
                        <th scope="col" className="px-3 py-2.5 font-label text-label-md text-on-surface-variant text-center">Qty</th>
                        <th scope="col" className="px-3 py-2.5 font-label text-label-md text-on-surface-variant text-right">Line Total</th>
                        <th scope="col" className="px-3 py-2.5 font-label text-label-md text-on-surface-variant text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {cartLines.map(({ item, product, lineTotal }) => (
                        <tr key={product.id}>
                          <td className="px-3 py-3 font-label text-label-md text-on-surface">{product.name}</td>
                          <td className="px-3 py-3 font-body text-body-sm text-on-surface text-right tabular-nums">
                            {formatINR(product.price)}
                          </td>
                          <td className="px-3 py-3 text-center">
                            <div className="inline-flex items-center border border-outline-variant rounded">
                              <button
                                type="button"
                                aria-label={`Decrease ${product.name}`}
                                disabled={item.qty <= 1}
                                onClick={() => onUpdateCartQty(product.id, item.qty - 1)}
                                className="w-8 h-8 flex items-center justify-center hover:bg-surface-container-low disabled:opacity-40"
                              >
                                <Icon name="remove" className="text-[16px]" />
                              </button>
                              <span className="w-8 text-center font-label text-label-md tabular-nums">
                                {item.qty}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase ${product.name}`}
                                disabled={item.qty >= product.stock}
                                onClick={() => onUpdateCartQty(product.id, item.qty + 1)}
                                className="w-8 h-8 flex items-center justify-center hover:bg-surface-container-low disabled:opacity-40"
                              >
                                <Icon name="add" className="text-[16px]" />
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-3 font-label text-label-md text-on-surface text-right tabular-nums">
                            {formatINR(lineTotal)}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => onRemoveFromCart(product.id)}
                              className="text-error hover:underline font-label text-label-sm"
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cart Cards */}
                <div className="md:hidden flex flex-col gap-3">
                  {cartLines.map(({ item, product, lineTotal }) => (
                    <article
                      key={product.id}
                      className="border border-outline-variant rounded-lg p-3.5 flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-label text-label-lg text-on-surface">{product.name}</span>
                        <button
                          type="button"
                          onClick={() => onRemoveFromCart(product.id)}
                          className="text-error font-label text-label-sm min-h-[32px] px-2"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center border border-outline-variant rounded">
                          <button
                            type="button"
                            disabled={item.qty <= 1}
                            onClick={() => onUpdateCartQty(product.id, item.qty - 1)}
                            className="w-9 h-9 flex items-center justify-center disabled:opacity-40"
                          >
                            <Icon name="remove" className="text-[16px]" />
                          </button>
                          <span className="w-8 text-center font-label text-label-md tabular-nums">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            disabled={item.qty >= product.stock}
                            onClick={() => onUpdateCartQty(product.id, item.qty + 1)}
                            className="w-9 h-9 flex items-center justify-center disabled:opacity-40"
                          >
                            <Icon name="add" className="text-[16px]" />
                          </button>
                        </div>
                        <span className="font-label text-label-lg text-on-surface tabular-nums">
                          {formatINR(lineTotal)}
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}

            {/* Customer Details */}
            <div className="border border-outline-variant rounded-lg p-4 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-headline text-title-md text-on-surface">Customer Details</h3>
                <div className="inline-flex rounded bg-surface-container-low border border-outline-variant p-1">
                  <button
                    type="button"
                    onClick={() => setCustomerType('retail')}
                    className={`px-3 py-1 rounded font-label text-label-md transition-colors ${
                      customerType === 'retail'
                        ? 'bg-primary text-on-primary'
                        : 'text-on-surface-variant'
                    }`}
                  >
                    Retail
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerType('business')}
                    className={`px-3 py-1 rounded font-label text-label-md transition-colors ${
                      customerType === 'business'
                        ? 'bg-primary text-on-primary'
                        : 'text-on-surface-variant'
                    }`}
                  >
                    Business (B2B)
                  </button>
                </div>
              </div>

              {customerType === 'retail' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-label text-label-md text-on-surface-variant mb-1" htmlFor="ret-name">
                      Customer Name
                    </label>
                    <input
                      id="ret-name"
                      type="text"
                      required
                      value={retailName}
                      onChange={(e) => setRetailName(e.target.value)}
                      placeholder="Full name"
                      className="w-full min-h-[44px] px-3 rounded text-body-md"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-md text-on-surface-variant mb-1" htmlFor="ret-email">
                      Email
                    </label>
                    <input
                      id="ret-email"
                      type="email"
                      required
                      value={retailEmail}
                      onChange={(e) => setRetailEmail(e.target.value)}
                      placeholder="customer@example.com"
                      className="w-full min-h-[44px] px-3 rounded text-body-md"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-label text-label-md text-on-surface-variant mb-1" htmlFor="b2b-name">
                      Business Name
                    </label>
                    <input
                      id="b2b-name"
                      type="text"
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Apex Tech Solutions Pvt Ltd"
                      className="w-full min-h-[44px] px-3 rounded text-body-md"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-md text-on-surface-variant mb-1" htmlFor="b2b-gstin">
                      GSTIN
                    </label>
                    <input
                      id="b2b-gstin"
                      type="text"
                      required
                      value={gstin}
                      onChange={(e) => setGstin(e.target.value.toUpperCase())}
                      placeholder="22AAAAA0000A1Z5"
                      className="w-full min-h-[44px] px-3 rounded text-body-md tabular-nums uppercase"
                    />
                    <p
                      className={`font-body text-body-sm mt-1 ${
                        gstin && !gstinValid ? 'text-error' : 'text-on-surface-variant'
                      }`}
                    >
                      {gstin && !gstinValid
                        ? 'Invalid GSTIN format'
                        : 'Format: 22AAAAA0000A1Z5'}
                    </p>
                  </div>
                  <div>
                    <label className="block font-label text-label-md text-on-surface-variant mb-1" htmlFor="b2b-contact">
                      Contact Name / Phone
                    </label>
                    <input
                      id="b2b-contact"
                      type="text"
                      required
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      placeholder="Rohan Mehta · +91 98450 11223"
                      className="w-full min-h-[44px] px-3 rounded text-body-md"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-md text-on-surface-variant mb-1" htmlFor="b2b-terms">
                      Payment Terms
                    </label>
                    <select
                      id="b2b-terms"
                      value={paymentTerms}
                      onChange={(e) => setPaymentTerms(e.target.value as 'Due on receipt' | 'Net 15' | 'Net 30')}
                      className="w-full min-h-[44px] px-3 rounded text-body-md"
                    >
                      <option value="Due on receipt">Due on receipt</option>
                      <option value="Net 15">Net 15</option>
                      <option value="Net 30">Net 30</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-label text-label-md text-on-surface-variant mb-1" htmlFor="b2b-address">
                      Full Address
                    </label>
                    <input
                      id="b2b-address"
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="42 MG Road, Indiranagar, Bengaluru 560038"
                      className="w-full min-h-[44px] px-3 rounded text-body-md"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Order Summary */}
          <div className="lg:col-span-5 bg-surface-container-low border border-outline-variant rounded-lg p-5 flex flex-col gap-4 min-w-0">
            <h3 className="font-headline text-title-md text-on-surface">Order Summary</h3>
            <div className="flex flex-col gap-2.5 text-body-md">
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant">Subtotal (ex-GST)</span>
                <span className="text-on-surface tabular-nums">{formatINR(exGst)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant">GST included ({settings.gstRate}%)</span>
                <span className="text-on-surface tabular-nums">{formatINR(tax)}</span>
              </div>
              <div className="pt-3 border-t border-outline-variant flex items-center justify-between">
                <span className="font-headline text-title-md text-on-surface">Grand Total</span>
                <span className="font-headline text-headline-lg text-primary tabular-nums">
                  {formatINR(grandTotal)}
                </span>
              </div>
            </div>
            <button
              type="submit"
              disabled={isPlacing || cartLines.length === 0}
              className="w-full min-h-[44px] px-4 py-2.5 rounded bg-primary text-on-primary hover:bg-primary-dark font-label text-label-lg disabled:opacity-50 transition-colors"
            >
              {isPlacing
                ? 'Submitting...'
                : exceedsThreshold || role !== 'admin'
                  ? 'Submit for Approval'
                  : 'Place Order'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
