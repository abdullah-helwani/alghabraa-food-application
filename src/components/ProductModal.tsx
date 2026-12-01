import React, { useEffect, useState } from 'react';
import {
  AppSettings,
  CurrencyCode,
  Product,
  ProductCategory,
  WeightUnit,
} from '../types';
import { CATEGORY_LABELS, getStrings } from '../i18n/translations';
import { formatCurrency, formatSyp } from '../utils/format';
import { DualCurrencyInput } from './DualCurrencyInput';
import { SheetModal } from './SheetModal';

interface ProductModalProps {
  open: boolean;
  editingProduct: Product | null;
  /** Optional prefill when clicking "Add Size Variant" on an existing product */
  prefillTemplate?: { name: string; category: ProductCategory } | null;
  settings: AppSettings;
  onClose: () => void;
  onSave: (product: Omit<Product, 'id'> & { id?: string }) => void;
  onDelete?: (productId: string) => void;
}

const CATEGORIES: ProductCategory[] = ['Ghee', 'Cooking Oil', 'Rice & Grains', 'Dairy', 'Other'];
const UNITS: WeightUnit[] = ['kg', 'g', 'L', 'pack'];

export const ProductModal: React.FC<ProductModalProps> = ({
  open,
  editingProduct,
  prefillTemplate,
  settings,
  onClose,
  onSave,
  onDelete,
}) => {
  const lang = settings.language;
  const isAr = lang === 'ar';
  const t = getStrings(lang);
  const rate = settings.usdToSypRate;

  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Ghee');
  const [weightValue, setWeightValue] = useState<number>(2);
  const [weightUnit, setWeightUnit] = useState<WeightUnit>('kg');
  const [purchaseCost, setPurchaseCost] = useState<number>(10);
  const [defaultPrice, setDefaultPrice] = useState<number>(14);
  const [inputCurrency, setInputCurrency] = useState<CurrencyCode>('USD');
  const [stockQty, setStockQty] = useState<number>(20);
  const [lowStockThreshold, setLowStockThreshold] = useState<number>(10);
  const [notes, setNotes] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    if (editingProduct) {
      setName(editingProduct.name);
      setCategory(editingProduct.category);
      setWeightValue(editingProduct.weightValue);
      setWeightUnit(editingProduct.weightUnit);
      setPurchaseCost(editingProduct.purchaseCost);
      setDefaultPrice(editingProduct.defaultPrice);
      setInputCurrency(editingProduct.inputCurrency || 'USD');
      setStockQty(editingProduct.stockQty);
      setLowStockThreshold(editingProduct.lowStockThreshold);
      setNotes(editingProduct.notes || '');
    } else if (prefillTemplate) {
      setName(prefillTemplate.name);
      setCategory(prefillTemplate.category);
      setWeightValue(1);
      setWeightUnit(prefillTemplate.category === 'Dairy' || prefillTemplate.category === 'Cooking Oil' ? 'L' : 'kg');
      setPurchaseCost(5);
      setDefaultPrice(7);
      setInputCurrency('USD');
      setStockQty(20);
      setLowStockThreshold(10);
      setNotes('');
    } else {
      setName('');
      setCategory('Ghee');
      setWeightValue(2);
      setWeightUnit('kg');
      setPurchaseCost(10);
      setDefaultPrice(14);
      setInputCurrency('USD');
      setStockQty(20);
      setLowStockThreshold(10);
      setNotes('');
    }
  }, [open, editingProduct, prefillTemplate]);

  const unitProfit = defaultPrice - purchaseCost;
  const marginPct = defaultPrice > 0 ? (unitProfit / defaultPrice) * 100 : 0;
  const canSave = name.trim().length > 0 && weightValue > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    onSave({
      id: editingProduct?.id,
      name: name.trim(),
      category,
      weightValue: Number(weightValue) || 1,
      weightUnit,
      purchaseCost: Math.max(0, Number(purchaseCost) || 0),
      defaultPrice: Math.max(0, Number(defaultPrice) || 0),
      inputCurrency,
      stockQty: Math.max(0, Math.round(Number(stockQty) || 0)),
      lowStockThreshold: Math.max(0, Math.round(Number(lowStockThreshold) || 0)),
      notes: notes.trim() || undefined,
    });
    onClose();
  };

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title={
        editingProduct
          ? isAr
            ? 'تعديل المنتج والحجم'
            : 'Edit Product & Size'
          : prefillTemplate
          ? isAr
            ? `إضافة حجم جديد · ${prefillTemplate.name}`
            : `Add Size Variant · ${prefillTemplate.name}`
          : isAr
          ? 'إضافة منتج جديد'
          : 'Add New Product'
      }
      subtitle={
        isAr
          ? 'حدد اسم المنتج، الوزن أو الحجم (1kg, 2kg, 1L...)، والتكلفة وسعر البيع بالدولار أو الليرة'
          : 'Set product name, size/weight (1kg, 2kg, 1L...), and USD or SYP prices'
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          {editingProduct && onDelete ? (
            confirmDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(editingProduct.id);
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
                {t.delete}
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
              {editingProduct
                ? isAr
                  ? 'حفظ التعديلات'
                  : 'Save Changes'
                : isAr
                ? 'إضافة المنتج'
                : 'Add Product'}
            </button>
          </div>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="text-xs font-medium text-slate-700">
            {isAr ? 'اسم المنتج *' : 'Product Name *'}
          </span>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              isAr ? 'مثال: سمنة بقري الغبراء، حليب طازج...' : 'e.g., Cow Ghee, Fresh Milk, Rice'
            }
            className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="text-xs font-medium text-slate-700">
              {isAr ? 'التصنيف' : 'Category'}
            </span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ProductCategory)}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[lang][c]}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">
              {isAr ? 'الوزن / الحجم *' : 'Weight / Size *'}
            </span>
            <input
              type="number"
              step="0.1"
              min={0.1}
              required
              value={weightValue}
              onChange={(e) => setWeightValue(Number(e.target.value) || 0)}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 font-mono-num text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">
              {isAr ? 'الوحدة' : 'Unit'}
            </span>
            <select
              value={weightUnit}
              onChange={(e) => setWeightUnit(e.target.value as WeightUnit)}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
            >
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <DualCurrencyInput
            label={isAr ? 'تكلفة الشراء للعبوة' : 'Your Purchase Cost'}
            usdValue={purchaseCost}
            usdToSypRate={rate}
            lang={lang}
            defaultCurrency={inputCurrency}
            onChangeUsd={(usd, curr) => {
              setPurchaseCost(usd);
              setInputCurrency(curr);
            }}
          />
          <DualCurrencyInput
            label={isAr ? 'سعر البيع الافتراضي' : 'Default Selling Price'}
            usdValue={defaultPrice}
            usdToSypRate={rate}
            lang={lang}
            defaultCurrency={inputCurrency}
            onChangeUsd={(usd, curr) => {
              setDefaultPrice(usd);
              setInputCurrency(curr);
            }}
          />
        </div>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-600">
            {isAr ? 'الربح الافتراضي للعبوة' : 'Default Profit per Unit'}
          </span>
          <span
            className={`font-mono-num font-semibold ${
              unitProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
            }`}
          >
            {unitProfit >= 0 ? '+' : ''}
            {formatCurrency(unitProfit, '$')} · {formatSyp(unitProfit * rate, lang)} (
            {marginPct.toFixed(1)}%)
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs font-medium text-slate-700">
              {isAr ? 'الكمية الحالية بالمخزون' : 'Current Stock (Units)'}
            </span>
            <input
              type="number"
              min={0}
              value={stockQty}
              onChange={(e) => setStockQty(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 font-mono-num text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-700">
              {isAr ? 'تنبيه انخفاض المخزون عند' : 'Low Stock Alert Level'}
            </span>
            <input
              type="number"
              min={0}
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 font-mono-num text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
            />
          </label>
        </div>

        <label className="block">
          <span className="text-xs font-medium text-slate-700">
            {isAr ? 'ملاحظات التعبئة' : 'Packaging / Notes'}
          </span>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={isAr ? 'مثال: تنكة معدنية، كرتونة...' : 'e.g., Tin can, carton of 6'}
            className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
          />
        </label>
      </form>
    </SheetModal>
  );
};
