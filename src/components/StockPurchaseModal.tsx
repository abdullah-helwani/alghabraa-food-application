import React, { useEffect, useMemo, useState } from 'react';
import { AppSettings, Product } from '../types';
import { getStrings } from '../i18n/translations';
import { formatCurrency, formatSyp, formatWeightLabel, todayISO } from '../utils/format';
import { DualCurrencyInput } from './DualCurrencyInput';
import { SheetModal } from './SheetModal';

interface StockPurchaseModalProps {
  open: boolean;
  products: Product[];
  initialProductId?: string;
  settings: AppSettings;
  onClose: () => void;
  onSubmit: (params: {
    productId: string;
    type: 'purchase' | 'adjustment';
    quantityDelta: number;
    unitCost: number;
    counterparty: string;
    date: string;
    notes?: string;
    updateProductCost: boolean;
  }) => void;
}

export const StockPurchaseModal: React.FC<StockPurchaseModalProps> = ({
  open,
  products,
  initialProductId,
  settings,
  onClose,
  onSubmit,
}) => {
  const lang = settings.language;
  const isAr = lang === 'ar';
  const t = getStrings(lang);
  const rate = settings.usdToSypRate;

  const [mode, setMode] = useState<'purchase' | 'adjustment'>('purchase');
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState<number>(10);
  const [adjustDirection, setAdjustDirection] = useState<'add' | 'remove'>('remove');
  const [unitCost, setUnitCost] = useState<number>(0);
  const [updateProductCost, setUpdateProductCost] = useState(true);
  const [supplier, setSupplier] = useState('');
  const [date, setDate] = useState(todayISO());
  const [notes, setNotes] = useState('');

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === productId) || products[0],
    [products, productId]
  );

  useEffect(() => {
    if (!open) return;
    setMode('purchase');
    const target = products.find((p) => p.id === initialProductId) || products[0];
    setProductId(target?.id || '');
    setUnitCost(target?.purchaseCost ?? 0);
    setQuantity(10);
    setAdjustDirection('remove');
    setUpdateProductCost(true);
    setSupplier('');
    setDate(todayISO());
    setNotes('');
  }, [open, initialProductId, products]);

  const handleProductChange = (nextId: string) => {
    setProductId(nextId);
    const p = products.find((item) => item.id === nextId);
    if (p) setUnitCost(p.purchaseCost);
  };

  const totalSpend = Math.abs(quantity) * unitCost;
  const canSubmit = !!selectedProduct && quantity > 0;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !selectedProduct) return;
    const delta =
      mode === 'purchase' ? quantity : adjustDirection === 'add' ? quantity : -quantity;
    onSubmit({
      productId: selectedProduct.id,
      type: mode,
      quantityDelta: delta,
      unitCost,
      counterparty:
        supplier.trim() ||
        (mode === 'purchase'
          ? isAr
            ? 'شراء من المورد'
            : 'Supplier Restock'
          : isAr
          ? 'تعديل يدوي'
          : 'Manual Count'),
      date,
      notes: notes.trim() || undefined,
      updateProductCost: mode === 'purchase' && updateProductCost,
    });
    onClose();
  };

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title={
        mode === 'purchase'
          ? isAr
            ? 'شراء وإدخال مخزون'
            : 'Buy / Restock Inventory'
          : isAr
          ? 'تعديل كمية المخزون'
          : 'Adjust Stock Count'
      }
      subtitle={
        isAr
          ? 'سجل المشتريات بالدولار أو الليرة السورية لتحديث المخزون والتكلفة'
          : 'Log supplier purchases in USD or SYP to update stock and unit cost'
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          <div>
            {mode === 'purchase' && (
              <>
                <span className="text-[11px] text-slate-500 block">
                  {isAr ? 'إجمالي الشراء' : 'Total Purchase Spend'}
                </span>
                <span className="text-sm font-mono-num font-semibold text-slate-900 block">
                  {formatCurrency(totalSpend, '$')}
                </span>
                <span className="text-[11px] font-mono-num text-slate-500">
                  {formatSyp(totalSpend * rate, lang)}
                </span>
              </>
            )}
          </div>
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
              disabled={!canSubmit}
              onClick={handleSave}
              className="min-h-[44px] px-5 rounded-xl bg-[#13263E] text-white text-sm font-semibold hover:bg-[#1B3454] disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              {mode === 'purchase'
                ? isAr
                  ? 'حفظ الشراء'
                  : 'Save Purchase'
                : isAr
                ? 'تطبيق التعديل'
                : 'Apply Adjustment'}
            </button>
          </div>
        </div>
      }
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100">
          <button
            type="button"
            onClick={() => setMode('purchase')}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'purchase' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {isAr ? 'شراء بضاعة (مورد)' : 'Buy Stock (Supplier)'}
          </button>
          <button
            type="button"
            onClick={() => setMode('adjustment')}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'adjustment' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {isAr ? 'تعديل جرد يدوي' : 'Manual Adjustment'}
          </button>
        </div>

        <label className="block">
          <span className="text-xs font-medium text-slate-700">
            {isAr ? 'المنتج' : 'Product'}
          </span>
          <select
            value={selectedProduct?.id || ''}
            onChange={(e) => handleProductChange(e.target.value)}
            className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({formatWeightLabel(p.weightValue, p.weightUnit)}) ·{' '}
                {isAr ? 'بالمخزون:' : 'Stock:'} {p.stockQty}
              </option>
            ))}
          </select>
        </label>

        {mode === 'adjustment' && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAdjustDirection('add')}
              className={`min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer ${
                adjustDirection === 'add'
                  ? 'border-[#13263E] bg-[#13263E] text-white'
                  : 'border-slate-200 text-slate-700'
              }`}
            >
              {isAr ? '+ إضافة للمخزون' : '+ Add to Stock'}
            </button>
            <button
              type="button"
              onClick={() => setAdjustDirection('remove')}
              className={`min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer ${
                adjustDirection === 'remove'
                  ? 'border-red-600 bg-red-600 text-white'
                  : 'border-slate-200 text-slate-700'
              }`}
            >
              {isAr ? '- خصم (تالف / استخدام)' : '- Deduct (Damaged / Loss)'}
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs font-medium text-slate-700">
              {mode === 'purchase'
                ? isAr
                  ? 'الكمية المشتراة'
                  : 'Quantity Bought'
                : isAr
                ? 'الكمية'
                : 'Quantity'}
            </span>
            <input
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 0))}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 font-mono-num text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">
              {isAr ? 'التاريخ' : 'Date'}
            </span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
            />
          </label>
        </div>

        {mode === 'purchase' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <DualCurrencyInput
                label={isAr ? 'تكلفة العبوة الواحدة' : 'Purchase Cost per Unit'}
                usdValue={unitCost}
                usdToSypRate={rate}
                lang={lang}
                onChangeUsd={(usd) => setUnitCost(usd)}
              />
              <label className="block">
                <span className="text-xs font-medium text-slate-700">
                  {isAr ? 'اسم المورد / المعمل' : 'Supplier Name'}
                </span>
                <input
                  type="text"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  placeholder={isAr ? 'مثال: مستودع الألبان المركزي' : 'e.g., Central Dairy Depot'}
                  className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
                />
              </label>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={updateProductCost}
                onChange={(e) => setUpdateProductCost(e.target.checked)}
                className="w-4 h-4 accent-[#13263E]"
              />
              <span>
                {isAr
                  ? 'تحديث تكلفة الشراء الأساسية لهذا المنتج لحساب الأرباح القادمة'
                  : "Update this product's unit cost for future profit calculations"}
              </span>
            </label>
          </>
        )}

        <label className="block">
          <span className="text-xs font-medium text-slate-700">
            {isAr ? 'ملاحظات (اختياري)' : 'Notes (optional)'}
          </span>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={isAr ? 'رقم الفاتورة أو سبب التعديل...' : 'Invoice # or adjustment note...'}
            className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
          />
        </label>
      </form>
    </SheetModal>
  );
};
