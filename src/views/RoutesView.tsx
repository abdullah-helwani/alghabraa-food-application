import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  MapPin,
  MessageCircle,
  Navigation,
  PackageCheck,
  Phone,
} from 'lucide-react';
import { AppData, Client } from '../types';
import { getStrings, WINDOW_LABELS } from '../i18n/translations';
import {
  buildGoogleMapsSingleLink,
  buildGoogleMapsTripLink,
  buildTelLink,
  buildWhatsAppOrderLink,
  formatCurrency,
  formatDueLabel,
  formatKg,
  formatSyp,
} from '../utils/format';
import { buildOptimizedTrips } from '../utils/routeOptimizer';

interface RoutesViewProps {
  data: AppData;
  onDeliverClient: (client: Client) => void;
}

export const RoutesView: React.FC<RoutesViewProps> = ({ data, onDeliverClient }) => {
  const lang = data.settings.language;
  const isAr = lang === 'ar';
  const t = getStrings(lang);
  const rate = data.settings.usdToSypRate;

  const [windowDays, setWindowDays] = useState<number>(data.settings.defaultClusterWindowDays || 3);
  const [sortBy, setSortBy] = useState<'profit' | 'urgency' | 'stops'>('profit');
  const [expandedLoadIds, setExpandedLoadIds] = useState<Record<string, boolean>>({});

  const WINDOW_OPTIONS = [
    { label: isAr ? 'اليوم' : 'Today', days: 0 },
    { label: isAr ? '3 أيام' : 'Next 3 Days', days: 3 },
    { label: isAr ? '5 أيام' : 'Next 5 Days', days: 5 },
    { label: isAr ? '7 أيام' : '7 Days', days: 7 },
  ];

  const trips = useMemo(
    () =>
      buildOptimizedTrips(data.clients, data.products, {
        windowDays,
        vehicleCapacityKg: data.settings.vehicleCapacityKg,
        currencySymbol: '$',
        sortBy,
      }),
    [data.clients, data.products, windowDays, data.settings.vehicleCapacityKg, sortBy]
  );

  const summary = useMemo(() => {
    const totalStops = trips.reduce((s, tr) => s + tr.stops.length, 0);
    const totalTripsSaved = trips.reduce((s, tr) => s + tr.tripsSaved, 0);
    const totalProfit = trips.reduce((s, tr) => s + tr.totalProfit, 0);
    const totalWeightKg = trips.reduce((s, tr) => s + tr.totalWeightKg, 0);
    return { totalStops, totalTripsSaved, totalProfit, totalWeightKg };
  }, [trips]);

  const toggleLoadList = (tripId: string) => {
    setExpandedLoadIds((prev) => ({ ...prev, [tripId]: !prev[tripId] }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {isAr ? 'مساعد المسارات والرحلات الذكي' : 'Smart Route Assistant'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {isAr
              ? 'يدمج العملاء القريبين والمتقاربين بالموعد في رحلة سيارة واحدة لتوفير الوقود والوقت.'
              : 'Automatically groups nearby clients with close schedules into single car trips to save fuel and maximize daily profit.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-slate-200/70">
            {WINDOW_OPTIONS.map((opt) => (
              <button
                key={opt.days}
                type="button"
                onClick={() => setWindowDays(opt.days)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  windowDays === opt.days
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Sort trips"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'profit' | 'urgency' | 'stops')}
            className="min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#13263E]"
          >
            <option value="profit">{isAr ? 'الترتيب: الأعلى ربحاً' : 'Sort: Highest Profit'}</option>
            <option value="urgency">{isAr ? 'الترتيب: الأكثر استعجالاً' : 'Sort: Most Urgent'}</option>
            <option value="stops">{isAr ? 'الترتيب: أكثر توقفات' : 'Sort: Most Stops'}</option>
          </select>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'الرحلات المدمجة' : 'Consolidated Trips'}</p>
          <p className="text-xl font-mono-num font-semibold text-slate-900 mt-1">{trips.length}</p>
          <p className="text-xs text-slate-500 mt-0.5">
            {summary.totalStops} {isAr ? 'عميل' : 'client stops'}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'مشاوير تم توفيرها' : 'Extra Trips Saved'}</p>
          <p className="text-xl font-mono-num font-semibold text-[#9C6F1E] mt-1">
            {summary.totalTripsSaved}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">{isAr ? 'بفضل دمج المناطق' : 'by bundling areas'}</p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'ربح الرحلات الصافي' : 'Combined Profit'}</p>
          <p className="text-xl font-mono-num font-semibold text-emerald-700 mt-1">
            +{formatCurrency(summary.totalProfit, '$')}
          </p>
          <p className="text-xs font-mono-num text-slate-500 mt-0.5">
            {formatSyp(summary.totalProfit * rate, lang)}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'وزن الحمولة' : 'Total Cargo Weight'}</p>
          <p className="text-xl font-mono-num font-semibold text-slate-900 mt-1">
            {formatKg(summary.totalWeightKg, lang)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAr ? 'سعة السيارة' : 'car limit'} {data.settings.vehicleCapacityKg} kg
          </p>
        </div>
      </div>

      {/* Trip Cards */}
      {trips.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-2">
          <Compass className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-900">
            {isAr ? 'لا توجد توصيلات مجدولة في هذه الفترة' : 'No deliveries scheduled in this window'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {trips.map((trip, tripIndex) => {
            const isLoadOpen = expandedLoadIds[trip.id] ?? tripIndex === 0;
            const overCapacity = trip.vehicleLoadPct > 100;
            return (
              <section
                key={trip.id}
                className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden"
              >
                <div className="p-5 space-y-3 border-b border-slate-100">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex items-baseline gap-2.5 flex-wrap">
                        <span className="text-xs font-mono-num font-semibold text-[#9C6F1E]">
                          0{tripIndex + 1}.
                        </span>
                        <h2 className="text-lg font-semibold text-slate-900">
                          {isAr ? `رحلة ${trip.areaName}` : `${trip.areaName} Run`}
                        </h2>
                        <span className="text-xs text-slate-500">
                          {trip.stops.length} {isAr ? 'محطات' : 'stops'} ·{' '}
                          {WINDOW_LABELS[lang][trip.recommendedWindow]}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                        {isAr
                          ? trip.stops.length > 1
                            ? `ادمج ${trip.stops.length} عملاء في ${trip.areaName} برحلة واحدة لتوفير ${trip.tripsSaved} مشوار وتحقيق صافي ربح ${formatCurrency(trip.totalProfit, '$')} (${formatSyp(trip.totalProfit * rate, lang)}).`
                            : `توصيل منفرد في ${trip.areaName} بربح متوقع ${formatCurrency(trip.totalProfit, '$')}.`
                          : trip.assistantSummary}
                      </p>
                    </div>

                    <div className="sm:text-end shrink-0 flex sm:block items-baseline justify-between font-mono-num">
                      <p className="text-lg font-semibold text-emerald-700">
                        +{formatCurrency(trip.totalProfit, '$')}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatSyp(trip.totalProfit * rate, lang)} · {trip.marginPct.toFixed(1)}%
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span
                        className={`font-mono-num font-medium ${
                          overCapacity ? 'text-red-700' : 'text-slate-700'
                        }`}
                      >
                        {isAr ? 'حمولة السيارة:' : 'Car Load:'} {formatKg(trip.totalWeightKg, lang)} (
                        {Math.round(trip.vehicleLoadPct)}%)
                      </span>
                      {trip.hasStockShortage && (
                        <span className="text-amber-700 font-medium inline-flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>
                            {isAr ? 'بحاجة لتعبئة مخزون قبل التحميل' : 'Restock needed before loading'}
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleLoadList(trip.id)}
                        className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <PackageCheck className="w-4 h-4 text-[#B8862D]" />
                        <span>
                          {isAr
                            ? `قائمة تحميل السيارة (${trip.carLoadItems.length})`
                            : `Car Load List (${trip.carLoadItems.length})`}
                        </span>
                        {isLoadOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <a
                        href={buildGoogleMapsTripLink(trip.stops.map((s) => s.client))}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#13263E] text-white text-xs font-semibold hover:bg-[#1B3454] inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Navigation className="w-3.5 h-3.5 text-[#DFB464]" />
                        <span>{isAr ? 'فتح المسار بالخرائط' : 'Open Route Map'}</span>
                      </a>
                    </div>
                  </div>
                </div>

                {isLoadOpen && (
                  <div className="px-5 py-4 bg-slate-50/80 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-700 mb-2.5">
                      {isAr
                        ? `الكميات المطلوبة للتحميل بالسيارة لرحلة ${trip.areaName}:`
                        : `Load into car before departing for ${trip.areaName}:`}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {trip.carLoadItems.map((item) => (
                        <div
                          key={item.productId}
                          className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white border border-slate-200/80 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {item.productName}
                            </p>
                            <p className="text-slate-500">
                              {item.weightLabel} · {formatKg(item.totalWeightKg, lang)}
                            </p>
                          </div>
                          <div className="text-end shrink-0 font-mono-num">
                            <p className="font-semibold text-slate-900">
                              {isAr ? `حمّل ${item.neededQty}` : `Load ${item.neededQty}`}
                            </p>
                            {item.shortageQty > 0 ? (
                              <p className="text-red-700 font-medium">
                                {isAr ? `نقص ${item.shortageQty}` : `Short ${item.shortageQty}`}
                              </p>
                            ) : (
                              <p className="text-emerald-700">
                                {isAr ? `متوفر ${item.inStockQty}` : `Stock ${item.inStockQty}`}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="divide-y divide-slate-100">
                  {trip.stops.map((stop, idx) => {
                    const due = formatDueLabel(stop.client.nextDeliveryDate, lang);
                    return (
                      <div
                        key={stop.client.id}
                        className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-[#13263E] text-[#DFB464] font-mono-num text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900">
                              {stop.client.name}{' '}
                              <span className="font-normal text-xs text-slate-500">
                                · {stop.client.shopName}
                              </span>
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              <span
                                className={`font-semibold ${
                                  due.tone === 'overdue'
                                    ? 'text-red-700'
                                    : due.tone === 'today'
                                    ? 'text-[#9C6F1E]'
                                    : 'text-slate-600'
                                }`}
                              >
                                {due.label}
                              </span>{' '}
                              · {stop.client.address || stop.client.area}
                            </p>
                            <p className="text-xs font-mono-num text-slate-600 mt-1">
                              {stop.units} {t.units} · {formatKg(stop.weightKg, lang)} ·{' '}
                              {formatCurrency(stop.revenue, '$')} ({formatSyp(stop.revenue * rate, lang)})
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={buildTelLink(stop.client.phone)}
                            className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#B8862D]" />
                            <span>{t.call}</span>
                          </a>
                          <a
                            href={buildWhatsAppOrderLink(stop.client, data.products, data.settings)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                          >
                            <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
                          </a>
                          <a
                            href={buildGoogleMapsSingleLink(stop.client)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                          >
                            <MapPin className="w-3.5 h-3.5 text-slate-500" />
                          </a>
                          <button
                            type="button"
                            onClick={() => onDeliverClient(stop.client)}
                            className="min-h-[42px] px-3.5 rounded-xl bg-[#F7EFE0] hover:bg-[#EFE0C2] text-xs font-semibold text-[#13263E] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t.deliver}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
