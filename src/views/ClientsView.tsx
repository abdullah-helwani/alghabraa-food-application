import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import { AppData, Client } from '../types';
import { getStrings, WINDOW_LABELS } from '../i18n/translations';
import {
  buildGoogleMapsSingleLink,
  buildTelLink,
  buildWhatsAppOrderLink,
  calculateClientOrderMetrics,
  daysDiffFromToday,
  formatCurrency,
  formatDueLabel,
  formatFrequency,
  formatKg,
  formatSyp,
  formatSyrianPhoneDisplay,
  formatWeightLabel,
} from '../utils/format';

interface ClientsViewProps {
  data: AppData;
  onAddClient: () => void;
  onEditClient: (client: Client) => void;
  onDeliverClient: (client: Client) => void;
}

type PeriodFilter = 'ALL' | 'DUE' | 'FAST' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
type SortOption = 'next_due' | 'price_desc' | 'price_asc' | 'profit_desc' | 'name_asc';

export const ClientsView: React.FC<ClientsViewProps> = ({
  data,
  onAddClient,
  onEditClient,
  onDeliverClient,
}) => {
  const lang = data.settings.language;
  const isAr = lang === 'ar';
  const t = getStrings(lang);
  const rate = data.settings.usdToSypRate;

  const [search, setSearch] = useState('');
  const [selectedArea, setSelectedArea] = useState<string>('ALL');
  const [selectedProductId, setSelectedProductId] = useState<string>('ALL');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('ALL');
  const [minPriceUsd, setMinPriceUsd] = useState<string>('');
  const [maxPriceUsd, setMaxPriceUsd] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortOption>('next_due');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(true);

  const lifetimeProfitByClient = useMemo(() => {
    const map = new Map<string, { revenue: number; profit: number; orders: number }>();
    for (const sale of data.sales) {
      const prev = map.get(sale.clientId) || { revenue: 0, profit: 0, orders: 0 };
      prev.revenue += sale.totalRevenue;
      prev.profit += sale.totalProfit;
      prev.orders += 1;
      map.set(sale.clientId, prev);
    }
    return map;
  }, [data.sales]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedArea !== 'ALL') count++;
    if (selectedProductId !== 'ALL') count++;
    if (periodFilter !== 'ALL') count++;
    if (minPriceUsd.trim() !== '') count++;
    if (maxPriceUsd.trim() !== '') count++;
    return count;
  }, [selectedArea, selectedProductId, periodFilter, minPriceUsd, maxPriceUsd]);

  const clearAllFilters = () => {
    setSearch('');
    setSelectedArea('ALL');
    setSelectedProductId('ALL');
    setPeriodFilter('ALL');
    setMinPriceUsd('');
    setMaxPriceUsd('');
  };

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minVal = minPriceUsd.trim() !== '' ? Number(minPriceUsd) : null;
    const maxVal = maxPriceUsd.trim() !== '' ? Number(maxPriceUsd) : null;

    const list = data.clients
      .map((client) => ({
        client,
        metrics: calculateClientOrderMetrics(client, data.products),
      }))
      .filter(({ client, metrics }) => {
        // 1. Name / Shop / Phone / Area text search
        if (q) {
          const matchesText =
            client.name.toLowerCase().includes(q) ||
            client.shopName.toLowerCase().includes(q) ||
            client.area.toLowerCase().includes(q) ||
            client.phone.toLowerCase().includes(q);
          if (!matchesText) return false;
        }

        // 2. Area filter
        if (
          selectedArea !== 'ALL' &&
          client.area.trim().toLowerCase() !== selectedArea.trim().toLowerCase()
        ) {
          return false;
        }

        // 3. Product filter
        if (
          selectedProductId !== 'ALL' &&
          !client.standingOrder.some((o) => o.productId === selectedProductId)
        ) {
          return false;
        }

        // 4. Delivery period / frequency filter
        if (periodFilter === 'DUE' && daysDiffFromToday(client.nextDeliveryDate) > 0) {
          return false;
        }
        if (periodFilter === 'FAST' && client.frequencyDays > 5) {
          return false;
        }
        if (periodFilter === 'WEEKLY' && (client.frequencyDays < 6 || client.frequencyDays > 10)) {
          return false;
        }
        if (
          periodFilter === 'BIWEEKLY' &&
          (client.frequencyDays < 11 || client.frequencyDays > 20)
        ) {
          return false;
        }
        if (periodFilter === 'MONTHLY' && client.frequencyDays < 21) {
          return false;
        }

        // 5. Order price range (USD) — also checks matched product unit price if a specific product is filtered
        const priceToCompare =
          selectedProductId !== 'ALL'
            ? client.standingOrder.find((o) => o.productId === selectedProductId)?.customPrice ?? 0
            : metrics.revenue;

        if (minVal !== null && !Number.isNaN(minVal) && priceToCompare < minVal) {
          return false;
        }
        if (maxVal !== null && !Number.isNaN(maxVal) && priceToCompare > maxVal) {
          return false;
        }

        return true;
      });

    list.sort((a, b) => {
      if (sortBy === 'price_desc') return b.metrics.revenue - a.metrics.revenue;
      if (sortBy === 'price_asc') return a.metrics.revenue - b.metrics.revenue;
      if (sortBy === 'profit_desc') return b.metrics.profit - a.metrics.profit;
      if (sortBy === 'name_asc') return a.client.name.localeCompare(b.client.name);
      return a.client.nextDeliveryDate.localeCompare(b.client.nextDeliveryDate);
    });

    return list;
  }, [
    data.clients,
    data.products,
    search,
    selectedArea,
    selectedProductId,
    periodFilter,
    minPriceUsd,
    maxPriceUsd,
    sortBy,
  ]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {isAr ? 'العملاء والأسعار المخصصة' : 'Clients & Custom Pricing'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {isAr
              ? `عرض ${filteredClients.length} من أصل ${data.clients.length} عميل · فلترة حسب الاسم، المنطقة، السعر، فترة التوصيل، والمنتج.`
              : `Showing ${filteredClients.length} of ${data.clients.length} clients · Filter by area, price, delivery period, product, or name.`}
          </p>
        </div>

        <button
          type="button"
          onClick={onAddClient}
          className="min-h-[44px] px-4 rounded-xl bg-[#13263E] text-white text-sm font-semibold hover:bg-[#1B3454] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{t.qaNewClient}</span>
        </button>
      </div>

      {/* Multi-Criteria Filter Panel */}
      <section className="rounded-2xl bg-white border border-slate-200/90 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchClients}
              className="w-full min-h-[44px] ps-10 pe-4 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAdvancedFilters((v) => !v)}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeFilterCount > 0
                  ? 'border-[#C9973E] bg-[#F7EFE0]/70 text-[#13263E]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 text-[#B8862D]" />
              <span>
                {isAr ? 'الفلاتر' : 'Filters'}
                {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              </span>
            </button>

            <select
              aria-label="Sort clients"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#13263E]"
            >
              <option value="next_due">{isAr ? 'الترتيب: الأقرب موعداً' : 'Sort: Next Delivery'}</option>
              <option value="price_desc">{isAr ? 'الترتيب: الأعلى قيمة' : 'Sort: Highest Order Price'}</option>
              <option value="price_asc">{isAr ? 'الترتيب: الأقل قيمة' : 'Sort: Lowest Order Price'}</option>
              <option value="profit_desc">{isAr ? 'الترتيب: الأعلى ربحاً' : 'Sort: Highest Profit'}</option>
              <option value="name_asc">{isAr ? 'الترتيب: حسب الاسم' : 'Sort: Name A–Z'}</option>
            </select>
          </div>
        </div>

        {showAdvancedFilters && (
          <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {/* Area Dropdown */}
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                {isAr ? 'المنطقة' : 'Area'}
              </span>
              <select
                value={selectedArea}
                onChange={(e) => setSelectedArea(e.target.value)}
                className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#13263E]"
              >
                <option value="ALL">{t.allAreas}</option>
                {data.areas.map((a) => (
                  <option key={a.id} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>

            {/* Product Dropdown */}
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                {isAr ? 'المنتج' : 'Product'}
              </span>
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#13263E]"
              >
                <option value="ALL">{t.allProducts}</option>
                {data.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatWeightLabel(p.weightValue, p.weightUnit)})
                  </option>
                ))}
              </select>
            </label>

            {/* Delivery Period Dropdown */}
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                {isAr ? 'فترة التوصيل' : 'Delivery Period'}
              </span>
              <select
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value as PeriodFilter)}
                className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#13263E]"
              >
                <option value="ALL">{t.allPeriods}</option>
                <option value="DUE">{isAr ? 'مستحق الآن / متأخر' : 'Due Now / Overdue'}</option>
                <option value="FAST">{isAr ? 'سريع (كل 1–5 أيام)' : 'Frequent (1–5 days)'}</option>
                <option value="WEEKLY">{isAr ? 'أسبوعي (6–10 أيام)' : 'Weekly (6–10 days)'}</option>
                <option value="BIWEEKLY">{isAr ? 'كل أسبوعين (11–20 يوم)' : 'Bi-weekly (11–20 days)'}</option>
                <option value="MONTHLY">{isAr ? 'شهري (21+ يوم)' : 'Monthly (21+ days)'}</option>
              </select>
            </label>

            {/* Min Price USD */}
            <label className="block">
              <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                {selectedProductId !== 'ALL'
                  ? isAr
                    ? 'أدنى سعر للمنتج ($)'
                    : 'Min Unit Price ($)'
                  : isAr
                  ? 'أدنى قيمة طلبية ($)'
                  : 'Min Order ($)'}
              </span>
              <input
                type="number"
                min={0}
                step="0.5"
                value={minPriceUsd}
                onChange={(e) => setMinPriceUsd(e.target.value)}
                placeholder="0"
                className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 font-mono-num text-xs text-slate-900 focus:outline-none focus:border-[#13263E]"
              />
            </label>

            {/* Max Price USD + Clear */}
            <div className="block">
              <span className="text-[11px] font-semibold text-slate-500 block mb-1">
                {selectedProductId !== 'ALL'
                  ? isAr
                    ? 'أعلى سعر للمنتج ($)'
                    : 'Max Unit Price ($)'
                  : isAr
                  ? 'أعلى قيمة طلبية ($)'
                  : 'Max Order ($)'}
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={maxPriceUsd}
                  onChange={(e) => setMaxPriceUsd(e.target.value)}
                  placeholder="∞"
                  className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-slate-50 font-mono-num text-xs text-slate-900 focus:outline-none focus:border-[#13263E]"
                />
                {(activeFilterCount > 0 || search) && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    title={t.clearFilters}
                    className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Client Cards */}
      {filteredClients.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-3">
          <Users className="w-8 h-8 text-slate-400 mx-auto" />
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {data.clients.length === 0
                ? isAr
                  ? 'لا يوجد عملاء بعد'
                  : 'No clients registered yet'
                : t.noResults}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {data.clients.length === 0
                ? isAr
                  ? 'أضف عميلك الأول وحدد منطقته ورقم هاتفه وأسعاره الخاصة.'
                  : 'Save each shop with its area, Syrian phone, custom prices, and schedule.'
                : isAr
                ? 'جرّب تخفيف شروط الفلترة أو مسح الفلاتر.'
                : 'Try adjusting or clearing your filters.'}
            </p>
          </div>
          {activeFilterCount > 0 || search ? (
            <button
              type="button"
              onClick={clearAllFilters}
              className="min-h-[42px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {t.clearFilters}
            </button>
          ) : (
            <button
              type="button"
              onClick={onAddClient}
              className="min-h-[44px] px-4 rounded-xl bg-[#13263E] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.qaNewClient}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filteredClients.map(({ client, metrics }) => {
            const due = formatDueLabel(client.nextDeliveryDate, lang);
            const history = lifetimeProfitByClient.get(client.id);

            return (
              <article
                key={client.id}
                className="rounded-2xl bg-white border border-slate-200/90 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold text-slate-900 truncate">
                        {client.name}
                        {!client.active && (
                          <span className="ms-2 text-xs font-normal text-slate-400">
                            {isAr ? 'متوقف' : 'Paused'}
                          </span>
                        )}
                      </h2>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {client.shopName} · {client.area} ·{' '}
                        <span className="font-mono-num">
                          {formatSyrianPhoneDisplay(client.phone)}
                        </span>
                      </p>
                      <p className="text-xs mt-1">
                        <span
                          className={`font-semibold ${
                            due.tone === 'overdue'
                              ? 'text-red-700'
                              : due.tone === 'today'
                              ? 'text-[#9C6F1E]'
                              : 'text-slate-700'
                          }`}
                        >
                          {due.label}
                        </span>
                        <span className="text-slate-400"> · </span>
                        <span className="text-slate-500">
                          {formatFrequency(client.frequencyDays, lang)} (
                          {WINDOW_LABELS[lang][client.preferredWindow]})
                        </span>
                      </p>
                    </div>

                    <div className="text-end shrink-0 font-mono-num">
                      <p className="text-base font-semibold text-slate-900">
                        {formatCurrency(metrics.revenue, '$')}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatSyp(metrics.revenue * rate, lang)}
                      </p>
                      <p className="text-xs text-emerald-700 font-medium">
                        +{formatCurrency(metrics.profit, '$')} ({metrics.marginPct.toFixed(0)}%)
                      </p>
                    </div>
                  </div>

                  {/* Custom Pricing Breakdown */}
                  <div className="pt-3 border-t border-slate-100 space-y-1.5">
                    {metrics.lines.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        {isAr ? 'لم يتم تحديد منتجات دورية بعد.' : 'No recurring products configured yet.'}
                      </p>
                    ) : (
                      metrics.lines.map((line) => (
                        <div
                          key={line.product.id}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="text-slate-700 truncate">
                            <span className="font-mono-num font-semibold text-slate-900">
                              {line.quantity} ×
                            </span>{' '}
                            {line.product.name} (
                            {formatWeightLabel(line.product.weightValue, line.product.weightUnit)})
                          </span>
                          <span className="font-mono-num text-slate-500 shrink-0">
                            <span className="text-slate-900 font-semibold">
                              {formatCurrency(line.customPrice, '$')}
                            </span>{' '}
                            <span className="text-slate-400">
                              ({formatSyp(line.customPrice * rate, lang)})
                            </span>
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  {history && history.orders > 0 && (
                    <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                      {isAr ? 'السجل:' : 'History:'}{' '}
                      <span className="font-mono-num text-slate-700">{history.orders}</span>{' '}
                      {isAr ? 'طلبات · وزن' : 'orders ·'}{' '}
                      <span className="font-mono-num text-slate-700">
                        {formatKg(metrics.totalWeightKg, lang)}
                      </span>{' '}
                      ·{' '}
                      <span className="font-mono-num text-emerald-700 font-semibold">
                        +{formatCurrency(history.profit, '$')} {t.profit}
                      </span>
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onDeliverClient(client)}
                    disabled={metrics.lines.length === 0}
                    className="min-h-[42px] px-3.5 rounded-xl bg-[#13263E] text-white text-xs font-semibold hover:bg-[#1B3454] disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t.deliver}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onEditClient(client)}
                    className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5 text-slate-500" />
                    <span>{isAr ? 'تعديل والأسعار' : 'Edit & Prices'}</span>
                  </button>

                  <a
                    href={buildTelLink(client.phone)}
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#B8862D]" />
                    <span>{t.call}</span>
                  </a>

                  <a
                    href={buildWhatsAppOrderLink(client, data.products, data.settings)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{t.whatsapp}</span>
                  </a>

                  <a
                    href={buildGoogleMapsSingleLink(client)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <MapPin className="w-3.5 h-3.5 text-slate-500" />
                    <span>{t.mapPin}</span>
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
