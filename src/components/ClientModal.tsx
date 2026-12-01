import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Crosshair, MapPinPlus, Plus, Trash2 } from 'lucide-react';
import {
  AppSettings,
  AreaItem,
  Client,
  ClientProductOrder,
  CurrencyCode,
  Product,
  TimeWindow,
} from '../types';
import { getStrings } from '../i18n/translations';
import {
  formatCurrency,
  formatSyp,
  formatWeightLabel,
  isValidSyrianPhone,
  sanitizeSyrianPhoneInput,
  todayISO,
} from '../utils/format';
import { SheetModal } from './SheetModal';

interface ClientModalProps {
  open: boolean;
  editingClient: Client | null;
  products: Product[];
  areas: AreaItem[];
  settings: AppSettings;
  onClose: () => void;
  onSave: (client: Omit<Client, 'id'> & { id?: string }) => void;
  onDelete?: (clientId: string) => void;
  onAddArea: (name: string, notes?: string, lat?: number, lng?: number) => AreaItem | null;
}

const FREQUENCY_PRESETS = [
  { labelEn: 'Every 3d', labelAr: 'كل 3 أيام', days: 3 },
  { labelEn: 'Every 5d', labelAr: 'كل 5 أيام', days: 5 },
  { labelEn: 'Weekly (7d)', labelAr: 'أسبوعي (7)', days: 7 },
  { labelEn: 'Bi-weekly (14d)', labelAr: 'كل أسبوعين', days: 14 },
  { labelEn: 'Monthly (30d)', labelAr: 'شهري (30)', days: 30 },
];

