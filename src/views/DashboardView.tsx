import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  DollarSign,
  FileSpreadsheet,
  MapPin,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AppData, AreaItem, Client, DeliverySale, Product } from '../types';
import { CATEGORY_LABELS, getStrings, WINDOW_LABELS } from '../i18n/translations';
import { exportToExcelReport } from '../utils/excelExport';
import {
  buildGoogleMapsSingleLink,
  buildTelLink,
  buildWhatsAppOrderLink,
  calculateClientOrderMetrics,
  formatCurrency,
  formatDueLabel,
  formatFrequency,
  formatFullDate,
  formatKg,
  formatShortDate,
  formatSyp,
  formatSyrianPhoneDisplay,
  formatWeightLabel,
  todayISO,
} from '../utils/format';

interface DashboardViewProps {
  data: AppData;
  onAddClient: () => void;
  onEditClient: (client: Client) => void;
  onDeleteClient: (clientId: string) => void;
  onDeliverClient: (client: Client) => void;
  onAddProduct: (prefill?: { name: string; category: Product['category'] }) => void;
  onEditProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onOpenStockPurchase: (productId?: string) => void;
  onAddArea: (name: string, notes?: string) => AreaItem | null;
  onUpdateArea: (id: string, updates: { name: string; notes?: string }) => void;
  onDeleteArea: (id: string) => void;
  onSaveRate: (rate: number, date?: string, note?: string) => void;
  onDeleteRate: (id: string) => void;
  onToggleSalePaid: (saleId: string) => void;
  onDeleteSale: (saleId: string) => void;
  onToast: (msg: string) => void;
}

type EntitySection = 'clients' | 'products' | 'areas' | 'prices' | 'orders';

