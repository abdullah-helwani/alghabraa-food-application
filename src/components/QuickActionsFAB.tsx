import React, { useState } from 'react';
import {
  PackagePlus,
  Plus,
  ShoppingBag,
  Truck,
  UserPlus,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Language } from '../types';
import { getStrings } from '../i18n/translations';

interface QuickActionsFABProps {
  lang: Language;
  onNewOrder: () => void;
  onNewClient: () => void;
  onNewStock: () => void;
  onNewProduct: () => void;
}

export const QuickActionsFAB: React.FC<QuickActionsFABProps> = ({
  lang,
  onNewOrder,
  onNewClient,
  onNewStock,
  onNewProduct,
}) => {
  const [open, setOpen] = useState(false);
  const t = getStrings(lang);

  const actions = [
    {
      id: 'order',
      label: t.qaNewOrder,
      icon: Truck,
      accent: 'bg-[#13263E] text-[#DFB464]',
      onClick: onNewOrder,
    },
    {
      id: 'client',
      label: t.qaNewClient,
      icon: UserPlus,
      accent: 'bg-[#C9973E] text-[#0C1A2B]',
      onClick: onNewClient,
    },
    {
      id: 'stock',
      label: t.qaNewStock,
      icon: PackagePlus,
      accent: 'bg-emerald-700 text-white',
      onClick: onNewStock,
    },
    {
      id: 'product',
      label: t.qaNewProduct,
      icon: ShoppingBag,
      accent: 'bg-slate-800 text-white',
      onClick: onNewProduct,
    },
  ];

  const handleAction = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <>
      {/* Subtle scrim when expanded */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-[#0C1A2B]/30 backdrop-blur-[1px]"
          />
        )}
      </AnimatePresence>

      {/* Fixed Bottom-Right FAB Stack */}
      <div className="fixed bottom-[76px] right-4 lg:bottom-7 lg:right-7 z-40 flex flex-col items-end gap-2.5">
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col items-end gap-2 mb-1"
            >
              {actions.map((action, idx) => {
                const Icon = action.icon;
                return (
                  <motion.button
                    key={action.id}
                    type="button"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.03, duration: 0.14 }}
                    onClick={() => handleAction(action.onClick)}
                    className="min-h-[46px] pl-4 pr-3 rounded-2xl bg-white border border-slate-200 shadow-lg hover:bg-slate-50 flex items-center gap-3 text-sm font-semibold text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{action.label}</span>
                    <span
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${action.accent}`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                  </motion.button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={t.quickActions}
          className="w-14 h-14 rounded-2xl bg-[#13263E] hover:bg-[#1B3454] text-[#DFB464] shadow-xl shadow-[#0C1A2B]/30 border border-[#C9973E]/40 flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
        >
          <motion.span
            animate={{ rotate: open ? 90 : 0 }}
            transition={{ duration: 0.16 }}
            className="flex items-center justify-center"
          >
            {open ? <X className="w-6 h-6" /> : <Plus className="w-6 h-6" />}
          </motion.span>
        </button>
      </div>
    </>
  );
};
