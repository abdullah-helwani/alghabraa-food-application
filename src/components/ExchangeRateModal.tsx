import React, { useEffect, useState } from 'react';
import { Trash2, TrendingUp } from 'lucide-react';
import { AppSettings, ExchangeRateEntry } from '../types';
import { formatFullDate, formatSyp, todayISO } from '../utils/format';
import { SheetModal } from './SheetModal';

interface ExchangeRateModalProps {
  open: boolean;
  settings: AppSettings;
  history: ExchangeRateEntry[];
  onClose: () => void;
  onSaveRate: (rate: number, date?: string, note?: string) => void;
  onDeleteEntry: (id: string) => void;
}

export const ExchangeRateModal: React.FC<ExchangeRateModalProps> = ({
  open,
  settings,
  history,
  onClose,
  onSaveRate,
  onDeleteEntry,
}) => {
  const lang = settings.language;
  const isAr = lang === 'ar';

  const [rateValue, setRateValue] = useState<number>(settings.usdToSypRate);
  const [date, setDate] = useState<string>(todayISO());
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    setRateValue(settings.usdToSypRate);
    setDate(todayISO());
    setNote('');
  }, [open, settings.usdToSypRate]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (rateValue <= 0) return;
    onSaveRate(rateValue, date, note);
    setNote('');
  };

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title={isAr ? 'سعر صرف الدولار (USD → ل.س)' : 'USD to SYP Exchange Rate'}
      subtitle={
        isAr
          ? 'حدّث سعر الدولار اليومي واحتفظ بسجل تاريخي لمعرفة سعر الصرف في كل فاتورة'
          : 'Update daily USD rate and keep a historical log for past sales comparison'
      }
    >
      <div className="space-y-5">
        <form onSubmit={handleSave} className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                {isAr ? 'سعر 1 دولار بالليرة السورية' : '1 USD in Syrian Pounds (SYP)'}
              </span>
              <input
                type="number"
                min={1}
                step={100}
                required
                value={rateValue}
                onChange={(e) => setRateValue(Math.max(1, Number(e.target.value) || 0))}
                className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white font-mono-num text-base font-bold text-[#13263E] focus:outline-none focus:border-[#13263E]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-700">
                {isAr ? 'التاريخ' : 'Date'}
              </span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#13263E]"
              />
            </label>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isAr ? 'ملاحظة (مثال: سعر الصباح، إغلاق السوق)' : 'Optional note (e.g. Morning market rate)'}
              className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#13263E]"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-xl bg-[#13263E] text-white text-xs font-semibold hover:bg-[#1B3454] cursor-pointer whitespace-nowrap"
            >
              {isAr ? 'حفظ سعر الصرف' : 'Save Rate'}
            </button>
          </div>

          <p className="text-xs text-slate-500 font-mono-num">
            {isAr ? 'مثال:' : 'Preview:'} $100 = {formatSyp(100 * rateValue, lang)}
          </p>
        </form>

        <div>
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#B8862D]" />
              <span>{isAr ? 'السجل التاريخي لسعر الدولار' : 'Historical USD Rate Log'}</span>
            </h3>
            <span className="text-xs text-slate-400">{history.length}</span>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {history.map((entry) => (
              <div
                key={entry.id}
                className="px-3.5 py-2.5 bg-white flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-mono-num font-semibold text-slate-900">
                    $1 = {formatSyp(entry.rate, lang)}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {formatFullDate(entry.date, lang)}
                    {entry.note ? ` · ${entry.note}` : ''}
                  </p>
                </div>
                {history.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteEntry(entry.id)}
                    aria-label="Delete rate entry"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </SheetModal>
  );
};
