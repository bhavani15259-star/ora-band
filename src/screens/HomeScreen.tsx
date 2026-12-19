import React, { useState } from 'react';
import { Icon } from '../components/Icon';
import { SafeImage } from '../components/SafeImage';
import { Product, PRODUCT_CATEGORIES, ProductCategory, UserRole } from '../types';
import { LOW_STOCK_THRESHOLD } from '../utils/analytics';
import { categoryIconName, formatINR } from '../utils/format';

interface HomeScreenProps {
  products: Product[];
  role: UserRole;
  onJumpToCatalog: (opts?: { search?: string; category?: ProductCategory | 'All'; productId?: string }) => void;
  onJumpToRestock: (productId: string) => void;
  onSeedData?: () => void;
  isSeeding?: boolean;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  products,
  role,
  onJumpToCatalog,
  onJumpToRestock,
  onSeedData,
  isSeeding,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'All'>('All');

  const isStaff = role === 'admin' || role === 'worker';
  const activeProducts = products.filter((p) => p.status === 'active');

  const filteredProducts = activeProducts.filter((p) => {
    const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const lowStockProducts = activeProducts
    .filter((p) => p.stock <= LOW_STOCK_THRESHOLD)
    .sort((a, b) => a.stock - b.stock);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      onJumpToCatalog({ search: searchTerm.trim(), category: selectedCategory });
    }
  };

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-6 min-w-0">
      {/* Search Bar & Category Chips */}
      <section aria-label="Product Search" className="flex flex-col gap-4">
        <form onSubmit={handleSearchSubmit} className="relative">
          <Icon
            name="search"
            className="text-[20px] text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label="Search laptops, audio, cameras, accessories"
            placeholder="Search laptops, audio, cameras, accessories..."
            className="w-full min-h-[48px] pl-11 pr-24 py-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-body-md text-on-surface placeholder:text-on-surface-variant"
          />
          {searchTerm.trim() && (
            <button
              type="submit"
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[34px] px-3 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-primary-dark"
            >
              Search
            </button>
          )}
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 py-1.5 rounded-full font-label text-label-md transition-colors ${
              selectedCategory === 'All'
                ? 'bg-primary text-on-primary'
                : 'bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low'
            }`}
          >
            <span>All</span>
          </button>
          {PRODUCT_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.name;
            return (
              <button
                key={cat.name}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.name);
                  onJumpToCatalog({ category: cat.name, search: searchTerm.trim() });
                }}
                className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 py-1.5 rounded-full font-label text-label-md transition-colors ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low'
                }`}
              >
                <Icon name={cat.icon} className="text-[18px]" />
                <span>{cat.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Low-Stock Alerts — Strictly Admin & Worker only */}
      {isStaff && lowStockProducts.length > 0 && (
        <section
          aria-labelledby="low-stock-heading"
          className="bg-surface-container-lowest border border-outline-variant rounded-xl p-4 md:p-5 flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Icon name="warning" className="text-[22px] text-warning" />
              <h2 id="low-stock-heading" className="font-headline text-headline-md text-on-surface">
                Low-Stock Alerts
              </h2>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-info-container text-on-info-container font-label text-label-sm">
              {lowStockProducts.length} item{lowStockProducts.length === 1 ? '' : 's'} at or below {LOW_STOCK_THRESHOLD}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {lowStockProducts.slice(0, 6).map((item) => (
              <article
                key={item.id}
                className="bg-surface-container-low border border-outline-variant rounded-lg p-3.5 flex items-center justify-between gap-3 min-w-0"
              >
                <div className="min-w-0">
                  <p className="font-label text-label-lg text-on-surface truncate">{item.name}</p>
                  <p className="font-body text-body-sm text-on-warning-container tabular-nums mt-0.5">
                    {item.stock === 0 ? 'Out of stock' : `${item.stock} left`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToRestock(item.id)}
                  className="shrink-0 min-h-[40px] px-3.5 py-2 rounded bg-primary text-on-primary hover:bg-primary-dark font-label text-label-md transition-colors"
                >
                  Restock
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* New Arrivals */}
      <section aria-labelledby="new-arrivals-heading" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="new-arrivals-heading"
            className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface"
          >
            New Arrivals
          </h2>
          <button
            type="button"
            onClick={() => onJumpToCatalog({ category: selectedCategory })}
            className="font-label text-label-md text-primary hover:underline"
          >
            View full catalog
          </button>
        </div>

        {activeProducts.length === 0 ? (
          <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-8 text-center flex flex-col items-center gap-3">
            <Icon name="inventory_2" className="text-[36px] text-on-surface-variant" />
            <p className="font-headline text-title-md text-on-surface">No products in catalog yet</p>
            <p className="font-body text-body-sm text-on-surface-variant max-w-md">
              {role === 'admin'
                ? 'Load the sample electronics catalog, customers, and orders to get started.'
                : 'Your shop administrator has not published products yet.'}
            </p>
            {role === 'admin' && onSeedData && (
              <button
                type="button"
                disabled={isSeeding}
                onClick={onSeedData}
                className="min-h-[44px] px-4 py-2 rounded bg-primary text-on-primary hover:bg-primary-dark font-label text-label-md disabled:opacity-60"
              >
                {isSeeding ? 'Seeding...' : 'Load Sample Data'}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
            {filteredProducts.map((product) => {
              const isOut = product.stock <= 0;
              const isLow = product.stock > 0 && product.stock <= LOW_STOCK_THRESHOLD;
              // Client ("User"): ONLY "In stock" or "Out of stock" — NEVER exact stock number in DOM
              const badgeLabel = isStaff
                ? isOut
                  ? 'Out of stock'
                  : isLow
                    ? `Low: ${product.stock} left`
                    : 'In stock'
                : isOut
                  ? 'Out of stock'
                  : 'In stock';
              const badgeClass = isOut
                ? 'bg-error-container text-on-error-container'
                : isStaff && isLow
                  ? 'bg-warning-container text-on-warning-container'
                  : 'bg-success-container text-on-success-container';

              return (
                <article
                  key={product.id}
                  onClick={() => onJumpToCatalog({ productId: product.id })}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onJumpToCatalog({ productId: product.id });
                    }
                  }}
                  className="h-full bg-surface-container-lowest border border-outline-variant hover:border-primary rounded-lg p-4 flex flex-col justify-between gap-3 cursor-pointer transition-colors min-w-0"
                >
                  <div className="flex flex-col gap-3">
                    <SafeImage
                      src={product.imageUrl}
                      alt={product.name}
                      fallbackIcon={categoryIconName(product.category)}
                      className="w-full h-36 rounded"
                    />
                    <div className="min-w-0">
                      <span className="inline-block px-2 py-0.5 rounded bg-surface-container text-on-surface-variant font-label text-label-sm mb-1">
                        {product.category}
                      </span>
                      <h3 className="font-headline text-title-md text-on-surface truncate">
                        {product.name}
                      </h3>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant">
                    <span className="font-headline text-headline-md text-on-surface tabular-nums">
                      {formatINR(product.price)}
                    </span>
                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-full font-label text-label-md whitespace-nowrap ${
                        isStaff ? 'tabular-nums' : ''
                      } ${badgeClass}`}
                    >
                      {badgeLabel}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
