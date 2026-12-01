import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  Download,
  FileSpreadsheet,
  Globe,
  MessageSquareText,
  Plus,
  RotateCcw,
  Trash2,
  TrendingUp,
  Upload,
} from 'lucide-react';
import {
  AppData,
  AppSettings,
  ReminderMode,
  ReportPeriod,
  WhatsAppTemplate,
} from '../types';
import { getStrings } from '../i18n/translations';
import { exportBackupJSON, exportToExcelReport, filterByPeriod } from '../utils/excelExport';
import {
  formatCurrency,
  formatKg,
  formatShortDate,
  formatSyp,
  formatWeightLabel,
  renderWhatsAppTemplate,
} from '../utils/format';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface ReportsViewProps {
  data: AppData;
  onToggleSalePaid: (saleId: string) => void;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onOpenExchangeRateModal: () => void;
  onSaveWhatsappTemplate: (
    tpl: Omit<WhatsAppTemplate, 'id'> & { id?: string },
    setActive?: boolean
  ) => void;
  onDeleteWhatsappTemplate: (id: string) => void;
  onImportBackup: (raw: string) => boolean;
  onClearAllData: () => void;
  onLoadSampleData: () => void;
  onToast: (msg: string) => void;
}

const TEMPLATE_TOKENS = [
  { token: '[username]', labelEn: 'Client Name', labelAr: 'اسم العميل' },
  { token: '[shop]', labelEn: 'Shop', labelAr: 'اسم المحل' },
  { token: '[area]', labelEn: 'Area', labelAr: 'المنطقة' },
  { token: '[products]', labelEn: 'Products List', labelAr: 'قائمة المنتجات' },
  { token: '[total_usd]', labelEn: 'Total ($)', labelAr: 'المجموع ($)' },
  { token: '[total_syp]', labelEn: 'Total (SYP)', labelAr: 'المجموع (ل.س)' },
  { token: '[date]', labelEn: 'Delivery Date', labelAr: 'تاريخ التوصيل' },
  { token: '[rate]', labelEn: 'USD Rate', labelAr: 'سعر الصرف' },
];