export const ClientModal: React.FC<ClientModalProps> = ({
  open,
  editingClient,
  products,
  areas,
  settings,
  onClose,
  onSave,
  onDelete,
  onAddArea,
}) => {
  const lang = settings.language;
  const isAr = lang === 'ar';
  const t = getStrings(lang);
  const rate = settings.usdToSypRate;

  const [name, setName] = useState('');
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [area, setArea] = useState('');
  const [showAddAreaForm, setShowAddAreaForm] = useState(false);
  const [newAreaName, setNewAreaName] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState<string>('');
  const [lng, setLng] = useState<string>('');
  const [frequencyDays, setFrequencyDays] = useState<number>(7);
  const [preferredWindow, setPreferredWindow] = useState<TimeWindow>('Morning');
  const [nextDeliveryDate, setNextDeliveryDate] = useState<string>(todayISO());
  const [notes, setNotes] = useState('');
  const [active, setActive] = useState(true);
  const [standingOrder, setStandingOrder] = useState<ClientProductOrder[]>([]);

  // Inline product + custom price adder
  const [priceCurrency, setPriceCurrency] = useState<CurrencyCode>('USD');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [addQty, setAddQty] = useState<number>(2);
  const [addPriceInput, setAddPriceInput] = useState<number>(0);

  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    setGpsStatus(null);
    setPhoneTouched(false);
    setShowAddAreaForm(false);
    setNewAreaName('');
    setPriceCurrency('USD');

    if (editingClient) {
      setName(editingClient.name);
      setShopName(editingClient.shopName);
      setPhone(sanitizeSyrianPhoneInput(editingClient.phone));
      setArea(editingClient.area);
      setAddress(editingClient.address);
      setLat(editingClient.lat !== undefined ? String(editingClient.lat) : '');
      setLng(editingClient.lng !== undefined ? String(editingClient.lng) : '');
      setFrequencyDays(editingClient.frequencyDays);
      setPreferredWindow(editingClient.preferredWindow);
      setNextDeliveryDate(editingClient.nextDeliveryDate);
      setNotes(editingClient.notes || '');
      setActive(editingClient.active);
      setStandingOrder(editingClient.standingOrder);
    } else {
      setName('');
      setShopName('');
      setPhone('09');
      setArea(areas[0]?.name || '');
      setAddress('');
      setLat('');
      setLng('');
      setFrequencyDays(7);
      setPreferredWindow('Morning');
      setNextDeliveryDate(todayISO());
      setNotes('');
      setActive(true);
      setStandingOrder([]);
    }
    setSelectedProdId('');
    setAddQty(2);
    setAddPriceInput(0);
  }, [open, editingClient, areas]);

  const availableProducts = useMemo(
    () => products.filter((p) => !standingOrder.some((o) => o.productId === p.id)),
    [products, standingOrder]
  );

  const handleSelectProductToAdd = (prodId: string) => {
    setSelectedProdId(prodId);
    const p = productMap.get(prodId);
    if (p) {
      setAddQty(2);
      setAddPriceInput(
        priceCurrency === 'USD' ? p.defaultPrice : Math.round(p.defaultPrice * rate)
      );
    }
  };

  const handleAddProduct = () => {
    const p = productMap.get(selectedProdId);
    if (!p || addQty <= 0) return;
    const priceUsd =
      priceCurrency === 'USD'
        ? addPriceInput
        : rate > 0
        ? Number((addPriceInput / rate).toFixed(4))
        : 0;
    setStandingOrder((prev) => [
      ...prev,
      {
        productId: p.id,
        quantity: addQty,
        customPrice: priceUsd,
        priceCurrency,
      },
    ]);
    setSelectedProdId('');
    setAddPriceInput(0);
    setAddQty(2);
  };

  const handleCreateNewArea = () => {
    const created = onAddArea(newAreaName);
    if (created) {
      setArea(created.name);
      setNewAreaName('');
      setShowAddAreaForm(false);
    }
  };

  const handleCaptureGPS = () => {
    if (!navigator.geolocation) {
      setGpsStatus(isAr ? 'جهازك لا يدعم GPS.' : 'GPS is not supported on this device.');
      return;
    }
    setGpsStatus(isAr ? 'جاري قراءة الموقع...' : 'Reading device GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(5));
        setLng(pos.coords.longitude.toFixed(5));
        setGpsStatus(isAr ? 'تم حفظ الإحداثيات.' : 'Location captured.');
      },
      () => {
        setGpsStatus(isAr ? 'تعذر الحصول على إذن الموقع.' : 'Could not read GPS permission.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const orderTotals = useMemo(() => {
    let rev = 0;
    let cost = 0;
    for (const o of standingOrder) {
      const p = productMap.get(o.productId);
      if (!p) continue;
      rev += o.customPrice * o.quantity;
      cost += p.purchaseCost * o.quantity;
    }
    return { rev, cost, profit: rev - cost };
  }, [standingOrder, productMap]);

  const phoneValid = isValidSyrianPhone(phone);
  const canSave = name.trim().length > 0 && area.trim().length > 0 && phoneValid;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneTouched(true);
    if (!canSave) return;
    const parsedLat = lat.trim() !== '' && !Number.isNaN(Number(lat)) ? Number(lat) : undefined;
    const parsedLng = lng.trim() !== '' && !Number.isNaN(Number(lng)) ? Number(lng) : undefined;

    onSave({
      id: editingClient?.id,
      name: name.trim(),
      shopName: shopName.trim() || name.trim(),
      phone: sanitizeSyrianPhoneInput(phone),
      area: area.trim(),
      address: address.trim(),
      lat: parsedLat,
      lng: parsedLng,
      frequencyDays: Math.max(1, Number(frequencyDays) || 7),
      preferredWindow,
      nextDeliveryDate: nextDeliveryDate || todayISO(),
      lastDeliveryDate: editingClient?.lastDeliveryDate,
      standingOrder: standingOrder.filter((o) => o.quantity > 0),
      notes: notes.trim() || undefined,
      active,
    });
    onClose();
  };

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title={
        editingClient
          ? isAr
            ? 'تعديل بيانات العميل وأسعاره'
            : 'Edit Client & Pricing'
          : isAr
          ? 'إضافة عميل جديد'
          : 'New Client'
      }
      subtitle={
        isAr
          ? 'احفظ المنطقة، رقم الهاتف السوري، جدول التوصيل، والأسعار الخاصة بالدولار أو الليرة'
          : 'Save area, valid Syrian 09 phone, schedule, and custom USD/SYP prices'
      }
      maxWidthClass="sm:max-w-2xl"
      footer={
        <div className="flex items-center justify-between gap-3">
          {editingClient && onDelete ? (
            confirmDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(editingClient.id);
                  onClose();
                }}
                className="min-h-[44px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
              >
                {t.confirmDelete}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
              >
                {isAr ? 'حذف العميل' : 'Delete Client'}
              </button>
            )
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={!canSave}
              onClick={handleSubmit}
              className="min-h-[44px] px-5 rounded-xl bg-[#13263E] text-white text-sm font-semibold hover:bg-[#1B3454] disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              {editingClient
                ? isAr
                  ? 'حفظ التعديلات'
                  : 'Save Changes'
                : isAr
                ? 'حفظ العميل'
                : 'Save Client'}
            </button>
          </div>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Identity & Contact */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold text-slate-500">
            {isAr ? 'معلومات التواصل والموقع' : 'Contact & Location'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                {isAr ? 'اسم العميل *' : 'Client Name *'}
              </span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isAr ? 'مثال: أبو أحمد' : 'e.g., Abu Ahmad'}
                className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                {isAr ? 'اسم المحل / المتجر' : 'Shop / Business Name'}
              </span>
              <input
                type="text"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder={isAr ? 'مثال: حلويات الشام' : 'e.g., Al-Sham Sweets'}
                className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
              />
            </label>

            {/* Strict Syrian 09 Phone Input */}
            <div className="block">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700">
                  {isAr ? 'رقم الهاتف السوري *' : 'Syrian Phone Number *'}
                </span>
                <span className="text-[11px] font-mono-num text-slate-400">
                  {phone.length}/10
                </span>
              </div>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                required
                value={phone}
                onBlur={() => setPhoneTouched(true)}
                onChange={(e) => {
                  const digitsOnly = sanitizeSyrianPhoneInput(e.target.value);
                  setPhone(digitsOnly);
                }}
                placeholder="0944123456"
                className={`mt-1 w-full min-h-[44px] px-3 rounded-xl border font-mono-num text-sm text-slate-900 focus:outline-none ${
                  phoneTouched && !phoneValid
                    ? 'border-red-500 bg-red-50/40 focus:border-red-600'
                    : 'border-slate-200 focus:border-[#13263E]'
                }`}
              />
              {phoneTouched && !phoneValid ? (
                <p className="text-[11px] text-red-700 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.syrianPhoneError}</span>
                </p>
              ) : (
                <p className="text-[11px] text-slate-400 mt-1">{t.syrianPhoneHint}</p>
              )}
            </div>

            {/* Controlled Area Dropdown + Add New Area */}
            <div className="block">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700">
                  {isAr ? 'المنطقة * (للتجميع على الخريطة)' : 'Area / Place *'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowAddAreaForm((v) => !v)}
                  className="text-[11px] font-semibold text-[#9C6F1E] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <MapPinPlus className="w-3 h-3" />
                  <span>{t.addNewArea}</span>
                </button>
              </div>

              <select
                required
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
              >
                <option value="">{t.selectArea}</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.name}>
                    {a.name}
                  </option>
                ))}
              </select>

              {showAddAreaForm && (
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newAreaName}
                    onChange={(e) => setNewAreaName(e.target.value)}
                    placeholder={t.newAreaPlaceholder}
                    className="flex-1 min-h-[38px] px-2.5 rounded-lg border border-[#C9973E] bg-[#F7EFE0]/40 text-xs text-slate-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!newAreaName.trim()}
                    onClick={handleCreateNewArea}
                    className="min-h-[38px] px-3 rounded-lg bg-[#13263E] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    {t.add}
                  </button>
                </div>
              )}
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700">
              {isAr ? 'العنوان التفصيلي / علامة مميزة' : 'Street Address / Landmark'}
            </span>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={
                isAr ? 'الشارع، البناء، أو أقرب علامة' : 'Street, building, or nearby landmark'
              }
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCaptureGPS}
              className="min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5 text-[#B8862D]" />
              <span>{isAr ? 'حفظ موقعي الحالي (GPS)' : 'Save Current GPS Pin'}</span>
            </button>
            <input
              type="text"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              placeholder="Lat"
              className="w-28 min-h-[40px] px-2.5 rounded-xl border border-slate-200 text-xs font-mono-num text-slate-700"
            />
            <input
              type="text"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              placeholder="Lng"
              className="w-28 min-h-[40px] px-2.5 rounded-xl border border-slate-200 text-xs font-mono-num text-slate-700"
            />
            {gpsStatus && <span className="text-xs text-slate-500">{gpsStatus}</span>}
          </div>
        </section>

        {/* Delivery Schedule */}
        <section className="space-y-3 pt-4 border-t border-slate-100">
          <h3 className="text-xs font-semibold text-slate-500">
            {isAr ? 'جدول التوصيل والتكرار' : 'Delivery Schedule & Frequency'}
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {FREQUENCY_PRESETS.map((preset) => (
              <button
                key={preset.days}
                type="button"
                onClick={() => setFrequencyDays(preset.days)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  frequencyDays === preset.days
                    ? 'bg-[#13263E] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {isAr ? preset.labelAr : preset.labelEn}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                {isAr ? 'كل كم يوم؟' : 'Every N Days'}
              </span>
              <input
                type="number"
                min={1}
                max={365}
                value={frequencyDays}
                onChange={(e) => setFrequencyDays(Math.max(1, Number(e.target.value) || 1))}
                className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm font-mono-num text-slate-900 focus:outline-none focus:border-[#13263E]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                {isAr ? 'تاريخ التوصيل القادم' : 'Next Delivery Date'}
              </span>
              <input
                type="date"
                value={nextDeliveryDate}
                onChange={(e) => setNextDeliveryDate(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                {isAr ? 'الوقت المفضل' : 'Preferred Time'}
              </span>
              <select
                value={preferredWindow}
                onChange={(e) => setPreferredWindow(e.target.value as TimeWindow)}
                className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm bg-white text-slate-900 focus:outline-none focus:border-[#13263E]"
              >
                <option value="Morning">{isAr ? 'صباحاً' : 'Morning'}</option>
                <option value="Midday">{isAr ? 'ظهراً' : 'Midday'}</option>
                <option value="Afternoon">{isAr ? 'عصراً' : 'Afternoon'}</option>
              </select>
            </label>
          </div>
        </section>

        {/* Standing Order & Custom USD/SYP Client Prices */}
        <section className="space-y-3 pt-4 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-500">
                {isAr
                  ? 'منتجات العميل وأسعاره الخاصة (دولار أو ليرة)'
                  : 'Products & Client-Specific Prices (USD or SYP)'}
              </h3>
              <p className="text-xs text-slate-400">
                {isAr
                  ? `سعر الصرف الحالي: $1 = ${rate.toLocaleString()} ل.س`
                  : `Current rate: $1 = ${rate.toLocaleString()} SYP`}
              </p>
            </div>

            <div className="inline-flex p-1 rounded-lg bg-slate-100">
              <button
                type="button"
                onClick={() => setPriceCurrency('USD')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  priceCurrency === 'USD' ? 'bg-[#13263E] text-white' : 'text-slate-600'
                }`}
              >
                $ USD
              </button>
              <button
                type="button"
                onClick={() => setPriceCurrency('SYP')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  priceCurrency === 'SYP' ? 'bg-[#13263E] text-white' : 'text-slate-600'
                }`}
              >
                {isAr ? 'ل.س SYP' : 'SYP'}
              </button>
            </div>
          </div>

          {standingOrder.length > 0 && (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {standingOrder.map((orderItem, idx) => {
                const p = productMap.get(orderItem.productId);
                if (!p) return null;
                const unitProfit = orderItem.customPrice - p.purchaseCost;
                const marginPct =
                  orderItem.customPrice > 0 ? (unitProfit / orderItem.customPrice) * 100 : 0;
                const shownPrice =
                  priceCurrency === 'USD'
                    ? Number(orderItem.customPrice.toFixed(2))
                    : Math.round(orderItem.customPrice * rate);

                return (
                  <div key={orderItem.productId} className="p-3 bg-white space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {p.name}{' '}
                          <span className="font-normal text-slate-500">
                            ({formatWeightLabel(p.weightValue, p.weightUnit)})
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">
                          {isAr ? 'التكلفة:' : 'Cost:'}{' '}
                          <span className="font-mono-num">
                            {formatCurrency(p.purchaseCost, '$')}
                          </span>{' '}
                          · {isAr ? 'الربح/قطعة:' : 'Profit/ea:'}{' '}
                          <span
                            className={`font-mono-num font-semibold ${
                              unitProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {unitProfit >= 0 ? '+' : ''}
                            {formatCurrency(unitProfit, '$')} ({marginPct.toFixed(0)}%)
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setStandingOrder((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Remove product"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
                        <span className="text-xs text-slate-600">
                          {isAr ? 'الكمية' : 'Qty'}
                        </span>
                        <input
                          type="number"
                          min={1}
                          value={orderItem.quantity}
                          onChange={(e) => {
                            const val = Math.max(1, Number(e.target.value) || 1);
                            setStandingOrder((prev) =>
                              prev.map((it, i) => (i === idx ? { ...it, quantity: val } : it))
                            );
                          }}
                          className="w-16 text-right font-mono-num text-sm font-semibold bg-transparent text-slate-900 focus:outline-none"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
                        <span className="text-xs text-slate-600">
                          {priceCurrency === 'USD'
                            ? isAr
                              ? 'السعر ($)'
                              : 'Price ($)'
                            : isAr
                            ? 'السعر (ل.س)'
                            : 'Price (SYP)'}
                        </span>
                        <input
                          type="number"
                          step={priceCurrency === 'USD' ? '0.25' : '500'}
                          min={0}
                          value={shownPrice}
                          onChange={(e) => {
                            const raw = Math.max(0, Number(e.target.value) || 0);
                            const nextUsd =
                              priceCurrency === 'USD'
                                ? raw
                                : rate > 0
                                ? Number((raw / rate).toFixed(4))
                                : 0;
                            setStandingOrder((prev) =>
                              prev.map((it, i) =>
                                i === idx
                                  ? { ...it, customPrice: nextUsd, priceCurrency }
                                  : it
                              )
                            );
                          }}
                          className="w-24 text-right font-mono-num text-sm font-semibold bg-transparent text-slate-900 focus:outline-none"
                        />
                      </label>
                    </div>
                    <p className="text-[11px] font-mono-num text-slate-400">
                      {priceCurrency === 'USD'
                        ? `= ${formatSyp(orderItem.customPrice * rate, lang)} / unit`
                        : `= ${formatCurrency(orderItem.customPrice, '$')} / unit`}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Choose product + choose price right here */}
          {availableProducts.length > 0 ? (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <p className="text-xs font-semibold text-slate-700">
                {isAr
                  ? 'اختر المنتج ثم حدد الكمية والسعر الخاص بالعميل'
                  : 'Choose Product, Quantity & Client Price'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <select
                  value={selectedProdId}
                  onChange={(e) => handleSelectProductToAdd(e.target.value)}
                  className="sm:col-span-5 min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#13263E]"
                >
                  <option value="">
                    {isAr ? 'اختر منتجاً وحجمه...' : 'Select product & size...'}
                  </option>
                  {availableProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatWeightLabel(p.weightValue, p.weightUnit)}) — ${p.defaultPrice}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={addQty}
                  onChange={(e) => setAddQty(Math.max(1, Number(e.target.value) || 1))}
                  placeholder={isAr ? 'الكمية' : 'Qty'}
                  className="sm:col-span-2 min-h-[42px] px-2.5 rounded-xl border border-slate-200 bg-white font-mono-num text-xs text-center font-semibold"
                />
                <input
                  type="number"
                  step={priceCurrency === 'USD' ? '0.25' : '500'}
                  min={0}
                  value={addPriceInput}
                  onChange={(e) => setAddPriceInput(Math.max(0, Number(e.target.value) || 0))}
                  placeholder={priceCurrency === 'USD' ? 'Price $' : 'Price SYP'}
                  className="sm:col-span-3 min-h-[42px] px-2.5 rounded-xl border border-slate-200 bg-white font-mono-num text-xs text-right font-semibold"
                />
                <button
                  type="button"
                  disabled={!selectedProdId}
                  onClick={handleAddProduct}
                  className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-[#F7EFE0] text-[#13263E] text-xs font-semibold hover:bg-[#EFE0C2] disabled:opacity-40 inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.add}</span>
                </button>
              </div>
            </div>
          ) : products.length === 0 ? (
            <p className="text-xs text-amber-700">
              {isAr
                ? 'أضف منتجاتك في صفحة المنتجات أولاً.'
                : 'Add products in the Products page first so you can assign them.'}
            </p>
          ) : null}

          {standingOrder.length > 0 && (
            <div className="flex items-center justify-between text-xs pt-1 text-slate-600">
              <span>{isAr ? 'قيمة الطلبية الدورية:' : 'Recurring order total:'}</span>
              <span className="font-mono-num font-semibold text-slate-900">
                {formatCurrency(orderTotals.rev, '$')} · {formatSyp(orderTotals.rev * rate, lang)} (
                <span className="text-emerald-700">
                  +{formatCurrency(orderTotals.profit, '$')}
                </span>
                )
              </span>
            </div>
          )}
        </section>

        {/* Notes & Active */}
        <section className="space-y-3 pt-4 border-t border-slate-100">
          <label className="block">
            <span className="text-xs font-medium text-slate-700">
              {isAr ? 'ملاحظات' : 'Notes'}
            </span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isAr ? 'ملاحظات التوصيل أو الدفع...' : 'Delivery gate instructions, payment notes...'
              }
              className="mt-1 w-full p-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
            />
          </label>
          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="w-4 h-4 accent-[#13263E]"
            />
            <span>
              {isAr
                ? 'عميل نشط (تضمينه بالتنبيهات ومساعد المسارات)'
                : 'Active recurring client (include in reminders & route optimizer)'}
            </span>
          </label>
        </section>
      </form>
    </SheetModal>
  );
};