export const DashboardView: React.FC<DashboardViewProps> = ({
  data,
  onAddClient,
  onEditClient,
  onDeleteClient,
  onDeliverClient,
  onAddProduct,
  onEditProduct,
  onDeleteProduct,
  onOpenStockPurchase,
  onAddArea,
  onUpdateArea,
  onDeleteArea,
  onSaveRate,
  onDeleteRate,
  onToggleSalePaid,
  onDeleteSale,
  onToast,
}) => {
  const lang = data.settings.language;
  const isAr = lang === 'ar';
  const t = getStrings(lang);
  const rate = data.settings.usdToSypRate;

  const [section, setSection] = useState<EntitySection>('clients');
  const [search, setSearch] = useState('');

  // Selected inspector entities
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);

  // Area form state
  const [newAreaName, setNewAreaName] = useState('');
  const [newAreaNotes, setNewAreaNotes] = useState('');
  const [editingAreaName, setEditingAreaName] = useState('');
  const [editingAreaNotes, setEditingAreaNotes] = useState('');

  // Exchange rate form state
  const [rateInput, setRateInput] = useState<number>(rate);
  const [rateDate, setRateDate] = useState<string>(todayISO());
  const [rateNote, setRateNote] = useState('');

  const selectedClient = useMemo(
    () => data.clients.find((c) => c.id === selectedClientId) || null,
    [data.clients, selectedClientId]
  );

  const selectedProduct = useMemo(
    () => data.products.find((p) => p.id === selectedProductId) || null,
    [data.products, selectedProductId]
  );

  const selectedArea = useMemo(
    () => data.areas.find((a) => a.id === selectedAreaId) || null,
    [data.areas, selectedAreaId]
  );

  const selectedSale = useMemo(
    () => data.sales.find((s) => s.id === selectedSaleId) || null,
    [data.sales, selectedSaleId]
  );

  const q = search.trim().toLowerCase();

  const filteredClients = useMemo(
    () =>
      data.clients.filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.shopName.toLowerCase().includes(q) ||
          c.area.toLowerCase().includes(q) ||
          c.phone.includes(q)
      ),
    [data.clients, q]
  );

  const filteredProducts = useMemo(
    () =>
      data.products.filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          formatWeightLabel(p.weightValue, p.weightUnit).toLowerCase().includes(q)
      ),
    [data.products, q]
  );

  const filteredAreas = useMemo(
    () => data.areas.filter((a) => !q || a.name.toLowerCase().includes(q)),
    [data.areas, q]
  );

  const filteredSales = useMemo(
    () =>
      data.sales.filter(
        (s) =>
          !q ||
          s.clientName.toLowerCase().includes(q) ||
          s.area.toLowerCase().includes(q) ||
          s.date.includes(q)
      ),
    [data.sales, q]
  );

  const sections: {
    id: EntitySection;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'clients', label: isAr ? 'العملاء' : 'Clients', count: data.clients.length, icon: Users },
    {
      id: 'products',
      label: isAr ? 'المنتجات والأحجام' : 'Products & Sizes',
      count: data.products.length,
      icon: Package,
    },
    { id: 'areas', label: isAr ? 'المناطق' : 'Areas / Places', count: data.areas.length, icon: MapPin },
    {
      id: 'prices',
      label: isAr ? 'الأسعار وسعر الدولار' : 'Prices & USD Rates',
      count: data.exchangeRateHistory.length,
      icon: DollarSign,
    },
    { id: 'orders', label: isAr ? 'الطلبات والفواتير' : 'Orders & Sales', count: data.sales.length, icon: Receipt },
  ];

  const handleSelectArea = (area: AreaItem) => {
    setSelectedAreaId(area.id);
    setEditingAreaName(area.name);
    setEditingAreaNotes(area.notes || '');
  };

  const handleExportAll = () => {
    const file = exportToExcelReport(data, 'all');
    onToast(isAr ? `تم تصدير ملف إكسل: ${file}` : `Exported complete Excel: ${file}`);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {isAr ? 'لوحة التحكم الشاملة' : 'Master Dashboard'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {isAr
              ? 'اختر أي قسم أدناه لعرض جميع السجلات والضغط على أي عنصر لتعديله أو حذفه من مكان واحد.'
              : 'Choose any data category below, tap any item to inspect all details, and create, edit, or delete in one place.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportAll}
          className="min-h-[44px] px-4 rounded-xl bg-[#13263E] text-white text-xs sm:text-sm font-semibold hover:bg-[#1B3454] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <FileSpreadsheet className="w-4 h-4 text-[#DFB464]" />
          <span>{t.exportExcel}</span>
        </button>
      </div>

      {/* Category Switcher */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {sections.map((s) => {
          const Icon = s.icon;
          const active = section === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSection(s.id);
                setSearch('');
              }}
              className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#13263E] text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-[#DFB464]' : 'text-slate-400'}`} />
              <span>{s.label}</span>
              <span
                className={`font-mono-num text-[11px] ${
                  active ? 'text-[#DFB464]' : 'text-slate-400'
                }`}
              >
                {s.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search + Contextual Add Bar */}
      {section !== 'prices' && (
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isAr ? 'بحث سريع داخل القسم الحالي...' : `Search inside ${section}...`
              }
              className="w-full min-h-[44px] ps-10 pe-4 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
            />
          </div>

          {section === 'clients' && (
            <button
              type="button"
              onClick={onAddClient}
              className="min-h-[44px] px-4 rounded-xl bg-[#C9973E] text-[#0C1A2B] text-xs font-semibold hover:bg-[#DFB464] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{t.qaNewClient}</span>
            </button>
          )}
          {section === 'products' && (
            <button
              type="button"
              onClick={() => onAddProduct()}
              className="min-h-[44px] px-4 rounded-xl bg-[#C9973E] text-[#0C1A2B] text-xs font-semibold hover:bg-[#DFB464] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{t.qaNewProduct}</span>
            </button>
          )}
        </div>
      )}

      {/* SECTION 1: CLIENTS MASTER-DETAIL */}
      {section === 'clients' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/90 overflow-hidden divide-y divide-slate-100">
            {filteredClients.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">{t.noResults}</p>
            ) : (
              filteredClients.map((client) => {
                const metrics = calculateClientOrderMetrics(client, data.products);
                const due = formatDueLabel(client.nextDeliveryDate, lang);
                const isSelected = selectedClient?.id === client.id;
                return (
                  <button
                    key={client.id}
                    type="button"
                    onClick={() => setSelectedClientId(client.id)}
                    className={`w-full text-start p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#F7EFE0]/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {client.name}{' '}
                        <span className="font-normal text-slate-500">· {client.shopName}</span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 truncate">
                        {client.area} ·{' '}
                        <span className="font-mono-num">
                          {formatSyrianPhoneDisplay(client.phone)}
                        </span>{' '}
                        ·{' '}
                        <span
                          className={
                            due.tone === 'overdue'
                              ? 'text-red-700 font-semibold'
                              : due.tone === 'today'
                              ? 'text-[#9C6F1E] font-semibold'
                              : ''
                          }
                        >
                          {due.label}
                        </span>
                      </p>
                    </div>
                    <div className="text-end shrink-0 font-mono-num">
                      <p className="text-sm font-semibold text-slate-900">
                        {formatCurrency(metrics.revenue, '$')}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatSyp(metrics.revenue * rate, lang)}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Client Detail Inspector */}
          <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/90 p-5 space-y-4 lg:sticky lg:top-6">
            {!selectedClient ? (
              <div className="py-10 text-center text-xs text-slate-500 space-y-2">
                <Users className="w-7 h-7 text-slate-300 mx-auto" />
                <p>
                  {isAr
                    ? 'اضغط على أي عميل من القائمة لعرض كامل بياناته وتعديلها أو حذفها.'
                    : 'Tap any client in the list to inspect all information and edit or delete.'}
                </p>
              </div>
            ) : (
              (() => {
                const metrics = calculateClientOrderMetrics(selectedClient, data.products);
                const clientSales = data.sales.filter((s) => s.clientId === selectedClient.id);
                return (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-lg font-semibold text-slate-900">
                          {selectedClient.name}
                        </h2>
                        <p className="text-xs text-slate-500">
                          {selectedClient.shopName} · {selectedClient.area}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedClientId(null)}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-1.5 text-xs text-slate-600 pt-3 border-t border-slate-100">
                      <p>
                        {isAr ? 'الهاتف:' : 'Phone:'}{' '}
                        <span className="font-mono-num font-semibold text-slate-900">
                          {formatSyrianPhoneDisplay(selectedClient.phone)}
                        </span>
                      </p>
                      <p>
                        {isAr ? 'العنوان:' : 'Address:'}{' '}
                        <span className="text-slate-900">{selectedClient.address || '—'}</span>
                      </p>
                      <p>
                        {isAr ? 'الجدول:' : 'Schedule:'}{' '}
                        <span className="text-slate-900">
                          {formatFrequency(selectedClient.frequencyDays, lang)} ·{' '}
                          {WINDOW_LABELS[lang][selectedClient.preferredWindow]} ·{' '}
                          {selectedClient.nextDeliveryDate}
                        </span>
                      </p>
                      {selectedClient.notes && (
                        <p>
                          {isAr ? 'ملاحظات:' : 'Notes:'}{' '}
                          <span className="text-slate-800">{selectedClient.notes}</span>
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      <p className="text-xs font-semibold text-slate-700">
                        {isAr ? 'المنتجات والأسعار الخاصة بالعميل' : 'Products & Custom Prices'}
                      </p>
                      {metrics.lines.map((l) => (
                        <div key={l.product.id} className="flex items-center justify-between text-xs gap-2">
                          <span className="text-slate-700 truncate">
                            <span className="font-mono-num font-semibold">{l.quantity}×</span>{' '}
                            {l.product.name} ({formatWeightLabel(l.product.weightValue, l.product.weightUnit)})
                          </span>
                          <span className="font-mono-num text-slate-900 shrink-0">
                            {formatCurrency(l.customPrice, '$')} ·{' '}
                            <span className="text-slate-500">
                              {formatSyp(l.customPrice * rate, lang)}
                            </span>
                          </span>
                        </div>
                      ))}
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-semibold">
                        <span>{isAr ? 'إجمالي الطلبية / الربح' : 'Order Total / Profit'}</span>
                        <span className="font-mono-num text-slate-900">
                          {formatCurrency(metrics.revenue, '$')} ·{' '}
                          <span className="text-emerald-700">
                            +{formatCurrency(metrics.profit, '$')}
                          </span>
                        </span>
                      </div>
                    </div>

                    <div className="text-xs text-slate-500">
                      {isAr ? 'الطلبات السابقة المسجلة:' : 'Completed orders:'}{' '}
                      <span className="font-mono-num font-semibold text-slate-900">
                        {clientSales.length}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => onEditClient(selectedClient)}
                        className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#13263E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{t.edit}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeliverClient(selectedClient)}
                        className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#F7EFE0] text-[#13263E] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{t.deliver}</span>
                      </button>
                      <a
                        href={buildTelLink(selectedClient.phone)}
                        className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#B8862D]" />
                      </a>
                      <a
                        href={buildWhatsAppOrderLink(selectedClient, data.products, data.settings)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
                      </a>
                      <a
                        href={buildGoogleMapsSingleLink(selectedClient)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1"
                      >
                        <Compass className="w-3.5 h-3.5 text-slate-500" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteClient(selectedClient.id);
                          setSelectedClientId(null);
                        }}
                        aria-label={t.delete}
                        className="min-h-[42px] px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* SECTION 2: PRODUCTS & SIZES MASTER-DETAIL */}
      {section === 'products' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/90 overflow-hidden divide-y divide-slate-100">
            {filteredProducts.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">{t.noResults}</p>
            ) : (
              filteredProducts.map((p) => {
                const isSelected = selectedProduct?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedProductId(p.id)}
                    className={`w-full text-start p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#F7EFE0]/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {p.name}{' '}
                        <span className="font-mono-num text-[#9C6F1E]">
                          ({formatWeightLabel(p.weightValue, p.weightUnit)})
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {CATEGORY_LABELS[lang][p.category]} · {t.inStock}:{' '}
                        <span className="font-mono-num font-semibold text-slate-800">
                          {p.stockQty}
                        </span>
                      </p>
                    </div>
                    <div className="text-end shrink-0 font-mono-num">
                      <p className="text-sm font-semibold text-slate-900">
                        {formatCurrency(p.defaultPrice, '$')}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatSyp(p.defaultPrice * rate, lang)}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/90 p-5 space-y-4 lg:sticky lg:top-6">
            {!selectedProduct ? (
              <div className="py-10 text-center text-xs text-slate-500 space-y-2">
                <Package className="w-7 h-7 text-slate-300 mx-auto" />
                <p>
                  {isAr
                    ? 'اضغط على أي منتج لعرض أسعاره بالدولار والليرة والعملاء الذين يشترونه.'
                    : 'Tap any product to view USD/SYP pricing, buyers, stock, and edit or delete.'}
                </p>
              </div>
            ) : (
              (() => {
                const buyers = data.clients.filter((c) =>
                  c.standingOrder.some((o) => o.productId === selectedProduct.id)
                );
                return (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-lg font-semibold text-slate-900">
                          {selectedProduct.name}
                        </h2>
                        <p className="text-xs text-slate-500">
                          {formatWeightLabel(selectedProduct.weightValue, selectedProduct.weightUnit)} ·{' '}
                          {CATEGORY_LABELS[lang][selectedProduct.category]}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedProductId(null)}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
                      <div className="p-3 rounded-xl bg-slate-50">
                        <span className="text-slate-500 block">
                          {isAr ? 'تكلفة الشراء' : 'Purchase Cost'}
                        </span>
                        <span className="font-mono-num text-sm font-semibold text-slate-900">
                          {formatCurrency(selectedProduct.purchaseCost, '$')}
                        </span>
                        <span className="font-mono-num text-[11px] text-slate-500 block">
                          {formatSyp(selectedProduct.purchaseCost * rate, lang)}
                        </span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50">
                        <span className="text-slate-500 block">
                          {isAr ? 'سعر البيع الافتراضي' : 'Default Price'}
                        </span>
                        <span className="font-mono-num text-sm font-semibold text-emerald-700">
                          {formatCurrency(selectedProduct.defaultPrice, '$')}
                        </span>
                        <span className="font-mono-num text-[11px] text-slate-500 block">
                          {formatSyp(selectedProduct.defaultPrice * rate, lang)}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-slate-100 text-xs">
                      <p className="font-semibold text-slate-700">
                        {isAr ? `العملاء الذين يأخذون هذا المنتج (${buyers.length})` : `Clients Buying This (${buyers.length})`}
                      </p>
                      {buyers.length === 0 ? (
                        <p className="text-slate-400">
                          {isAr ? 'لا يوجد عملاء مرتبطون بعد.' : 'No standing orders yet.'}
                        </p>
                      ) : (
                        buyers.map((c) => {
                          const item = c.standingOrder.find((o) => o.productId === selectedProduct.id)!;
                          return (
                            <div key={c.id} className="flex items-center justify-between">
                              <span className="text-slate-700">{c.name} ({c.area})</span>
                              <span className="font-mono-num text-slate-900">
                                {item.quantity}× @ {formatCurrency(item.customPrice, '$')}
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => onEditProduct(selectedProduct)}
                        className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#13263E] text-white text-xs font-semibold cursor-pointer"
                      >
                        {t.edit}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onAddProduct({
                            name: selectedProduct.name,
                            category: selectedProduct.category,
                          })
                        }
                        className="min-h-[42px] px-3 rounded-xl bg-[#F7EFE0] text-[#13263E] text-xs font-semibold cursor-pointer"
                      >
                        {isAr ? '+ حجم آخر' : '+ Add Size'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenStockPurchase(selectedProduct.id)}
                        className="min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        {isAr ? 'شراء مخزون' : 'Restock'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteProduct(selectedProduct.id);
                          setSelectedProductId(null);
                        }}
                        className="min-h-[42px] px-3 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                );
              })()
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: AREAS / PLACES CRUD */}
      {section === 'areas' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7 space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newAreaName.trim()) return;
                onAddArea(newAreaName, newAreaNotes);
                setNewAreaName('');
                setNewAreaNotes('');
              }}
              className="rounded-2xl bg-white border border-slate-200/90 p-4 flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="text"
                value={newAreaName}
                onChange={(e) => setNewAreaName(e.target.value)}
                placeholder={isAr ? 'اسم المنطقة الجديدة (مثال: الميدان، المزة...)' : 'New area name (e.g., Al-Midan, Baramkeh)'}
                className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="text"
                value={newAreaNotes}
                onChange={(e) => setNewAreaNotes(e.target.value)}
                placeholder={isAr ? 'ملاحظة (اختياري)' : 'Notes (optional)'}
                className="sm:w-44 min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm"
              />
              <button
                type="submit"
                disabled={!newAreaName.trim()}
                className="min-h-[44px] px-4 rounded-xl bg-[#13263E] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                {t.addNewArea}
              </button>
            </form>

            <div className="rounded-2xl bg-white border border-slate-200/90 overflow-hidden divide-y divide-slate-100">
              {filteredAreas.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">{t.noResults}</p>
              ) : (
                filteredAreas.map((area) => {
                  const areaClients = data.clients.filter(
                    (c) => c.area.trim().toLowerCase() === area.name.trim().toLowerCase()
                  );
                  const areaOrderUsd = areaClients.reduce(
                    (sum, c) => sum + calculateClientOrderMetrics(c, data.products).revenue,
                    0
                  );
                  const isSelected = selectedArea?.id === area.id;
                  return (
                    <button
                      key={area.id}
                      type="button"
                      onClick={() => handleSelectArea(area)}
                      className={`w-full text-start p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#F7EFE0]/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">{area.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {areaClients.length} {isAr ? 'عملاء' : 'clients'}
                          {area.notes ? ` · ${area.notes}` : ''}
                        </p>
                      </div>
                      <div className="text-end shrink-0 font-mono-num">
                        <p className="text-sm font-semibold text-slate-900">
                          {formatCurrency(areaOrderUsd, '$')}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatSyp(areaOrderUsd * rate, lang)}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/90 p-5 space-y-4">
            {!selectedArea ? (
              <div className="py-10 text-center text-xs text-slate-500 space-y-2">
                <MapPin className="w-7 h-7 text-slate-300 mx-auto" />
                <p>
                  {isAr
                    ? 'اضغط على أي منطقة لتعديل اسمها أو عرض العملاء الموجودين فيها.'
                    : 'Tap any saved area to rename, inspect its clients, or delete.'}
                </p>
              </div>
            ) : (
              <>
                <h2 className="text-base font-semibold text-slate-900">
                  {isAr ? `تعديل منطقة: ${selectedArea.name}` : `Edit Area: ${selectedArea.name}`}
                </h2>
                <div className="space-y-3">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-600">
                      {isAr ? 'اسم المنطقة' : 'Area Name'}
                    </span>
                    <input
                      type="text"
                      value={editingAreaName}
                      onChange={(e) => setEditingAreaName(e.target.value)}
                      className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-600">
                      {isAr ? 'ملاحظات' : 'Notes'}
                    </span>
                    <input
                      type="text"
                      value={editingAreaNotes}
                      onChange={(e) => setEditingAreaNotes(e.target.value)}
                      className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-sm"
                    />
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateArea(selectedArea.id, {
                          name: editingAreaName,
                          notes: editingAreaNotes,
                        })
                      }
                      className="flex-1 min-h-[42px] rounded-xl bg-[#13263E] text-white text-xs font-semibold cursor-pointer"
                    >
                      {t.save}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteArea(selectedArea.id);
                        setSelectedAreaId(null);
                      }}
                      className="min-h-[42px] px-3.5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                    >
                      {t.delete}
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-600">
                    {isAr ? 'العملاء في هذه المنطقة' : 'Clients in this area'}
                  </p>
                  {data.clients
                    .filter(
                      (c) =>
                        c.area.trim().toLowerCase() === selectedArea.name.trim().toLowerCase()
                    )
                    .map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSection('clients');
                          setSelectedClientId(c.id);
                        }}
                        className="w-full text-start px-3 py-2 rounded-lg bg-slate-50 hover:bg-slate-100 text-xs flex items-center justify-between cursor-pointer"
                      >
                        <span className="font-medium text-slate-900">{c.name}</span>
                        <span className="font-mono-num text-slate-500">
                          {formatSyrianPhoneDisplay(c.phone)}
                        </span>
                      </button>
                    ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: PRICES & HISTORICAL USD EXCHANGE RATES */}
      {section === 'prices' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/90 p-5 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {isAr ? 'تحديث وتسجيل سعر الدولار التاريخي' : 'Update & Log Historical USD Rate'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isAr
                  ? 'السعر الحالي يطبّق على كل الأسعار الجديدة، وتبقى الفواتير السابقة محفوظة بسعر يومها.'
                  : 'Current rate converts live prices, while past sales stay locked at their sale-date rate.'}
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (rateInput <= 0) return;
                onSaveRate(rateInput, rateDate, rateNote);
                setRateNote('');
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600">
                    {isAr ? 'سعر 1$ بالليرة' : '1 USD (SYP)'}
                  </span>
                  <input
                    type="number"
                    min={1}
                    step={100}
                    value={rateInput}
                    onChange={(e) => setRateInput(Math.max(1, Number(e.target.value) || 0))}
                    className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 font-mono-num text-sm font-bold text-[#13263E]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600">
                    {isAr ? 'التاريخ' : 'Date'}
                  </span>
                  <input
                    type="date"
                    value={rateDate}
                    onChange={(e) => setRateDate(e.target.value)}
                    className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm"
                  />
                </label>
              </div>
              <input
                type="text"
                value={rateNote}
                onChange={(e) => setRateNote(e.target.value)}
                placeholder={isAr ? 'ملاحظة (اختياري)' : 'Optional note'}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs"
              />
              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-[#13263E] text-white text-xs font-semibold hover:bg-[#1B3454] cursor-pointer"
              >
                {isAr ? 'حفظ سعر الدولار في السجل' : 'Save USD Rate to History'}
              </button>
            </form>

            <div className="pt-3 border-t border-slate-100 divide-y divide-slate-100">
              {data.exchangeRateHistory.map((entry) => (
                <div key={entry.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-mono-num font-semibold text-slate-900">
                      $1 = {formatSyp(entry.rate, lang)}
                    </p>
                    <p className="text-slate-500">
                      {formatFullDate(entry.date, lang)}
                      {entry.note ? ` · ${entry.note}` : ''}
                    </p>
                  </div>
                  {data.exchangeRateHistory.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteRate(entry.id)}
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/90 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h2 className="text-base font-semibold text-slate-900">
                {isAr ? 'جدول أسعار العملاء المخصصة' : 'Client Custom Price Matrix'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isAr
                  ? 'مقارنة أسعار البيع لكل عميل بالدولار والليرة السورية مقابل التكلفة.'
                  : 'Compare negotiated prices per client in USD & SYP against your purchase cost.'}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-slate-500">
                    <th className="py-3 px-4 font-semibold text-start">{isAr ? 'العميل' : 'Client'}</th>
                    <th className="py-3 px-3 font-semibold text-start">{isAr ? 'المنتج' : 'Product'}</th>
                    <th className="py-3 px-3 font-semibold text-end">{isAr ? 'تكلفتك' : 'Cost'}</th>
                    <th className="py-3 px-3 font-semibold text-end">{isAr ? 'سعر العميل ($)' : 'Sell ($)'}</th>
                    <th className="py-3 px-4 font-semibold text-end">{isAr ? 'بالليرة اليوم' : 'SYP Today'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.clients.flatMap((c) =>
                    c.standingOrder.map((o) => {
                      const p = data.products.find((pr) => pr.id === o.productId);
                      if (!p) return null;
                      return (
                        <tr
                          key={`${c.id}_${p.id}`}
                          onClick={() => onEditClient(c)}
                          className="hover:bg-slate-50 cursor-pointer"
                        >
                          <td className="py-3 px-4 font-semibold text-slate-900">{c.name}</td>
                          <td className="py-3 px-3 text-slate-600">
                            {p.name} ({formatWeightLabel(p.weightValue, p.weightUnit)})
                          </td>
                          <td className="py-3 px-3 text-end font-mono-num text-slate-500">
                            {formatCurrency(p.purchaseCost, '$')}
                          </td>
                          <td className="py-3 px-3 text-end font-mono-num font-semibold text-emerald-700">
                            {formatCurrency(o.customPrice, '$')}
                          </td>
                          <td className="py-3 px-4 text-end font-mono-num text-slate-900">
                            {formatSyp(o.customPrice * rate, lang)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 5: ORDERS & HISTORICAL USD RATE COMPARISON */}
      {section === 'orders' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/90 overflow-hidden divide-y divide-slate-100">
            {filteredSales.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">{t.noResults}</p>
            ) : (
              filteredSales.map((sale: DeliverySale) => {
                const saleRate = sale.exchangeRateAtSale || rate;
                const histSyp = sale.totalRevenueSyp || sale.totalRevenue * saleRate;
                const todaySyp = sale.totalRevenue * rate;
                const isSelected = selectedSale?.id === sale.id;
                return (
                  <button
                    key={sale.id}
                    type="button"
                    onClick={() => setSelectedSaleId(sale.id)}
                    className={`w-full text-start p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#F7EFE0]/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {sale.clientName} <span className="font-normal text-slate-500">· {sale.area}</span>
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {formatShortDate(sale.date, lang)} · {t.rateAtSale}:{' '}
                        <span className="font-mono-num text-slate-700">
                          {saleRate.toLocaleString()}
                        </span>{' '}
                        ·{' '}
                        <span className={sale.paid ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                          {sale.paid ? t.paid : t.creditDue}
                        </span>
                      </p>
                    </div>
                    <div className="text-end shrink-0 font-mono-num">
                      <p className="text-sm font-semibold text-slate-900">
                        {formatCurrency(sale.totalRevenue, '$')}
                      </p>
                      <p className="text-[11px] text-slate-600">{formatSyp(histSyp, lang)}</p>
                      {saleRate !== rate && (
                        <p className="text-[10px] text-[#9C6F1E]">
                          {t.todayValue}: {formatSyp(todaySyp, lang)}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/90 p-5 space-y-4">
            {!selectedSale ? (
              <div className="py-10 text-center text-xs text-slate-500 space-y-2">
                <Receipt className="w-7 h-7 text-slate-300 mx-auto" />
                <p>
                  {isAr
                    ? 'اضغط على أي فاتورة لمعرفة سعر الدولار وقت البيع مقارنة بقيمتها اليوم.'
                    : 'Tap any order to inspect its items and historical USD vs. today SYP value.'}
                </p>
              </div>
            ) : (
              (() => {
                const saleRate = selectedSale.exchangeRateAtSale || rate;
                const histSyp = selectedSale.totalRevenueSyp || selectedSale.totalRevenue * saleRate;
                const todaySyp = selectedSale.totalRevenue * rate;
                const diffSyp = todaySyp - histSyp;
                return (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">
                          {selectedSale.clientName}
                        </h2>
                        <p className="text-xs text-slate-500">
                          {formatFullDate(selectedSale.date, lang)} · {selectedSale.area}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedSaleId(null)}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Historical vs Today Rate Comparison Box */}
                    <div className="p-3.5 rounded-xl bg-[#F7EFE0]/60 border border-[#C9973E]/30 space-y-1 text-xs">
                      <p className="font-semibold text-[#9C6F1E]">
                        {isAr ? 'مقارنة سعر صرف الدولار التاريخي' : 'Historical USD Rate Comparison'}
                      </p>
                      <p className="text-slate-700 font-mono-num">
                        {formatCurrency(selectedSale.totalRevenue, '$')} × {saleRate.toLocaleString()} ={' '}
                        <span className="font-semibold text-slate-900">{formatSyp(histSyp, lang)}</span>{' '}
                        ({isAr ? 'يوم البيع' : 'on sale date'})
                      </p>
                      <p className="text-slate-700 font-mono-num">
                        {formatCurrency(selectedSale.totalRevenue, '$')} × {rate.toLocaleString()} ={' '}
                        <span className="font-semibold text-slate-900">{formatSyp(todaySyp, lang)}</span>{' '}
                        ({isAr ? 'بسعر اليوم' : 'at today rate'})
                      </p>
                      {diffSyp !== 0 && (
                        <p className="text-[11px] font-mono-num text-slate-600">
                          {isAr ? 'فرق السعر بالليرة:' : 'SYP difference:'}{' '}
                          {diffSyp > 0 ? '+' : ''}
                          {formatSyp(diffSyp, lang)}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-slate-100 text-xs">
                      {selectedSale.items.map((item) => (
                        <div key={item.productId} className="flex items-center justify-between gap-2">
                          <span className="text-slate-700">
                            {item.quantity}× {item.productName} ({item.weightLabel})
                          </span>
                          <span className="font-mono-num text-slate-900">
                            {formatCurrency(item.revenue, '$')}
                          </span>
                        </div>
                      ))}
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between font-semibold">
                        <span>{isAr ? 'صافي الربح' : 'Net Profit'}</span>
                        <span className="font-mono-num text-emerald-700">
                          +{formatCurrency(selectedSale.totalProfit, '$')} ·{' '}
                          {formatSyp(selectedSale.totalProfit * saleRate, lang)}
                        </span>
                      </div>
                      <p className="text-slate-500">
                        {isAr ? 'الوزن الإجمالي:' : 'Total Weight:'}{' '}
                        {formatKg(selectedSale.totalWeightKg, lang)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => onToggleSalePaid(selectedSale.id)}
                        className="flex-1 min-h-[42px] rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                      >
                        {selectedSale.paid
                          ? isAr
                            ? 'تحويل إلى آجل'
                            : 'Mark as Credit Due'
                          : isAr
                          ? 'تأكيد الدفع نقداً'
                          : 'Mark as Paid'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteSale(selectedSale.id);
                          setSelectedSaleId(null);
                        }}
                        className="min-h-[42px] px-3.5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                );
              })()
            )}
          </div>
        </div>
      )}
    </div>
  );
};
