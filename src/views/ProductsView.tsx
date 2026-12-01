import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { AppData, Product, ProductCategory } from '../types';
import { CATEGORY_LABELS, getStrings } from '../i18n/translations';
import { filterByPeriod } from '../utils/excelExport';
import {
  formatCurrency,
  formatKg,
  formatShortDate,
  formatSyp,
  formatWeightLabel,
  unitWeightToKg,
} from '../utils/format';
import { calculateProjectedDemand } from '../utils/routeOptimizer';

interface ProductsViewProps {
  data: AppData;
  onAddProduct: (prefill?: { name: string; category: ProductCategory }) => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onOpenStockPurchase: (productId?: string) => void;
}

type SubView = 'catalog' | 'forecast' | 'log';
type Horizon = 'week' | 'month' | 'year';

export const ProductsView: React.FC<ProductsViewProps> = ({
  data,
  onAddProduct,
  onEditProduct,
  onDeleteProduct,
  onOpenStockPurchase,
}) => {
  const lang = data.settings.language;
  const isAr = lang === 'ar';
  const t = getStrings(lang);
  const rate = data.settings.usdToSypRate;

  const [subTab, setSubTab] = useState<SubView>('catalog');
  const [horizon, setHorizon] = useState<Horizon>('week');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');

  const horizonDays = horizon === 'week' ? 7 : horizon === 'month' ? 30 : 365;
  const horizonLabel =
    horizon === 'week'
      ? isAr
        ? 'أسبوعي'
        : 'Weekly'
      : horizon === 'month'
      ? isAr
        ? 'شهري'
        : 'Monthly'
      : isAr
      ? 'سنوي'
      : 'Yearly';

  const projectedDemand = useMemo(
    () => calculateProjectedDemand(data.clients, data.products, horizonDays),
    [data.clients, data.products, horizonDays]
  );

  const periodMovements = useMemo(
    () => filterByPeriod(data.stockMovements, horizon),
    [data.stockMovements, horizon]
  );
  const periodSales = useMemo(() => filterByPeriod(data.sales, horizon), [data.sales, horizon]);

  const inventoryStats = useMemo(() => {
    const totalStockValue = data.products.reduce(
      (sum, p) => sum + p.stockQty * p.purchaseCost,
      0
    );
    const totalStockKg = data.products.reduce(
      (sum, p) => sum + p.stockQty * unitWeightToKg(p.weightValue, p.weightUnit),
      0
    );
    const lowStockCount = data.products.filter((p) => p.stockQty <= p.lowStockThreshold).length;
    const uniqueNames = new Set(data.products.map((p) => p.name.trim().toLowerCase())).size;
    return { totalStockValue, totalStockKg, lowStockCount, uniqueNames };
  }, [data.products]);

  // Group products by product name so e.g. Cow Ghee shows 1 kg, 2 kg variants together!
  const groupedProducts = useMemo(() => {
    const filtered =
      categoryFilter === 'ALL'
        ? data.products
        : data.products.filter((p) => p.category === categoryFilter);

    const map = new Map<
      string,
      { name: string; category: ProductCategory; variants: Product[] }
    >();
    for (const p of filtered) {
      const key = p.name.trim().toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.variants.push(p);
      } else {
        map.set(key, { name: p.name, category: p.category, variants: [p] });
      }
    }
    return Array.from(map.values()).map((g) => ({
      ...g,
      variants: g.variants.sort(
        (a, b) =>
          unitWeightToKg(a.weightValue, a.weightUnit) -
          unitWeightToKg(b.weightValue, b.weightUnit)
      ),
    }));
  }, [data.products, categoryFilter]);

  const productMetrics = useMemo(() => {
    return data.products.map((product) => {
      const soldUnits = periodSales.reduce(
        (sum, s) =>
          sum +
          s.items
            .filter((i) => i.productId === product.id)
            .reduce((q, i) => q + i.quantity, 0),
        0
      );
      const boughtUnits = periodMovements
        .filter((m) => m.type === 'purchase' && m.productId === product.id)
        .reduce((sum, m) => sum + m.quantityDelta, 0);
      const demand = projectedDemand.get(product.id);
      const expectedUnits = Math.ceil(demand?.expectedUnits ?? 0);
      const buyGap = Math.max(0, expectedUnits - product.stockQty);
      const stockKg = product.stockQty * unitWeightToKg(product.weightValue, product.weightUnit);
      const isLow = product.stockQty <= product.lowStockThreshold;
      return { product, soldUnits, boughtUnits, expectedUnits, buyGap, stockKg, isLow };
    });
  }, [data.products, periodSales, periodMovements, projectedDemand]);

  const categories: ProductCategory[] = ['Ghee', 'Cooking Oil', 'Rice & Grains', 'Dairy', 'Other'];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {isAr ? 'المنتجات والأحجام والمخزون' : 'Products, Sizes & Inventory'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {isAr
              ? 'أضف منتجاتك (مثل سمنة بقري 1kg و2kg أو حليب) وعدّل أسعارها بالدولار والليرة وتابع المخزون.'
              : 'Manage product names & sizes (e.g. Cow Ghee 1 kg, 2 kg, or Milk), USD/SYP pricing, and stock levels.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={data.products.length === 0}
            onClick={() => onOpenStockPurchase()}
            className="min-h-[44px] px-4 rounded-xl bg-[#C9973E] text-[#0C1A2B] text-xs sm:text-sm font-semibold hover:bg-[#DFB464] disabled:opacity-40 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowDownLeft className="w-4 h-4" />
            <span>{isAr ? 'شراء مخزون' : 'Buy Stock'}</span>
          </button>
          <button
            type="button"
            onClick={() => onAddProduct()}
            className="min-h-[44px] px-4 rounded-xl bg-[#13263E] text-white text-xs sm:text-sm font-semibold hover:bg-[#1B3454] inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{isAr ? 'منتج جديد' : 'Add Product'}</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'أنواع المنتجات والأحجام' : 'Product Lines & Sizes'}</p>
          <p className="text-xl font-mono-num font-semibold text-slate-900 mt-1">
            {inventoryStats.uniqueNames} · {data.products.length}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAr ? 'منتج رئيسي / حجم متوفر' : 'products / size variants'}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'قيمة المخزون الحالي' : 'On-Hand Stock Value'}</p>
          <p className="text-xl font-mono-num font-semibold text-slate-900 mt-1">
            {formatCurrency(inventoryStats.totalStockValue, '$')}
          </p>
          <p className="text-xs font-mono-num text-slate-500 mt-0.5">
            {formatSyp(inventoryStats.totalStockValue * rate, lang)}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'إجمالي الوزن المتوفر' : 'Total Stock Weight'}</p>
          <p className="text-xl font-mono-num font-semibold text-slate-900 mt-1">
            {formatKg(inventoryStats.totalStockKg, lang)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">{isAr ? 'جاهز للتحميل بالسيارة' : 'ready for vehicle load'}</p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'تنبيهات انخفاض المخزون' : 'Low Stock Watch'}</p>
          <p
            className={`text-xl font-mono-num font-semibold mt-1 ${
              inventoryStats.lowStockCount > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {inventoryStats.lowStockCount}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAr ? 'بحاجة لإعادة تعبئة' : 'at or below threshold'}
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-slate-200/70 self-start">
          {(
            [
              { id: 'catalog', label: isAr ? 'المنتجات والأحجام' : 'Products & Sizes' },
              { id: 'forecast', label: isAr ? 'المخزون والطلب المتوقع' : 'Stock & Demand' },
              {
                id: 'log',
                label: isAr
                  ? `حركة المخزون (${data.stockMovements.length})`
                  : `Stock Log (${data.stockMovements.length})`,
              },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                subTab === item.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {subTab === 'catalog' && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <button
              type="button"
              onClick={() => setCategoryFilter('ALL')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                categoryFilter === 'ALL'
                  ? 'bg-[#13263E] text-white'
                  : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              {isAr ? 'الكل' : 'All'}
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[#13263E] text-white'
                    : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                {CATEGORY_LABELS[lang][cat]}
              </button>
            ))}
          </div>
        )}

        {subTab === 'forecast' && (
          <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200 self-start">
            {(
              [
                { id: 'week', label: isAr ? 'احتياج أسبوعي' : 'Weekly Need' },
                { id: 'month', label: isAr ? 'احتياج شهري' : 'Monthly Need' },
                { id: 'year', label: isAr ? 'احتياج سنوي' : 'Yearly Need' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setHorizon(opt.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  horizon === opt.id ? 'bg-[#13263E] text-white' : 'text-slate-600'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* VIEW 1: GROUPED PRODUCTS & SIZES CATALOG */}
      {subTab === 'catalog' && (
        groupedProducts.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-3">
            <Package className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-900">
              {isAr ? 'لا توجد منتجات في هذا التصنيف بعد' : 'No products in this category yet'}
            </p>
            <button
              type="button"
              onClick={() => onAddProduct()}
              className="min-h-[44px] px-4 rounded-xl bg-[#13263E] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'إضافة أول منتج' : 'Add First Product'}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {groupedProducts.map((group) => (
              <section
                key={group.name}
                className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden flex flex-col"
              >
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#9C6F1E]">
                      {CATEGORY_LABELS[lang][group.category]}
                    </p>
                    <h2 className="text-base font-semibold text-slate-900 truncate">
                      {group.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onAddProduct({ name: group.name, category: group.category })
                    }
                    className="min-h-[38px] px-3 rounded-xl bg-[#F7EFE0] hover:bg-[#EFE0C2] text-xs font-semibold text-[#13263E] inline-flex items-center gap-1 shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isAr ? 'إضافة حجم' : 'Add Size'}</span>
                  </button>
                </div>

                <div className="divide-y divide-slate-100">
                  {group.variants.map((v) => {
                    const isLow = v.stockQty <= v.lowStockThreshold;
                    const profit = v.defaultPrice - v.purchaseCost;
                    return (
                      <div key={v.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-baseline gap-2 flex-wrap">
                            <span className="font-mono-num text-sm font-bold text-[#13263E]">
                              {formatWeightLabel(v.weightValue, v.weightUnit)}
                            </span>
                            <span className="text-xs text-slate-400">·</span>
                            <span
                              className={`text-xs font-mono-num font-semibold ${
                                isLow ? 'text-amber-700' : 'text-slate-700'
                              }`}
                            >
                              {v.stockQty} {t.units} {isLow ? `(${t.lowStock})` : ''}
                            </span>
                          </div>
                          <p className="text-xs font-mono-num text-slate-600">
                            {isAr ? 'شراء' : 'Cost'} {formatCurrency(v.purchaseCost, '$')} ·{' '}
                            {isAr ? 'بيع' : 'Sell'}{' '}
                            <span className="font-semibold text-slate-900">
                              {formatCurrency(v.defaultPrice, '$')}
                            </span>{' '}
                            ({formatSyp(v.defaultPrice * rate, lang)}) ·{' '}
                            <span className="text-emerald-700 font-semibold">
                              +{formatCurrency(profit, '$')}
                            </span>
                          </p>
                          {v.notes && <p className="text-[11px] text-slate-400">{v.notes}</p>}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenStockPurchase(v.id)}
                            className="min-h-[38px] px-3 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                          >
                            {isAr ? 'تعبئة' : 'Restock'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditProduct(v)}
                            aria-label={`${t.edit} ${v.name}`}
                            className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-600 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProduct(v.id)}
                            aria-label={`${t.delete} ${v.name}`}
                            className="min-h-[38px] min-w-[38px] rounded-lg border border-red-100 hover:bg-red-50 flex items-center justify-center text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )
      )}

      {/* VIEW 2: STOCK & DEMAND FORECAST */}
      {subTab === 'forecast' && (
        <div className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-start border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs text-slate-500 bg-slate-50/70">
                  <th className="py-3.5 px-5 font-semibold text-start">{isAr ? 'المنتج والحجم' : 'Product & Size'}</th>
                  <th className="py-3.5 px-4 font-semibold text-end">{isAr ? 'بالمخزون' : 'In Stock'}</th>
                  <th className="py-3.5 px-4 font-semibold text-end">{isAr ? 'مشتريات / مبيعات' : 'Bought / Sold'}</th>
                  <th className="py-3.5 px-4 font-semibold text-end">
                    {isAr ? `الاحتياج (${horizonLabel})` : `${horizonLabel} Need`}
                  </th>
                  <th className="py-3.5 px-5 font-semibold text-end">{isAr ? 'الإجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {productMetrics.map(
                  ({ product, soldUnits, boughtUnits, expectedUnits, buyGap, stockKg, isLow }) => (
                    <tr key={product.id} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-slate-900">{product.name}</p>
                        <p className="text-xs text-slate-500">
                          {formatWeightLabel(product.weightValue, product.weightUnit)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-end font-mono-num">
                        <p className={`font-semibold ${isLow ? 'text-amber-700' : 'text-slate-900'}`}>
                          {product.stockQty} {t.units}
                        </p>
                        <p className="text-xs text-slate-500">{formatKg(stockKg, lang)}</p>
                      </td>
                      <td className="py-3.5 px-4 text-end font-mono-num text-xs">
                        <p className="text-emerald-700">+{boughtUnits}</p>
                        <p className="text-slate-600">-{soldUnits}</p>
                      </td>
                      <td className="py-3.5 px-4 text-end font-mono-num">
                        <p className="font-medium text-slate-900">{expectedUnits}</p>
                        <p className={`text-xs font-semibold ${buyGap > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                          {buyGap > 0
                            ? isAr
                              ? `اشترِ ${buyGap} إضافي`
                              : `Buy ${buyGap} more`
                            : isAr
                            ? 'المخزون كافٍ'
                            : 'Covered'}
                        </p>
                      </td>
                      <td className="py-3.5 px-5 text-end">
                        <button
                          type="button"
                          onClick={() => onOpenStockPurchase(product.id)}
                          className="min-h-[38px] px-3 rounded-lg bg-[#F7EFE0] hover:bg-[#EFE0C2] text-xs font-semibold text-[#13263E] cursor-pointer"
                        >
                          {isAr ? 'شراء' : 'Restock'}
                        </button>
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 3: STOCK MOVEMENT LOG */}
      {subTab === 'log' && (
        <div className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden divide-y divide-slate-100">
          {data.stockMovements.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">{t.noResults}</p>
          ) : (
            data.stockMovements.slice(0, 60).map((mov) => {
              const isIn = mov.quantityDelta > 0;
              const movRate = mov.exchangeRateAtMovement || rate;
              return (
                <div key={mov.id} className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        mov.type === 'purchase'
                          ? 'bg-emerald-50 text-emerald-700'
                          : mov.type === 'sale'
                          ? 'bg-slate-100 text-slate-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {mov.type === 'purchase' ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : mov.type === 'sale' ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : (
                        <RefreshCw className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {mov.productName} ({mov.weightLabel})
                      </p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {formatShortDate(mov.date, lang)} · {mov.counterparty} · {t.rateAtSale}:{' '}
                        <span className="font-mono-num">{movRate.toLocaleString()}</span>
                      </p>
                    </div>
                  </div>
                  <div className="text-end shrink-0 font-mono-num">
                    <p className={`text-sm font-semibold ${isIn ? 'text-emerald-700' : 'text-slate-900'}`}>
                      {isIn ? '+' : ''}
                      {mov.quantityDelta} {t.units}
                    </p>
                    <p className="text-xs text-slate-600">
                      {formatCurrency(mov.totalAmount, '$')} ·{' '}
                      {formatSyp(mov.totalAmountSyp || mov.totalAmount * movRate, lang)}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
