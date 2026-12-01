import React, { useState } from 'react';
import { CurrencyCode, Language } from '../types';
import { formatCurrency, formatSyp } from '../utils/format';

interface DualCurrencyInputProps {
  label: string;
  usdValue: number;
  usdToSypRate: number;
  lang: Language;
  defaultCurrency?: CurrencyCode;
  onChangeUsd: (nextUsd: number, inputCurrency: CurrencyCode) => void;
  compact?: boolean;
}

export const DualCurrencyInput: React.FC<DualCurrencyInputProps> = ({
  label,
  usdValue,
  usdToSypRate,
  lang,
  defaultCurrency = 'USD',
  onChangeUsd,
  compact = false,
}) => {
  const [mode, setMode] = useState<CurrencyCode>(defaultCurrency);

  const displayedVal =
    mode === 'USD'
      ? Number(usdValue.toFixed(2))
      : Math.round(usdValue * usdToSypRate);

  const handleNumberChange = (raw: string) => {
    const parsed = Math.max(0, Number(raw) || 0);
    if (mode === 'USD') {
      onChangeUsd(parsed, 'USD');
    } else {
      const convertedUsd = usdToSypRate > 0 ? parsed / usdToSypRate : 0;
      onChangeUsd(Number(convertedUsd.toFixed(4)), 'SYP');
    }
  };

  return (
    <div className="block">
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-xs font-medium text-slate-700 truncate">{label}</span>
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setMode('USD')}
            className={`px-2 py-0.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'USD' ? 'bg-[#13263E] text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            $ USD
          </button>
          <button
            type="button"
            onClick={() => setMode('SYP')}
            className={`px-2 py-0.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'SYP' ? 'bg-[#13263E] text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {lang === 'ar' ? 'ل.س' : 'SYP'}
          </button>
        </div>
      </div>

      <input
        type="number"
        inputMode="decimal"
        step={mode === 'USD' ? '0.25' : '500'}
        min={0}
        value={displayedVal}
        onChange={(e) => handleNumberChange(e.target.value)}
        className={`w-full ${
          compact ? 'min-h-[40px] px-2.5 text-xs' : 'min-h-[44px] px-3 text-sm'
        } rounded-xl border border-slate-200 bg-white font-mono-num font-semibold text-slate-900 focus:outline-none focus:border-[#13263E]`}
      />

      <p className="text-[11px] font-mono-num text-slate-500 mt-1">
        {mode === 'USD'
          ? `≈ ${formatSyp(usdValue * usdToSypRate, lang)}`
          : `≈ ${formatCurrency(usdValue, '$')}`}
      </p>
    </div>
  );
};
