import React, { useEffect, useMemo, useState } from 'react';
import { Check, Minus, Plus, Trash2 } from 'lucide-react';
import { AppSettings, Client, CurrencyCode, Product } from '../types';
import {
  addDaysISO,
  formatCurrency,
  formatKg,
  formatSyp,
  formatWeightLabel,
  todayISO,
  unitWeightToKg,
} from '../utils/format';
import { SheetModal } from './SheetModal';

interface DeliveryModalProps {
  open: boolean;
  client: Client | null;
  clients: Client[];
  products: Product[];
  settings: AppSettings;
  onClose: () => void;
  onConfirm: (params: {
    clientId: string;
    date: string;
    items: { productId: string; quantity: number; unitSellPrice: number }[];
    paid: boolean;
    notes?: string;
    advanceSchedule: boolean;
    saleCurrency: CurrencyCode;
    exchangeRateOverride: number;
  }) => void;
}

interface DraftLine {
  productId: string;
  quantity: number;
  unitSellPrice: number; // USD
}

export const DeliveryModal: React.FC<DeliveryModalProps> = ({
  open,
  client,
  clients,
  products,
  settings,
  onClose,
  onConfirm,
}) => {
  const lang = settings.language;
  const isAr = lang === 'ar';

  const [selectedClientId, setSelectedClientId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [saleCurrency, setSaleCurrency] = useState<CurrencyCode>('USD');
  const [exchangeRate, setExchangeRate] = useState<number>(settings.usdToSypRate);
  const [paid, setPaid] = useState(true);
  const [advanceSchedule, setAdvanceSchedule] = useState(true);
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([]);

  // Inline product + price picker when adding an extra item
  const [addProductId, setAddProductId] = useState('');
  const [addPriceInput, setAddPriceInput] = useState<number>(0);
  const [addQtyInput, setAddQtyInput] = useState<number>(1);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const activeClient = useMemo(
    () => client || clients.find((c) => c.id === selectedClientId) || null,
    [client, clients, selectedClientId]
  );

  useEffect(() => {
    if (!open) return;
    const targetClient = client || clients[0] || null;
    setSelectedClientId(targetClient?.id || '');
    setDate(todayISO());
    setSaleCurrency('USD');
    setExchangeRate(settings.usdToSypRate);
    setPaid(true);
    setAdvanceSchedule(true);
    setNotes('');
    setLines(
      targetClient
        ? targetClient.standingOrder.map((o) => ({
            productId: o.productId,
            quantity: o.quantity,
            unitSellPrice: o.customPrice,
          }))
        : []
    );
    setAddProductId('');
    setAddPriceInput(0);
    setAddQtyInput(1);
  }, [open, client, clients, settings.usdToSypRate]);

  const handleSelectClient = (nextId: string) => {
    setSelectedClientId(nextId);
    const found = clients.find((c) => c.id === nextId);
    if (found) {
      setLines(
        found.standingOrder.map((o) => ({
          productId: o.productId,
          quantity: o.quantity,
          unitSellPrice: o.customPrice,
        }))
      );
    } else {
      setLines([]);
    }
  };

  const handlePickAddProduct = (prodId: string) => {
    setAddProductId(prodId);
    const prod = productMap.get(prodId);
    if (prod) {
      setAddPriceInput(
        saleCurrency === 'USD'
          ? prod.defaultPrice
          : Math.round(prod.defaultPrice * exchangeRate)
      );
      setAddQtyInput(1);
    }
  };

  const handleAddLine = () => {
    const prod = productMap.get(addProductId);
    if (!prod || addQtyInput <= 0) return;
    const unitUsd =
      saleCurrency === 'USD'
        ? addPriceInput
        : exchangeRate > 0
        ? addPriceInput / exchangeRate
        : 0;
    setLines((prev) => [
      ...prev,
      { productId: prod.id, quantity: addQtyInput, unitSellPrice: Number(unitUsd.toFixed(4)) },
    ]);
    setAddProductId('');
    setAddPriceInput(0);
    setAddQtyInput(1);
  };

  const totals = useMemo(() => {
    let revenue = 0;
    let cost = 0;
    let weightKg = 0;
    for (const line of lines) {
      const p = productMap.get(line.productId);
      if (!p || line.quantity <= 0) continue;
      revenue += line.unitSellPrice * line.quantity;
      cost += p.purchaseCost * line.quantity;
      weightKg += unitWeightToKg(p.weightValue, p.weightUnit) * line.quantity;
    }
    const profit = revenue - cost;
    const margin = revenue > 0 ? (profit / revenue) * 100 : 0;
    return { revenue, cost, profit, margin, weightKg };
  }, [lines, productMap]);

  const availableToAdd = useMemo(
    () => products.filter((p) => !lines.some((l) => l.productId === p.id)),
    [products, lines]
  );

  const handleSubmit = () => {
    if (!activeClient) return;
    const validLines = lines.filter((l) => l.quantity > 0);
    if (validLines.length === 0) return;
    onConfirm({
      clientId: activeClient.id,
      date,
      items: validLines,
      paid,
      notes: notes.trim() || undefined,
      advanceSchedule,
      saleCurrency,
      exchangeRateOverride: Math.max(1, exchangeRate),
    });
    onClose();
  };

  const nextScheduledDate = activeClient
    ? addDaysISO(date, Math.max(1, activeClient.frequencyDays))
    : date;

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title={
        activeClient
          ? isAr
            ? `توصيل وطلب · ${activeClient.name}`
            : `Order & Delivery · ${activeClient.name}`
          : isAr
          ? 'طلب / توصيل جديد'
          : 'New Order / Delivery'
      }
      subtitle={
        activeClient
          ? `${activeClient.shopName} · ${activeClient.area}`
          : isAr
          ? 'اختر العميل والمنتجات والأسعار بالدولار أو الليرة'
          : 'Pick a client, choose products & prices in USD or SYP'
      }
      maxWidthClass="sm:max-w-2xl"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center justify-between sm:justify-start gap-4 text-sm">
            <div>
              <span className="text-[11px] text-slate-500 block">
                {isAr ? 'الإجمالي' : 'Total'}
              </span>
              <span className="font-mono-num font-semibold text-slate-900 block">
                {formatCurrency(totals.revenue, '$')}
              </span>
              <span className="text-[11px] font-mono-num text-slate-500">
                {formatSyp(totals.revenue * exchangeRate, lang)}
              </span>
            </div>
            <div className="h-9 w-px bg-slate-200" />
            <div>
              <span className="text-[11px] text-slate-500 block">
                {isAr ? 'صافي الربح' : 'Net Profit'}
              </span>
              <span
                className={`font-mono-num font-semibold block ${
                  totals.profit >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {totals.profit >= 0 ? '+' : ''}
                {formatCurrency(totals.profit, '$')} ({totals.margin.toFixed(0)}%)
              </span>
              <span className="text-[11px] font-mono-num text-emerald-700">
                {formatSyp(totals.profit * exchangeRate, lang)}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={!activeClient || lines.every((l) => l.quantity <= 0)}
            onClick={handleSubmit}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#13263E] text-white text-sm font-semibold hover:bg-[#1B3454] disabled:opacity-40 flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Check className="w-4 h-4" />
            <span>{isAr ? 'تأكيد وخصم المخزون' : 'Confirm & Deduct Stock'}</span>
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Client picker if launched from Quick Actions FAB */}
        {!client && (
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">
              {isAr ? 'اختر العميل *' : 'Select Client *'}
            </span>
            <select
              value={selectedClientId}
              onChange={(e) => handleSelectClient(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
            >
              {clients.length === 0 ? (
                <option value="">{isAr ? 'لا يوجد عملاء بعد' : 'No clients saved yet'}</option>
              ) : (
                clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.shopName} ({c.area})
                  </option>
                ))
              )}
            </select>
          </label>
        )}

        {/* Date, Currency Mode, Historical USD Rate, Payment */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">
              {isAr ? 'تاريخ التوصيل' : 'Delivery Date'}
            </span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-600">
              {isAr ? 'سعر صرف الدولار لهذه الفاتورة' : 'USD Rate Locked for Order'}
            </span>
            <input
              type="number"
              min={1}
              step={100}
              value={exchangeRate}
              onChange={(e) => setExchangeRate(Math.max(1, Number(e.target.value) || 1))}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white font-mono-num text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#13263E]"
            />
          </label>

          <div className="flex flex-col justify-end">
            <span className="text-xs font-medium text-slate-600 mb-1">
              {isAr ? 'إدخال الأسعار بـ' : 'Price Entry Currency'}
            </span>
            <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 min-h-[44px]">
              <button
                type="button"
                onClick={() => setSaleCurrency('USD')}
                className={`rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  saleCurrency === 'USD' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                $ USD
              </button>
              <button
                type="button"
                onClick={() => setSaleCurrency('SYP')}
                className={`rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  saleCurrency === 'SYP' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {isAr ? 'ل.س SYP' : 'SYP'}
              </button>
            </div>
          </div>
        </div>

        {/* Payment status toggle */}
        <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
          <span className="text-xs font-semibold text-slate-700">
            {isAr ? 'حالة الدفع' : 'Payment Status'}
          </span>
          <div className="inline-flex p-1 rounded-xl bg-slate-200/70">
            <button
              type="button"
              onClick={() => setPaid(true)}
              className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                paid ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              {isAr ? 'مدفوع نقداً' : 'Paid Cash'}
            </button>
            <button
              type="button"
              onClick={() => setPaid(false)}
              className={`min-h-[34px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                !paid ? 'bg-white text-amber-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              {isAr ? 'آجل / ذمم' : 'Credit / Due'}
            </button>
          </div>
        </div>

        {/* Items list */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-slate-900">
              {isAr ? 'المنتجات المسلّمة' : 'Items Delivered'}
            </h3>
            <span className="text-xs font-mono-num text-slate-500">
              {isAr ? 'الوزن:' : 'Load:'} {formatKg(totals.weightKg, lang)}
            </span>
          </div>

          {lines.length > 0 && (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {lines.map((line, index) => {
                const p = productMap.get(line.productId);
                if (!p) return null;
                const lineProfit = (line.unitSellPrice - p.purchaseCost) * line.quantity;
                const exceedsStock = line.quantity > p.stockQty;
                const shownPrice =
                  saleCurrency === 'USD'
                    ? Number(line.unitSellPrice.toFixed(2))
                    : Math.round(line.unitSellPrice * exchangeRate);

                return (
                  <div key={line.productId} className="p-3.5 bg-white space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">{p.name}</p>
                        <p className="text-xs text-slate-500">
                          {formatWeightLabel(p.weightValue, p.weightUnit)} ·{' '}
                          {isAr ? 'تكلفتك' : 'Cost'}{' '}
                          <span className="font-mono-num">
                            {formatCurrency(p.purchaseCost, '$')}
                          </span>{' '}
                          · {isAr ? 'بالمخزون:' : 'Stock:'}{' '}
                          <span className="font-mono-num">{p.stockQty}</span>
                        </p>
                        {exceedsStock && (
                          <p className="text-xs text-amber-700 font-medium mt-0.5">
                            {isAr
                              ? `الكمية أكبر من المخزون المسجل بـ ${line.quantity - p.stockQty}`
                              : `Exceeds stock by ${line.quantity - p.stockQty} (stock will floor at 0)`}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((_, i) => i !== index))}
                        aria-label="Remove item"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === index
                                  ? { ...item, quantity: Math.max(0, item.quantity - 1) }
                                  : item
                              )
                            )
                          }
                          className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={line.quantity}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === index ? { ...item, quantity: val } : item
                              )
                            );
                          }}
                          className="w-16 min-h-[40px] text-center font-mono-num text-sm font-semibold rounded-lg border border-slate-200 focus:outline-none focus:border-[#13263E]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === index ? { ...item, quantity: item.quantity + 1 } : item
                              )
                            )
                          }
                          className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1.5 text-xs text-slate-500">
                          <span>{saleCurrency === 'USD' ? '$' : isAr ? 'ل.س' : 'SYP'}</span>
                          <input
                            type="number"
                            step={saleCurrency === 'USD' ? '0.25' : '500'}
                            min={0}
                            value={shownPrice}
                            onChange={(e) => {
                              const raw = Math.max(0, Number(e.target.value) || 0);
                              const nextUsd =
                                saleCurrency === 'USD'
                                  ? raw
                                  : exchangeRate > 0
                                  ? raw / exchangeRate
                                  : 0;
                              setLines((prev) =>
                                prev.map((item, i) =>
                                  i === index
                                    ? { ...item, unitSellPrice: Number(nextUsd.toFixed(4)) }
                                    : item
                                )
                              );
                            }}
                            className="w-28 min-h-[40px] px-2 font-mono-num text-sm font-medium text-right rounded-lg border border-slate-200 text-slate-900 focus:outline-none focus:border-[#13263E]"
                          />
                        </label>
                        <span
                          className={`text-xs font-mono-num font-semibold min-w-[72px] text-right ${
                            lineProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {lineProfit >= 0 ? '+' : ''}
                          {formatCurrency(lineProfit, '$')}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Add product WITH instant price selection */}
          {availableToAdd.length > 0 && (
            <div className="mt-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <p className="text-xs font-semibold text-slate-700">
                {isAr ? 'إضافة منتج واختيار سعره مباشرة' : 'Add Product & Choose Price'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <select
                  value={addProductId}
                  onChange={(e) => handlePickAddProduct(e.target.value)}
                  className="sm:col-span-6 min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs bg-white text-slate-800 focus:outline-none focus:border-[#13263E]"
                >
                  <option value="">
                    {isAr ? 'اختر منتجاً...' : 'Select a product & size...'}
                  </option>
                  {availableToAdd.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatWeightLabel(p.weightValue, p.weightUnit)}) · ${p.defaultPrice}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={addQtyInput}
                  onChange={(e) => setAddQtyInput(Math.max(1, Number(e.target.value) || 1))}
                  placeholder={isAr ? 'الكمية' : 'Qty'}
                  className="sm:col-span-2 min-h-[42px] px-2.5 rounded-xl border border-slate-200 bg-white font-mono-num text-xs text-center font-semibold"
                />
                <input
                  type="number"
                  step={saleCurrency === 'USD' ? '0.25' : '500'}
                  min={0}
                  value={addPriceInput}
                  onChange={(e) => setAddPriceInput(Math.max(0, Number(e.target.value) || 0))}
                  placeholder={saleCurrency === 'USD' ? 'Price $' : 'Price SYP'}
                  className="sm:col-span-2 min-h-[42px] px-2.5 rounded-xl border border-slate-200 bg-white font-mono-num text-xs text-right font-semibold"
                />
                <button
                  type="button"
                  disabled={!addProductId}
                  onClick={handleAddLine}
                  className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-[#13263E] text-white text-xs font-semibold hover:bg-[#1B3454] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  {isAr ? 'إضافة' : 'Add'}
                </button>
              </div>
            </div>
          )}
        </div>

        {activeClient && (
          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer">
            <input
              type="checkbox"
              checked={advanceSchedule}
              onChange={(e) => setAdvanceSchedule(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#13263E]"
            />
            <div className="text-xs leading-relaxed">
              <p className="font-semibold text-slate-900">
                {isAr
                  ? `تحديد موعد التذكير القادم بتاريخ ${nextScheduledDate}`
                  : `Schedule next reminder for ${nextScheduledDate}`}
              </p>
              <p className="text-slate-500">
                {isAr
                  ? `يقدّم الموعد تلقائياً بمقدار ${activeClient.frequencyDays} أيام.`
                  : `Automatically advances this client's schedule by ${activeClient.frequencyDays} days.`}
              </p>
            </div>
          </label>
        )}

        <label className="block">
          <span className="text-xs font-medium text-slate-600">
            {isAr ? 'ملاحظات التوصيل (اختياري)' : 'Delivery Note (optional)'}
          </span>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={isAr ? 'ملاحظات إضافية...' : 'Received by shop assistant, etc.'}
            className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
          />
        </label>
      </div>
    </SheetModal>
  );
};