export const ReportsView: React.FC<ReportsViewProps> = ({
  data,
  onToggleSalePaid,
  onUpdateSettings,
  onOpenExchangeRateModal,
  onSaveWhatsappTemplate,
  onDeleteWhatsappTemplate,
  onImportBackup,
  onClearAllData,
  onLoadSampleData,
  onToast,
}) => {
  const lang = data.settings.language;
  const isAr = lang === 'ar';
  const t = getStrings(lang);
  const rate = data.settings.usdToSypRate;

  const [period, setPeriod] = useState<ReportPeriod>('month');
  const [customMonth, setCustomMonth] = useState<string>('');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // WhatsApp Template editor state
  const activeTemplate =
    data.settings.whatsappTemplates.find(
      (tpl) => tpl.id === data.settings.activeWhatsappTemplateId
    ) || data.settings.whatsappTemplates[0];

  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [showNewTplForm, setShowNewTplForm] = useState(false);

  const startEditTemplate = (tpl: WhatsAppTemplate) => {
    setShowNewTplForm(true);
    setEditingTplId(tpl.id);
    setTplName(tpl.name);
    setTplBody(tpl.body);
  };

  const startNewTemplate = () => {
    setShowNewTplForm(true);
    setEditingTplId(null);
    setTplName(isAr ? 'قالب جديد' : 'Custom Template');
    setTplBody(
      isAr
        ? 'مرحبا استاذ [username] طلبيتك اليوم جاهزة\n[products]\nالإجمالي: [total_usd] ([total_syp])'
        : 'Hello [username], your order is ready:\n[products]\nTotal: [total_usd] ([total_syp])'
    );
  };

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || !tplBody.trim()) return;
    onSaveWhatsappTemplate(
      { id: editingTplId || undefined, name: tplName, body: tplBody },
      true
    );
    setShowNewTplForm(false);
    setEditingTplId(null);
  };

  const filteredSales = useMemo(
    () => filterByPeriod(data.sales, period, customMonth || undefined),
    [data.sales, period, customMonth]
  );

  const filteredPurchases = useMemo(
    () =>
      filterByPeriod(data.stockMovements, period, customMonth || undefined).filter(
        (m) => m.type === 'purchase'
      ),
    [data.stockMovements, period, customMonth]
  );

  const totals = useMemo(() => {
    const revenue = filteredSales.reduce((s, x) => s + x.totalRevenue, 0);
    const cost = filteredSales.reduce((s, x) => s + x.totalCost, 0);
    const profit = filteredSales.reduce((s, x) => s + x.totalProfit, 0);
    const revenueSypHistorical = filteredSales.reduce(
      (s, x) => s + (x.totalRevenueSyp || x.totalRevenue * (x.exchangeRateAtSale || rate)),
      0
    );
    const profitSypHistorical = filteredSales.reduce(
      (s, x) => s + (x.totalProfitSyp || x.totalProfit * (x.exchangeRateAtSale || rate)),
      0
    );
    const margin = revenue > 0 ? (profit / revenue) * 100 : 0;
    const weightKg = filteredSales.reduce((s, x) => s + x.totalWeightKg, 0);
    const purchasesSpend = filteredPurchases.reduce((s, x) => s + x.totalAmount, 0);
    const unpaidTotal = filteredSales
      .filter((s) => !s.paid)
      .reduce((sum, s) => sum + s.totalRevenue, 0);
    return {
      revenue,
      cost,
      profit,
      revenueSypHistorical,
      profitSypHistorical,
      margin,
      weightKg,
      purchasesSpend,
      unpaidTotal,
    };
  }, [filteredSales, filteredPurchases, rate]);

  const clientRanking = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        shopName: string;
        area: string;
        orders: number;
        revenue: number;
        cost: number;
        profit: number;
      }
    >();

    for (const sale of filteredSales) {
      const existing = map.get(sale.clientId) || {
        id: sale.clientId,
        name: sale.clientName,
        shopName: sale.shopName,
        area: sale.area,
        orders: 0,
        revenue: 0,
        cost: 0,
        profit: 0,
      };
      existing.orders += 1;
      existing.revenue += sale.totalRevenue;
      existing.cost += sale.totalCost;
      existing.profit += sale.totalProfit;
      map.set(sale.clientId, existing);
    }

    return Array.from(map.values()).sort((a, b) => b.profit - a.profit);
  }, [filteredSales]);

  const productRanking = useMemo(() => {
    return data.products
      .map((p) => {
        let soldQty = 0;
        let revenue = 0;
        let profit = 0;
        for (const s of filteredSales) {
          for (const item of s.items) {
            if (item.productId === p.id) {
              soldQty += item.quantity;
              revenue += item.revenue;
              profit += item.profit;
            }
          }
        }
        const boughtQty = filteredPurchases
          .filter((m) => m.productId === p.id)
          .reduce((sum, m) => sum + m.quantityDelta, 0);
        return { product: p, soldQty, boughtQty, revenue, profit };
      })
      .sort((a, b) => b.profit - a.profit);
  }, [data.products, filteredSales, filteredPurchases]);

  const previewClient = data.clients[0] || {
    id: 'preview',
    name: isAr ? 'أبو أحمد' : 'Abu Ahmad',
    shopName: isAr ? 'حلويات الشام' : 'Al-Sham Sweets',
    phone: '0944218540',
    area: isAr ? 'الميدان' : 'Al-Midan',
    address: '',
    frequencyDays: 7,
    preferredWindow: 'Morning' as const,
    nextDeliveryDate: '2026-11-26',
    standingOrder: [],
    active: true,
  };

  const handleExportExcel = () => {
    const filename = exportToExcelReport(data, period, customMonth || undefined);
    onToast(isAr ? `تم تصدير تقرير الإكسل: ${filename}` : `Excel report exported: ${filename}`);
  };

  const handleExportBackup = () => {
    const filename = exportBackupJSON(data);
    onToast(isAr ? `تم حفظ النسخة الاحتياطية: ${filename}` : `Backup downloaded: ${filename}`);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackup(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Header + Excel Export */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {isAr ? 'التقارير، الإكسل والإعدادات' : 'Reports, Excel & Settings'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {isAr
              ? 'أرباحك بالدولار والليرة السورية (مع سعر الصرف التاريخي)، تصدير كامل للإكسل، وإعدادات التنبيهات والواتساب.'
              : 'Profit analytics in USD & historical SYP, full 7-sheet Excel export, reminder rules, and WhatsApp templates.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportExcel}
          className="min-h-[46px] px-5 rounded-xl bg-[#13263E] text-white text-sm font-semibold hover:bg-[#1B3454] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <FileSpreadsheet className="w-4 h-4 text-[#DFB464]" />
          <span>{t.exportExcel}</span>
        </button>
      </div>

      {/* Period Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-slate-200/70">
          {(
            [
              { id: 'week', label: isAr ? 'هذا الأسبوع' : 'This Week' },
              { id: 'month', label: isAr ? 'هذا الشهر' : 'This Month' },
              { id: 'year', label: isAr ? 'هذه السنة' : 'This Year' },
              { id: 'all', label: isAr ? 'الكل' : 'All Time' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setCustomMonth('');
                setPeriod(opt.id);
              }}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                !customMonth && period === opt.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-600">
          <span>{isAr ? 'تقرير شهر محدد:' : 'Specific Month:'}</span>
          <input
            type="month"
            value={customMonth}
            onChange={(e) => setCustomMonth(e.target.value)}
            className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-mono-num text-slate-900 focus:outline-none focus:border-[#13263E]"
          />
          {customMonth && (
            <button
              type="button"
              onClick={() => setCustomMonth('')}
              className="text-xs font-semibold text-[#9C6F1E] hover:underline cursor-pointer"
            >
              {isAr ? 'مسح' : 'Clear'}
            </button>
          )}
        </label>
      </div>

      {/* KPI Strip with Dual USD + Historical SYP vs Today SYP */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'إجمالي المبيعات' : 'Total Revenue'}</p>
          <p className="text-xl font-mono-num font-semibold text-slate-900 mt-1">
            {formatCurrency(totals.revenue, '$')}
          </p>
          <p className="text-[11px] font-mono-num text-slate-600 mt-0.5">
            {isAr ? 'بتاريخ البيع:' : 'At sale rates:'} {formatSyp(totals.revenueSypHistorical, lang)}
          </p>
          <p className="text-[11px] font-mono-num text-[#9C6F1E]">
            {isAr ? 'بسعر اليوم:' : 'At today rate:'} {formatSyp(totals.revenue * rate, lang)}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'صافي الربح' : 'Net Profit'}</p>
          <p className="text-xl font-mono-num font-semibold text-emerald-700 mt-1">
            +{formatCurrency(totals.profit, '$')}
          </p>
          <p className="text-[11px] font-mono-num text-emerald-700 mt-0.5">
            {formatSyp(totals.profitSypHistorical, lang)} ({totals.margin.toFixed(1)}%)
          </p>
          <p className="text-[11px] text-slate-400">
            {filteredSales.length} {isAr ? 'طلبية' : 'deliveries'} · {formatKg(totals.weightKg, lang)}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'تكلفة البضاعة المباعة' : 'Cost of Goods'}</p>
          <p className="text-xl font-mono-num font-semibold text-slate-900 mt-1">
            {formatCurrency(totals.cost, '$')}
          </p>
          <p className="text-[11px] font-mono-num text-slate-500 mt-0.5">
            {formatSyp(totals.cost * rate, lang)}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/90 p-4">
          <p className="text-xs text-slate-500">{isAr ? 'مشتريات المخزون / الذمم' : 'Restock / Credit Due'}</p>
          <p className="text-xl font-mono-num font-semibold text-slate-900 mt-1">
            {formatCurrency(totals.purchasesSpend, '$')}
          </p>
          <p className="text-xs mt-1">
            {totals.unpaidTotal > 0 ? (
              <span className="text-amber-700 font-mono-num font-medium">
                {formatCurrency(totals.unpaidTotal, '$')} {t.creditDue}
              </span>
            ) : (
              <span className="text-emerald-700">
                {isAr ? 'جميع الفواتير مدفوعة' : 'All orders paid'}
              </span>
            )}
          </p>
        </div>
      </div>

      {/* SETTINGS & CUSTOMIZATION STUDIO */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Language, Currency & Flexible Reminder Timing */}
        <section className="rounded-2xl bg-white border border-slate-200/90 p-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#B8862D]" />
                <span>{isAr ? 'إعدادات اللغة، الصرف، والتنبيهات' : 'Language, USD Rate & Reminders'}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isAr
                  ? 'اختر متى يذكّرك التطبيق قبل موعد التوصيل وحدد سعر الصرف.'
                  : 'Choose flexibly when to be reminded before a client delivery date.'}
              </p>
            </div>
          </div>

          {/* Language Toggle */}
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <Globe className="w-4 h-4 text-[#13263E]" />
              <span>{isAr ? 'لغة التطبيق' : 'App Language'}</span>
            </div>
            <div className="inline-flex p-1 rounded-lg bg-slate-200/80">
              <button
                type="button"
                onClick={() => onUpdateSettings({ language: 'en' })}
                className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  lang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ language: 'ar' })}
                className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  lang === 'ar' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                العربية
              </button>
            </div>
          </div>

          {/* Live USD Exchange Rate Shortcut */}
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F7EFE0]/60 border border-[#C9973E]/35">
            <div>
              <p className="text-xs text-[#9C6F1E] font-semibold">
                {isAr ? 'سعر صرف الدولار الحالي' : 'Current USD → SYP Rate'}
              </p>
              <p className="text-base font-mono-num font-bold text-[#13263E] mt-0.5">
                $1 = {formatSyp(rate, lang)}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenExchangeRateModal}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#13263E] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <TrendingUp className="w-3.5 h-3.5 text-[#DFB464]" />
              <span>{isAr ? 'تحديث / السجل التاريخي' : 'Update / History'}</span>
            </button>
          </div>

          {/* Flexible Reminder Schedule */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                {isAr ? 'متى تريد أن يذكّرك التطبيق بالعميل؟' : 'When should reminders trigger?'}
              </span>
              <select
                value={data.settings.reminderMode}
                onChange={(e) =>
                  onUpdateSettings({ reminderMode: e.target.value as ReminderMode })
                }
                className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
              >
                <option value="same_day">
                  {isAr ? 'في نفس يوم التوصيل فقط' : 'On the exact delivery day'}
                </option>
                <option value="day_before">
                  {isAr
                    ? 'قبل الموعد بيوم واحد (مثال: الأحد لتوصيل الإثنين)'
                    : '1 day before delivery (e.g. Sunday for Monday)'}
                </option>
                <option value="two_days_before">
                  {isAr ? 'قبل الموعد بيومين' : '2 days before delivery'}
                </option>
                <option value="every_morning">
                  {isAr
                    ? 'كل يوم صباحاً لجميع الطلبات القريبة'
                    : 'Every morning for upcoming orders'}
                </option>
                <option value="custom_days">
                  {isAr ? 'قبل عدد مخصص من الأيام' : 'Custom N days before delivery'}
                </option>
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600">
                  {isAr ? 'وقت التذكير المفضل' : 'Preferred Reminder Time'}
                </span>
                <input
                  type="time"
                  value={data.settings.reminderTime}
                  onChange={(e) => onUpdateSettings({ reminderTime: e.target.value })}
                  className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-slate-200 font-mono-num text-sm"
                />
              </label>

              {(data.settings.reminderMode === 'custom_days' ||
                data.settings.reminderMode === 'every_morning') && (
                <label className="block">
                  <span className="text-xs font-medium text-slate-600">
                    {isAr ? 'عدد الأيام قبل الموعد' : 'Lead Days'}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={14}
                    value={data.settings.reminderDaysBefore}
                    onChange={(e) =>
                      onUpdateSettings({
                        reminderDaysBefore: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-slate-200 font-mono-num text-sm"
                  />
                </label>
              )}
            </div>

            <label className="block">
              <span className="text-xs font-medium text-slate-600">
                {isAr ? 'سعة حمولة السيارة (كغ)' : 'Car Cargo Capacity (kg)'}
              </span>
              <input
                type="number"
                min={50}
                max={5000}
                step={25}
                value={data.settings.vehicleCapacityKg}
                onChange={(e) =>
                  onUpdateSettings({
                    vehicleCapacityKg: Math.max(50, Number(e.target.value) || 350),
                  })
                }
                className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-slate-200 font-mono-num text-sm"
              />
            </label>
          </div>
        </section>

        {/* 2. Customizable WhatsApp Message Template Studio */}
        <section className="rounded-2xl bg-white border border-slate-200/90 p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <MessageSquareText className="w-4 h-4 text-emerald-700" />
                <span>{isAr ? 'قوالب رسائل الواتساب' : 'WhatsApp Message Templates'}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isAr
                  ? 'اختر أو اكتب القالب الذي يرسل تلقائياً عند الضغط على زر واتساب لأي عميل.'
                  : 'Choose or customize the message sent automatically when you tap WhatsApp on any client.'}
              </p>
            </div>
            <button
              type="button"
              onClick={startNewTemplate}
              className="min-h-[38px] px-3 rounded-xl bg-[#F7EFE0] text-[#13263E] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isAr ? 'قالب جديد' : 'New Template'}</span>
            </button>
          </div>

          {/* Saved Templates Radio List */}
          <div className="space-y-2">
            {data.settings.whatsappTemplates.map((tpl) => {
              const isActive = tpl.id === data.settings.activeWhatsappTemplateId;
              return (
                <div
                  key={tpl.id}
                  className={`p-3 rounded-xl border transition-colors ${
                    isActive
                      ? 'border-[#13263E] bg-[#F7EFE0]/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-900 cursor-pointer">
                      <input
                        type="radio"
                        name="activeWhatsappTpl"
                        checked={isActive}
                        onChange={() =>
                          onUpdateSettings({ activeWhatsappTemplateId: tpl.id })
                        }
                        className="accent-[#13263E]"
                      />
                      <span>{tpl.name}</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEditTemplate(tpl)}
                        className="text-xs font-semibold text-[#9C6F1E] hover:underline cursor-pointer px-1.5"
                      >
                        {t.edit}
                      </button>
                      {data.settings.whatsappTemplates.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteWhatsappTemplate(tpl.id)}
                          className="text-slate-400 hover:text-red-600 cursor-pointer p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 whitespace-pre-line line-clamp-2">
                    {tpl.body}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Template Editor Form */}
          {showNewTplForm && (
            <form
              onSubmit={handleSaveTemplate}
              className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
            >
              <input
                type="text"
                required
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder={isAr ? 'اسم القالب' : 'Template name'}
                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-200 bg-white text-xs font-semibold"
              />

              <div>
                <p className="text-[11px] text-slate-500 mb-1.5">
                  {isAr ? 'اضغط لإدراج بيانات العميل تلقائياً:' : 'Tap to insert dynamic fields:'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {TEMPLATE_TOKENS.map((tok) => (
                    <button
                      key={tok.token}
                      type="button"
                      onClick={() => setTplBody((prev) => `${prev}${prev.endsWith(' ') || prev === '' ? '' : ' '}${tok.token}`)}
                      className="px-2 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-medium text-slate-700 hover:border-[#13263E] cursor-pointer"
                    >
                      {isAr ? tok.labelAr : tok.labelEn}{' '}
                      <span className="font-mono text-[#9C6F1E]">{tok.token}</span>
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                rows={4}
                required
                value={tplBody}
                onChange={(e) => setTplBody(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#13263E]"
              />

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewTplForm(false)}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="min-h-[38px] px-4 rounded-lg bg-[#13263E] text-white text-xs font-semibold cursor-pointer"
                >
                  {isAr ? 'حفظ وتفعيل القالب' : 'Save & Activate'}
                </button>
              </div>
            </form>
          )}

          {/* Live Preview */}
          {activeTemplate && (
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-1">
              <p className="text-[11px] font-semibold text-emerald-800">
                {isAr
                  ? `معاينة الرسالة للعميل (${previewClient.name}):`
                  : `Live WhatsApp Preview (${previewClient.name}):`}
              </p>
              <p className="text-xs text-slate-800 whitespace-pre-line leading-relaxed">
                {renderWhatsAppTemplate(
                  showNewTplForm ? tplBody : activeTemplate.body,
                  previewClient,
                  data.products,
                  data.settings
                )}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Client Profitability Ranking */}
      <section className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-900">
            {isAr ? 'ترتيب العملاء حسب الربحية' : 'Client Profitability Ranking'}
          </h2>
        </div>

        {clientRanking.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">{t.noResults}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs text-slate-500 bg-slate-50/70">
                  <th className="py-3 px-5 font-semibold text-start">{isAr ? 'العميل' : 'Client'}</th>
                  <th className="py-3 px-4 font-semibold text-end">{isAr ? 'الطلبات' : 'Orders'}</th>
                  <th className="py-3 px-4 font-semibold text-end">{t.revenue} ($)</th>
                  <th className="py-3 px-4 font-semibold text-end">{t.profit} ($)</th>
                  <th className="py-3 px-5 font-semibold text-end">{t.margin}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clientRanking.map((row) => {
                  const margin = row.revenue > 0 ? (row.profit / row.revenue) * 100 : 0;
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-slate-900">{row.name}</p>
                        <p className="text-xs text-slate-500">
                          {row.shopName} · {row.area}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-end font-mono-num text-slate-700">
                        {row.orders}
                      </td>
                      <td className="py-3.5 px-4 text-end font-mono-num text-slate-900">
                        {formatCurrency(row.revenue, '$')}
                      </td>
                      <td className="py-3.5 px-4 text-end font-mono-num font-semibold text-emerald-700">
                        +{formatCurrency(row.profit, '$')}
                      </td>
                      <td className="py-3.5 px-5 text-end font-mono-num text-xs font-semibold text-slate-700">
                        {margin.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Historical Sales Ledger */}
      <section className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-900">
            {isAr ? 'سجل التوصيلات وسعر الصرف التاريخي' : 'Deliveries Ledger & Historical Rates'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAr
              ? 'كل فاتورة تحفظ سعر صرف الدولار يوم البيع مع مقارنة قيمتها بالليرة بسعر اليوم.'
              : 'Each delivery locks the USD exchange rate on its sale date and compares it to today.'}
          </p>
        </div>

        {filteredSales.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">{t.noResults}</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredSales.slice(0, 25).map((sale) => {
              const saleRate = sale.exchangeRateAtSale || rate;
              const histSyp = sale.totalRevenueSyp || sale.totalRevenue * saleRate;
              const todaySyp = sale.totalRevenue * rate;
              return (
                <div
                  key={sale.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {sale.clientName}{' '}
                      <span className="font-normal text-slate-500">· {sale.area}</span>
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {formatShortDate(sale.date, lang)} · {t.rateAtSale}:{' '}
                      <span className="font-mono-num font-medium text-slate-700">
                        {saleRate.toLocaleString()}
                      </span>{' '}
                      · {sale.items.map((i) => `${i.quantity}× ${i.productName}`).join(', ')}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-start sm:text-end font-mono-num">
                      <p className="text-sm font-semibold text-slate-900">
                        {formatCurrency(sale.totalRevenue, '$')} ·{' '}
                        <span className="text-xs font-normal text-slate-600">
                          {formatSyp(histSyp, lang)}
                        </span>
                      </p>
                      {saleRate !== rate && (
                        <p className="text-[11px] text-[#9C6F1E]">
                          {t.todayValue}: {formatSyp(todaySyp, lang)}
                        </p>
                      )}
                      <p className="text-xs text-emerald-700">
                        +{formatCurrency(sale.totalProfit, '$')} {t.profit}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleSalePaid(sale.id)}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                        sale.paid
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {sale.paid ? t.paid : t.creditDue}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Product Summary */}
      <section className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-base font-semibold text-slate-900">
            {isAr ? 'ملخص مبيعات ومخزون المنتجات' : 'Product Sales & Stock Summary'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-xs text-slate-500 bg-slate-50/70">
                <th className="py-3 px-5 font-semibold text-start">{isAr ? 'المنتج' : 'Product'}</th>
                <th className="py-3 px-4 font-semibold text-end">{isAr ? 'مشترى' : 'Bought'}</th>
                <th className="py-3 px-4 font-semibold text-end">{isAr ? 'مباع' : 'Sold'}</th>
                <th className="py-3 px-4 font-semibold text-end">{t.inStock}</th>
                <th className="py-3 px-5 font-semibold text-end">{t.profit} ($)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {productRanking.map(({ product, boughtQty, soldQty, profit }) => (
                <tr key={product.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-5">
                    <p className="font-semibold text-slate-900">{product.name}</p>
                    <p className="text-xs text-slate-500">
                      {formatWeightLabel(product.weightValue, product.weightUnit)}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-end font-mono-num text-emerald-700">+{boughtQty}</td>
                  <td className="py-3 px-4 text-end font-mono-num text-slate-900">{soldQty}</td>
                  <td className="py-3 px-4 text-end font-mono-num text-slate-700">
                    {product.stockQty}
                  </td>
                  <td className="py-3 px-5 text-end font-mono-num font-semibold text-emerald-700">
                    +{formatCurrency(profit, '$')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Backup, Restore & Reset */}
      <section className="rounded-2xl bg-white border border-slate-200/90 p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {isAr ? 'النسخ الاحتياطي وتثبيت التطبيق' : 'Offline Backup & App Install'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAr
              ? 'جميع بياناتك محفوظة محلياً على جهازك بدون إنترنت. يمكنك أخذ نسخة احتياطية بأي وقت.'
              : 'All data stays offline on your device. Save or restore a JSON backup anytime.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportBackup}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#B8862D]" />
            <span>{isAr ? 'حفظ نسخة احتياطية (.json)' : 'Save Offline Backup (.json)'}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-2 cursor-pointer"
          >
            <Upload className="w-4 h-4 text-slate-600" />
            <span>{isAr ? 'استعادة نسخة احتياطية' : 'Restore Backup'}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="sm:ms-auto">
            <PWAInstallButton compact />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <span className="text-xs text-slate-500">
            {data.isSampleData
              ? isAr
                ? 'تستخدم حالياً بيانات تجريبية لشركة الغبراء فوود.'
                : 'Currently exploring with sample Al Ghabra Food data.'
              : isAr
              ? 'تستخدم بياناتك الفعلية المحفوظة محلياً.'
              : 'Using your live local device data.'}
          </span>

          <div className="flex items-center gap-2">
            {!data.isSampleData && (
              <button
                type="button"
                onClick={onLoadSampleData}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isAr ? 'تحميل البيانات التجريبية' : 'Load Demo Data'}</span>
              </button>
            )}

            {confirmReset ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllData();
                    setConfirmReset(false);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                >
                  {isAr ? 'تأكيد مسح كل البيانات' : 'Yes, Clear All Data'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-red-600 hover:bg-red-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'البدء من جديد (مسح البيانات)' : 'Start Fresh (Clear Data)'}</span>
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
