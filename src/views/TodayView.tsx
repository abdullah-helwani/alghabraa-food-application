import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Compass,
  MessageCircle,
  Phone,
  Plus,
} from 'lucide-react';
import { AppData, AppTab, Client } from '../types';
import { getStrings, WINDOW_LABELS } from '../i18n/translations';
import {
  addDaysISO,
  buildTelLink,
  buildWhatsAppOrderLink,
  calculateClientOrderMetrics,
  daysDiffFromToday,
  formatCurrency,
  formatDueLabel,
  formatFrequency,
  formatFullDate,
  formatKg,
  formatSyp,
  formatWeightLabel,
  getReminderLeadDays,
  isClientTriggeredByReminder,
  todayISO,
} from '../utils/format';
import { buildOptimizedTrips } from '../utils/routeOptimizer';

interface TodayViewProps {
  data: AppData;
  onDeliverClient: (client: Client) => void;
  onRescheduleClient: (clientId: string, nextDateISO: string) => void;
  onEditClient: (client: Client) => void;
  onAddClient: () => void;
  onNavigateTab: (tab: AppTab) => void;
  onRequestNotifications: () => void;
  onTestNotification: () => void;
}

type QueueFilter = 'reminders' | 'soon' | 'all';

export const TodayView: React.FC<TodayViewProps> = ({
  data,
  onDeliverClient,
  onRescheduleClient,
  onEditClient,
  onAddClient,
  onNavigateTab,
  onRequestNotifications,
  onTestNotification,
}) => {
  const lang = data.settings.language;
  const isAr = lang === 'ar';
  const t = getStrings(lang);
  const rate = data.settings.usdToSypRate;

  const [filter, setFilter] = useState<QueueFilter>('reminders');
  const today = todayISO();

  const scheduledClients = useMemo(() => {
    return data.clients
      .filter((c) => c.active && c.standingOrder.length > 0)
      .map((client) => {
        const due = formatDueLabel(client.nextDeliveryDate, lang);
        const metrics = calculateClientOrderMetrics(client, data.products);
        const triggered = isClientTriggeredByReminder(client, data.settings);
        return { client, due, metrics, triggered };
      })
      .sort((a, b) => {
        if (a.due.days !== b.due.days) return a.due.days - b.due.days;
        return b.metrics.profit - a.metrics.profit;
      });
  }, [data.clients, data.products, data.settings, lang]);

  const reminderItems = useMemo(
    () => scheduledClients.filter((item) => item.triggered),
    [scheduledClients]
  );

  const visibleItems = useMemo(() => {
    if (filter === 'reminders') return reminderItems;
    if (filter === 'soon') return scheduledClients.filter((item) => item.due.days <= 3);
    return scheduledClients;
  }, [filter, reminderItems, scheduledClients]);

  const kpis = useMemo(() => {
    const revenue = reminderItems.reduce((s, i) => s + i.metrics.revenue, 0);
    const profit = reminderItems.reduce((s, i) => s + i.metrics.profit, 0);
    const loadKg = reminderItems.reduce((s, i) => s + i.metrics.totalWeightKg, 0);
    const lowStockCount = data.products.filter(
      (p) => p.stockQty <= p.lowStockThreshold
    ).length;
    return { revenue, profit, loadKg, lowStockCount };
  }, [reminderItems, data.products]);

  const bestBundledTrip = useMemo(() => {
    const trips = buildOptimizedTrips(data.clients, data.products, {
      windowDays: 3,
      vehicleCapacityKg: data.settings.vehicleCapacityKg,
      currencySymbol: '$',
      sortBy: 'profit',
    });
    return trips.find((t) => t.stops.length > 1) || trips[0] || null;
  }, [data.clients, data.products, data.settings.vehicleCapacityKg]);

  const notificationSupported = typeof window !== 'undefined' && 'Notification' in window;
  const notificationGranted =
    notificationSupported &&
    Notification.permission === 'granted' &&
    data.settings.notificationsEnabled;

  const leadDays = getReminderLeadDays(data.settings);
  const reminderRuleText = useMemo(() => {
    const time = data.settings.reminderTime || '08:00';
    if (isAr) {
      if (data.settings.reminderMode === 'same_day') return `التذكير في نفس يوم التوصيل · ${time}`;
      if (data.settings.reminderMode === 'day_before') return `التذكير قبل يوم واحد من الموعد · ${time}`;
      if (data.settings.reminderMode === 'two_days_before') return `التذكير قبل يومين من الموعد · ${time}`;
      if (data.settings.reminderMode === 'every_morning')
        return `تذكير كل صباح للطلبات خلال ${leadDays} أيام · ${time}`;
      return `التذكير قبل ${leadDays} أيام · ${time}`;
    }
    if (data.settings.reminderMode === 'same_day') return `Remind on delivery day · ${time}`;
    if (data.settings.reminderMode === 'day_before') return `Remind 1 day before delivery · ${time}`;
    if (data.settings.reminderMode === 'two_days_before') return `Remind 2 days before · ${time}`;
    if (data.settings.reminderMode === 'every_morning')
      return `Every morning for orders within ${leadDays}d · ${time}`;
    return `Remind ${leadDays} day(s) before · ${time}`;
  }, [data.settings.reminderMode, data.settings.reminderTime, leadDays, isAr]);

  return (
    <div className="space-y-6">
      {/* Brand Hero Anchor */}
      <section className="rounded-2xl bg-[#13263E] text-white p-5 sm:p-6 overflow-hidden relative">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src="/assets/aistudio/alghabra_food_logo_75dd7d7c.jpg"
              alt="Al Ghabra Food brand emblem"
              referrerPolicy="no-referrer"
              className="w-16 h-16 sm:w-20 sm:h-16 rounded-xl object-cover border border-[#C9973E]/40 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs text-[#DFB464] font-medium">
                {formatFullDate(today, lang)} · {reminderRuleText}
              </p>
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white mt-0.5 text-balance">
                {reminderItems.length > 0
                  ? isAr
                    ? `${reminderItems.length} عملاء جاهزون للتواصل والتوصيل`
                    : `${reminderItems.length} client${reminderItems.length === 1 ? '' : 's'} ready to call & deliver`
                  : isAr
                  ? 'كل الطلبيات منجزة حسب جدول التنبيهات'
                  : 'All deliveries caught up for your schedule'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">
                {reminderItems.length > 0
                  ? `${formatCurrency(kpis.revenue, '$')} (${formatSyp(kpis.revenue * rate, lang)}) · +${formatCurrency(kpis.profit, '$')} ${t.profit}`
                  : isAr
                  ? 'راجع الطلبات القادمة أو خطط مسارك من مساعد المسارات.'
                  : 'Review upcoming schedules or bundle nearby trips in Route Assistant.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {notificationGranted ? (
              <button
                type="button"
                onClick={onTestNotification}
                className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium text-[#F7EFE0] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <BellRing className="w-4 h-4 text-[#DFB464]" />
                <span>{isAr ? 'إرسال تذكير' : 'Send Reminder'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequestNotifications}
                className="min-h-[44px] px-4 rounded-xl bg-[#C9973E] hover:bg-[#DFB464] text-xs font-semibold text-[#0C1A2B] inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Bell className="w-4 h-4" />
                <span>{isAr ? 'تفعيل الإشعارات' : 'Enable Alerts'}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs text-slate-500">
            {isAr ? 'مبيعات التذكيرات الحالية' : 'Queued Revenue'}
          </p>
          <p className="text-xl font-mono-num font-semibold text-slate-900 mt-1">
            {formatCurrency(kpis.revenue, '$')}
          </p>
          <p className="text-xs font-mono-num text-slate-500 mt-0.5">
            {formatSyp(kpis.revenue * rate, lang)}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs text-slate-500">
            {isAr ? 'الربح الصافي المتوقع' : 'Expected Net Profit'}
          </p>
          <p className="text-xl font-mono-num font-semibold text-emerald-700 mt-1">
            +{formatCurrency(kpis.profit, '$')}
          </p>
          <p className="text-xs font-mono-num text-slate-500 mt-0.5">
            {formatSyp(kpis.profit * rate, lang)}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'حمولة السيارة المطلوبة' : 'Car Load Needed'}</p>
          <p className="text-xl font-mono-num font-semibold text-slate-900 mt-1">
            {formatKg(kpis.loadKg, lang)}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {Math.round((kpis.loadKg / Math.max(1, data.settings.vehicleCapacityKg)) * 100)}% /{' '}
            {data.settings.vehicleCapacityKg} kg
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('products')}
          className="rounded-2xl bg-white border border-slate-200/90 p-4 text-start hover:border-slate-300 transition-colors cursor-pointer"
        >
          <p className="text-xs text-slate-500">{isAr ? 'تنبيهات المخزون' : 'Inventory Alerts'}</p>
          <p
            className={`text-xl font-mono-num font-semibold mt-1 ${
              kpis.lowStockCount > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {kpis.lowStockCount > 0
              ? isAr
                ? `${kpis.lowStockCount} منخفض`
                : `${kpis.lowStockCount} Low`
              : isAr
              ? 'المخزون ممتاز'
              : 'Stock OK'}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAr ? 'اضغط لإدارة المنتجات' : `${data.products.length} product sizes`}
          </p>
        </button>
      </section>

      {/* Smart Offline Route Assistant Highlight */}
      {bestBundledTrip && bestBundledTrip.stops.length > 1 && (
        <section className="rounded-2xl bg-[#F7EFE0]/70 border border-[#C9973E]/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#9C6F1E]">
              <Compass className="w-4 h-4 shrink-0" />
              <span>
                {isAr
                  ? `توصية المسار الذكي · ${bestBundledTrip.areaName}`
                  : `Smart Trip Recommendation · ${bestBundledTrip.areaName}`}
              </span>
            </div>
            <p className="text-sm text-slate-800 leading-relaxed">
              {isAr
                ? `ادمج ${bestBundledTrip.stops.length} عملاء في ${bestBundledTrip.areaName} برحلة واحدة لتوفير ${bestBundledTrip.tripsSaved} مشوار إضافي وتحقيق ربح ${formatCurrency(bestBundledTrip.totalProfit, '$')} (${formatSyp(bestBundledTrip.totalProfit * rate, lang)}).`
                : bestBundledTrip.assistantSummary}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('routes')}
            className="min-h-[44px] px-4 rounded-xl bg-[#13263E] text-white text-xs font-semibold hover:bg-[#1B3454] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isAr ? 'عرض خطة المسار' : 'View Route Plan'}
          </button>
        </section>
      )}

      {/* Reminder & Call Queue */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {isAr ? 'قائمة التنبيهات والاتصال' : 'Call & Delivery Reminders'}
            </h2>
            <p className="text-xs text-slate-500">
              {isAr
                ? 'يمكنك تعديل وقت وطريقة التذكير وقالب رسالة الواتساب من صفحة الإعدادات.'
                : 'Customize reminder timing and WhatsApp message templates anytime in Reports & Settings.'}
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-slate-200/70 self-start sm:self-auto">
            {(
              [
                {
                  id: 'reminders',
                  label: isAr
                    ? `التنبيهات (${reminderItems.length})`
                    : `Reminders (${reminderItems.length})`,
                },
                {
                  id: 'soon',
                  label: isAr
                    ? `خلال 3 أيام (${scheduledClients.filter((i) => i.due.days <= 3).length})`
                    : `Next 3d (${scheduledClients.filter((i) => i.due.days <= 3).length})`,
                },
                {
                  id: 'all',
                  label: isAr
                    ? `الكل (${scheduledClients.length})`
                    : `All (${scheduledClients.length})`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  filter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {visibleItems.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-900">
              {data.clients.length === 0
                ? isAr
                  ? 'لم يتم إضافة عملاء بعد'
                  : 'No clients added yet'
                : isAr
                ? 'لا توجد تنبيهات في هذا النطاق'
                : 'No clients due in this window'}
            </p>
            {data.clients.length === 0 && (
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
          <div className="space-y-3">
            {visibleItems.map(({ client, due, metrics }) => {
              const hasShortage = metrics.lines.some((l) => l.quantity > l.product.stockQty);
              return (
                <article
                  key={client.id}
                  className="rounded-2xl bg-white border border-slate-200/90 p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => onEditClient(client)}
                          className="text-base font-semibold text-slate-900 hover:text-[#B8862D] text-start transition-colors cursor-pointer"
                        >
                          {client.name}
                        </button>
                        <span className="text-sm text-slate-500 truncate">{client.shopName}</span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap text-xs mt-1">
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
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-600">{client.area}</span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-500">
                          {WINDOW_LABELS[lang][client.preferredWindow]}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-500">
                          {formatFrequency(client.frequencyDays, lang)}
                        </span>
                      </div>
                    </div>

                    <div className="sm:text-end shrink-0 flex sm:block items-baseline justify-between pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-100 font-mono-num">
                      <p className="text-base font-semibold text-slate-900">
                        {formatCurrency(metrics.revenue, '$')} ·{' '}
                        <span className="text-xs text-slate-500 font-normal">
                          {formatSyp(metrics.revenue * rate, lang)}
                        </span>
                      </p>
                      <p className="text-xs text-emerald-700 font-medium">
                        +{formatCurrency(metrics.profit, '$')} {t.profit} ·{' '}
                        {formatKg(metrics.totalWeightKg, lang)}
                      </p>
                    </div>
                  </div>

                  {/* Order Items */}
                  <div className="pt-3 border-t border-slate-100 space-y-1.5">
                    {metrics.lines.map((line) => (
                      <div
                        key={line.product.id}
                        className="flex items-center justify-between gap-3 text-xs sm:text-sm"
                      >
                        <span className="text-slate-700 truncate">
                          <span className="font-mono-num font-semibold text-slate-900">
                            {line.quantity} ×
                          </span>{' '}
                          {line.product.name}{' '}
                          <span className="text-slate-400">
                            ({formatWeightLabel(line.product.weightValue, line.product.weightUnit)})
                          </span>
                        </span>
                        <span className="font-mono-num text-slate-600 shrink-0">
                          {formatCurrency(line.customPrice, '$')} ·{' '}
                          <span className="text-slate-900 font-medium">
                            {formatCurrency(line.lineRevenue, '$')}
                          </span>
                        </span>
                      </div>
                    ))}
                    {hasShortage && (
                      <p className="text-xs text-amber-700 font-medium flex items-center gap-1.5 pt-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {isAr
                            ? 'المخزون الحالي أقل من كمية أحد المنتجات في هذه الطلبية.'
                            : 'Inventory is lower than one or more quantities in this order.'}
                        </span>
                      </p>
                    )}
                    {client.notes && (
                      <p className="text-xs text-slate-500 pt-1">
                        {isAr ? 'ملاحظة:' : 'Note:'} {client.notes}
                      </p>
                    )}
                  </div>

                  {/* Action Row */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onDeliverClient(client)}
                      className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl bg-[#13263E] text-white text-xs font-semibold hover:bg-[#1B3454] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{t.completeDelivery}</span>
                    </button>

                    <a
                      href={buildTelLink(client.phone)}
                      className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Phone className="w-4 h-4 text-[#B8862D]" />
                      <span>{t.call}</span>
                    </a>

                    <a
                      href={buildWhatsAppOrderLink(client, data.products, data.settings)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4 text-emerald-700" />
                      <span>{t.whatsapp}</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => {
                        const base =
                          daysDiffFromToday(client.nextDeliveryDate) < 0
                            ? today
                            : client.nextDeliveryDate;
                        onRescheduleClient(client.id, addDaysISO(base, 1));
                      }}
                      className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>{isAr ? '+1 يوم' : '+1 day'}</span>
                    </button>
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
