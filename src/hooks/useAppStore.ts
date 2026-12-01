import { useCallback, useEffect, useState } from 'react';
import {
  createEmptyData,
  createSeedData,
  DEFAULT_WHATSAPP_TEMPLATES,
} from '../data/seedData';
import {
  AppData,
  AppSettings,
  AreaItem,
  Client,
  CurrencyCode,
  DeliverySale,
  ExchangeRateEntry,
  Product,
  SaleLineItem,
  StockMovement,
  WhatsAppTemplate,
} from '../types';
import {
  addDaysISO,
  formatWeightLabel,
  generateId,
  isClientTriggeredByReminder,
  isValidSyrianPhone,
  sanitizeSyrianPhoneInput,
  todayISO,
  unitWeightToKg,
} from '../utils/format';

const STORAGE_KEY = 'alghabraa_food_offline_db_v2';
const LEGACY_KEY = 'alghabraa_food_offline_db_v1';

function migrateData(rawObj: Partial<AppData>): AppData {
  const fallback = createEmptyData();
  const rate = rawObj.settings?.usdToSypRate || 15000;

  // Derive areas if missing from legacy storage
  let areas: AreaItem[] = Array.isArray(rawObj.areas) ? rawObj.areas : [];
  const rawClients: Client[] = Array.isArray(rawObj.clients) ? rawObj.clients : [];
  if (areas.length === 0 && rawClients.length > 0) {
    const names = Array.from(new Set(rawClients.map((c) => c.area.trim()).filter(Boolean)));
    areas = names.map((name, idx) => ({
      id: `area_mig_${idx}`,
      name,
    }));
  }

  // Normalize phone numbers to Syrian 09 format if legacy had +963
  const clients: Client[] = rawClients.map((c) => {
    let digits = sanitizeSyrianPhoneInput(c.phone || '');
    if (c.phone && c.phone.replace(/\D/g, '').startsWith('9639')) {
      digits = '0' + c.phone.replace(/\D/g, '').slice(3, 12);
    }
    return {
      ...c,
      phone: isValidSyrianPhone(digits) ? digits : digits || '0900000000',
    };
  });

  const sales: DeliverySale[] = (Array.isArray(rawObj.sales) ? rawObj.sales : []).map((s) => {
    const r = s.exchangeRateAtSale || rate;
    return {
      ...s,
      exchangeRateAtSale: r,
      totalRevenueSyp: s.totalRevenueSyp ?? s.totalRevenue * r,
      totalCostSyp: s.totalCostSyp ?? s.totalCost * r,
      totalProfitSyp: s.totalProfitSyp ?? s.totalProfit * r,
      saleCurrency: s.saleCurrency || 'USD',
    };
  });

  const stockMovements: StockMovement[] = (
    Array.isArray(rawObj.stockMovements) ? rawObj.stockMovements : []
  ).map((m) => {
    const r = m.exchangeRateAtMovement || rate;
    return {
      ...m,
      exchangeRateAtMovement: r,
      totalAmountSyp: m.totalAmountSyp ?? m.totalAmount * r,
    };
  });

  const exchangeRateHistory: ExchangeRateEntry[] =
    Array.isArray(rawObj.exchangeRateHistory) && rawObj.exchangeRateHistory.length > 0
      ? rawObj.exchangeRateHistory
      : [
          {
            id: 'rate_mig_0',
            date: todayISO(),
            timestamp: Date.now(),
            rate,
            note: 'Current rate',
          },
        ];

  const templates =
    Array.isArray(rawObj.settings?.whatsappTemplates) &&
    rawObj.settings!.whatsappTemplates.length > 0
      ? rawObj.settings!.whatsappTemplates
      : DEFAULT_WHATSAPP_TEMPLATES;

  return {
    areas,
    exchangeRateHistory,
    products: Array.isArray(rawObj.products) ? rawObj.products : [],
    clients,
    sales,
    stockMovements,
    settings: {
      ...fallback.settings,
      ...(rawObj.settings || {}),
      usdToSypRate: rate,
      whatsappTemplates: templates,
      activeWhatsappTemplateId:
        rawObj.settings?.activeWhatsappTemplateId || templates[0].id,
    },
    isSampleData: !!rawObj.isSampleData,
  };
}

function loadInitialData(): AppData {
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      return migrateData(JSON.parse(rawV2) as Partial<AppData>);
    }
    const rawV1 = localStorage.getItem(LEGACY_KEY);
    if (rawV1) {
      const parsed = JSON.parse(rawV1) as Partial<AppData>;
      if (!parsed.isSampleData) {
        return migrateData(parsed);
      }
    }
  } catch {
    // Ignore storage corruption
  }
  return createSeedData();
}

export function useAppStore() {
  const [data, setData] = useState<AppData>(loadInitialData);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  // Sync HTML dir & lang attributes with selected language
  useEffect(() => {
    const lang = data.settings.language;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [data.settings.language]);

  // Persist offline to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors
    }
  }, [data]);

  const triggerDueReminderNotification = useCallback(
    (force = false) => {
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission !== 'granted') return;

      const dueClients = data.clients.filter((c) =>
        isClientTriggeredByReminder(c, data.settings)
      );
      if (dueClients.length === 0) {
        if (force) {
          new Notification(
            data.settings.language === 'ar' ? 'الغبراء فوود' : 'alghabraa food',
            {
              body:
                data.settings.language === 'ar'
                  ? 'لا توجد طلبيات مستحقة حسب إعدادات التذكير الحالية.'
                  : 'All scheduled clients are up to date for your reminder schedule.',
              icon: '/pwa-192x192.png',
            }
          );
        }
        return;
      }

      const lastNotifKey = 'alghabraa_last_notif_date';
      const today = todayISO();
      if (!force && localStorage.getItem(lastNotifKey) === today) return;

      const names = dueClients
        .slice(0, 3)
        .map((c) => `${c.name} (${c.area})`)
        .join(', ');
      const extra = dueClients.length > 3 ? ` +${dueClients.length - 3}` : '';

      new Notification(
        data.settings.language === 'ar'
          ? `الغبراء فوود — ${dueClients.length} عملاء بحاجة للتواصل`
          : `alghabraa food — ${dueClients.length} client reminder${dueClients.length > 1 ? 's' : ''}`,
        {
          body: `${names}${extra}`,
          icon: '/pwa-192x192.png',
        }
      );
      localStorage.setItem(lastNotifKey, today);
    },
    [data.clients, data.settings]
  );

  useEffect(() => {
    if (data.settings.notificationsEnabled) {
      triggerDueReminderNotification(false);
    }
  }, [data.settings.notificationsEnabled, triggerDueReminderNotification]);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast(
        data.settings.language === 'ar'
          ? 'الإشعارات غير مدعومة في هذا المتصفح.'
          : 'Device notifications are not supported in this browser.'
      );
      return false;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setData((prev) => ({
        ...prev,
        settings: { ...prev.settings, notificationsEnabled: true },
      }));
      showToast(
        data.settings.language === 'ar'
          ? 'تم تفعيل تنبيهات التوصيل.'
          : 'Delivery reminder alerts enabled.'
      );
      setTimeout(() => triggerDueReminderNotification(true), 250);
      return true;
    }
    showToast(
      data.settings.language === 'ar'
        ? 'تم رفض إذن الإشعارات من المتصفح.'
        : 'Notification permission was blocked in browser settings.'
    );
    return false;
  }, [data.settings.language, showToast, triggerDueReminderNotification]);

  // Areas CRUD
  const addArea = useCallback(
    (name: string, notes?: string, lat?: number, lng?: number): AreaItem | null => {
      const clean = name.trim();
      if (!clean) return null;
      const existing = data.areas.find(
        (a) => a.name.trim().toLowerCase() === clean.toLowerCase()
      );
      if (existing) {
        showToast(
          data.settings.language === 'ar'
            ? `المنطقة "${existing.name}" موجودة مسبقاً.`
            : `Area "${existing.name}" already exists.`
        );
        return existing;
      }
      const created: AreaItem = {
        id: generateId('area'),
        name: clean,
        notes: notes?.trim() || undefined,
        lat,
        lng,
      };
      setData((prev) => ({
        ...prev,
        areas: [...prev.areas, created],
      }));
      showToast(
        data.settings.language === 'ar'
          ? `تمت إضافة منطقة "${clean}".`
          : `Added area "${clean}".`
      );
      return created;
    },
    [data.areas, data.settings.language, showToast]
  );

  const updateArea = useCallback(
    (areaId: string, updates: { name: string; notes?: string; lat?: number; lng?: number }) => {
      const cleanName = updates.name.trim();
      if (!cleanName) return;
      setData((prev) => {
        const target = prev.areas.find((a) => a.id === areaId);
        if (!target) return prev;
        const oldName = target.name;
        return {
          ...prev,
          areas: prev.areas.map((a) =>
            a.id === areaId
              ? {
                  ...a,
                  name: cleanName,
                  notes: updates.notes?.trim() || undefined,
                  lat: updates.lat,
                  lng: updates.lng,
                }
              : a
          ),
          clients:
            oldName !== cleanName
              ? prev.clients.map((c) =>
                  c.area.trim().toLowerCase() === oldName.trim().toLowerCase()
                    ? { ...c, area: cleanName }
                    : c
                )
              : prev.clients,
        };
      });
      showToast(data.settings.language === 'ar' ? 'تم تحديث المنطقة.' : 'Area updated.');
    },
    [data.settings.language, showToast]
  );

  const deleteArea = useCallback(
    (areaId: string) => {
      setData((prev) => ({
        ...prev,
        areas: prev.areas.filter((a) => a.id !== areaId),
      }));
      showToast(data.settings.language === 'ar' ? 'تم حذف المنطقة.' : 'Area removed.');
    },
    [data.settings.language, showToast]
  );

  // Exchange Rate History CRUD
  const setUsdExchangeRate = useCallback(
    (newRate: number, date?: string, note?: string) => {
      const safeRate = Math.max(1, Math.round(newRate));
      const entryDate = date || todayISO();
      const entry: ExchangeRateEntry = {
        id: generateId('rate'),
        date: entryDate,
        timestamp: Date.now(),
        rate: safeRate,
        note: note?.trim() || undefined,
      };
      setData((prev) => {
        const nextHistory = [entry, ...prev.exchangeRateHistory].sort((a, b) =>
          b.date !== a.date ? b.date.localeCompare(a.date) : b.timestamp - a.timestamp
        );
        const latestRate = entryDate >= todayISO() ? safeRate : prev.settings.usdToSypRate;
        return {
          ...prev,
          exchangeRateHistory: nextHistory,
          settings: {
            ...prev.settings,
            usdToSypRate: entryDate === todayISO() ? safeRate : latestRate,
          },
        };
      });
      showToast(
        data.settings.language === 'ar'
          ? `تم حفظ سعر الصرف: $1 = ${safeRate.toLocaleString()} ل.س`
          : `Saved USD rate: $1 = ${safeRate.toLocaleString()} SYP`
      );
    },
    [data.settings.language, showToast]
  );

  const deleteExchangeRateEntry = useCallback(
    (entryId: string) => {
      setData((prev) => {
        const remaining = prev.exchangeRateHistory.filter((r) => r.id !== entryId);
        return {
          ...prev,
          exchangeRateHistory: remaining,
          settings: {
            ...prev.settings,
            usdToSypRate: remaining[0]?.rate || prev.settings.usdToSypRate,
          },
        };
      });
      showToast(
        data.settings.language === 'ar' ? 'تم حذف سجل سعر الصرف.' : 'Rate entry deleted.'
      );
    },
    [data.settings.language, showToast]
  );

  // WhatsApp Templates CRUD
  const saveWhatsappTemplate = useCallback(
    (tpl: Omit<WhatsAppTemplate, 'id'> & { id?: string }, setActive = false) => {
      setData((prev) => {
        const id = tpl.id || generateId('tpl');
        const exists = prev.settings.whatsappTemplates.some((t) => t.id === id);
        const nextTemplates = exists
          ? prev.settings.whatsappTemplates.map((t) =>
              t.id === id ? { id, name: tpl.name.trim(), body: tpl.body } : t
            )
          : [...prev.settings.whatsappTemplates, { id, name: tpl.name.trim(), body: tpl.body }];
        return {
          ...prev,
          settings: {
            ...prev.settings,
            whatsappTemplates: nextTemplates,
            activeWhatsappTemplateId: setActive
              ? id
              : prev.settings.activeWhatsappTemplateId,
          },
        };
      });
      showToast(
        data.settings.language === 'ar' ? 'تم حفظ قالب رسالة الواتساب.' : 'WhatsApp template saved.'
      );
    },
    [data.settings.language, showToast]
  );

  const deleteWhatsappTemplate = useCallback(
    (tplId: string) => {
      setData((prev) => {
        const remaining = prev.settings.whatsappTemplates.filter((t) => t.id !== tplId);
        if (remaining.length === 0) return prev;
        return {
          ...prev,
          settings: {
            ...prev.settings,
            whatsappTemplates: remaining,
            activeWhatsappTemplateId:
              prev.settings.activeWhatsappTemplateId === tplId
                ? remaining[0].id
                : prev.settings.activeWhatsappTemplateId,
          },
        };
      });
      showToast(data.settings.language === 'ar' ? 'تم حذف القالب.' : 'Template removed.');
    },
    [data.settings.language, showToast]
  );

  // Product CRUD
  const saveProduct = useCallback(
    (productInput: Omit<Product, 'id'> & { id?: string }) => {
      setData((prev) => {
        if (productInput.id) {
          return {
            ...prev,
            products: prev.products.map((p) =>
              p.id === productInput.id ? { ...p, ...productInput, id: p.id } : p
            ),
          };
        }
        const newProduct: Product = {
          ...productInput,
          id: generateId('prod'),
        };
        return {
          ...prev,
          products: [newProduct, ...prev.products],
        };
      });
      showToast(
        productInput.id
          ? data.settings.language === 'ar'
            ? 'تم تحديث المنتج.'
            : 'Product updated.'
          : data.settings.language === 'ar'
          ? 'تمت إضافة المنتج.'
          : 'Product added to catalog.'
      );
    },
    [data.settings.language, showToast]
  );

  const deleteProduct = useCallback(
    (productId: string) => {
      setData((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== productId),
        clients: prev.clients.map((c) => ({
          ...c,
          standingOrder: c.standingOrder.filter((o) => o.productId !== productId),
        })),
      }));
      showToast(data.settings.language === 'ar' ? 'تم حذف المنتج.' : 'Product removed.');
    },
    [data.settings.language, showToast]
  );

  // Stock Purchase / Adjustment
  const recordStockMovement = useCallback(
    (params: {
      productId: string;
      type: 'purchase' | 'adjustment';
      quantityDelta: number;
      unitCost: number; // USD
      counterparty: string;
      date?: string;
      notes?: string;
      updateProductCost?: boolean;
    }) => {
      setData((prev) => {
        const product = prev.products.find((p) => p.id === params.productId);
        if (!product) return prev;
        const rate = prev.settings.usdToSypRate;
        const totalUsd = Math.abs(params.quantityDelta) * params.unitCost;

        const nextStock = Math.max(0, product.stockQty + params.quantityDelta);
        const movement: StockMovement = {
          id: generateId('mov'),
          date: params.date || todayISO(),
          timestamp: Date.now(),
          type: params.type,
          productId: product.id,
          productName: product.name,
          weightLabel: formatWeightLabel(product.weightValue, product.weightUnit),
          quantityDelta: params.quantityDelta,
          unitCost: params.unitCost,
          totalAmount: totalUsd,
          exchangeRateAtMovement: rate,
          totalAmountSyp: totalUsd * rate,
          counterparty:
            params.counterparty.trim() ||
            (params.type === 'purchase' ? 'Supplier' : 'Stock Adjustment'),
          notes: params.notes,
        };

        return {
          ...prev,
          products: prev.products.map((p) =>
            p.id === product.id
              ? {
                  ...p,
                  stockQty: nextStock,
                  purchaseCost:
                    params.type === 'purchase' && params.updateProductCost
                      ? params.unitCost
                      : p.purchaseCost,
                }
              : p
          ),
          stockMovements: [movement, ...prev.stockMovements],
        };
      });
      showToast(
        params.type === 'purchase'
          ? data.settings.language === 'ar'
            ? 'تم تسجيل شراء المخزون وتحديث الكمية.'
            : 'Stock purchase saved and inventory updated.'
          : data.settings.language === 'ar'
          ? 'تم تعديل المخزون.'
          : 'Inventory count adjusted.'
      );
    },
    [data.settings.language, showToast]
  );

  // Client CRUD
  const saveClient = useCallback(
    (clientInput: Omit<Client, 'id'> & { id?: string }) => {
      setData((prev) => {
        // Ensure area is stored in saved areas list
        const areaName = clientInput.area.trim();
        let nextAreas = prev.areas;
        if (
          areaName &&
          !prev.areas.some((a) => a.name.trim().toLowerCase() === areaName.toLowerCase())
        ) {
          nextAreas = [
            ...prev.areas,
            { id: generateId('area'), name: areaName, lat: clientInput.lat, lng: clientInput.lng },
          ];
        }

        if (clientInput.id) {
          return {
            ...prev,
            areas: nextAreas,
            clients: prev.clients.map((c) =>
              c.id === clientInput.id ? { ...c, ...clientInput, id: c.id } : c
            ),
          };
        }
        const newClient: Client = {
          ...clientInput,
          id: generateId('cli'),
        };
        return {
          ...prev,
          areas: nextAreas,
          clients: [newClient, ...prev.clients],
        };
      });
      showToast(
        clientInput.id
          ? data.settings.language === 'ar'
            ? 'تم تحديث بيانات العميل.'
            : 'Client profile updated.'
          : data.settings.language === 'ar'
          ? 'تم حفظ العميل الجديد.'
          : 'New client saved.'
      );
    },
    [data.settings.language, showToast]
  );

  const deleteClient = useCallback(
    (clientId: string) => {
      setData((prev) => ({
        ...prev,
        clients: prev.clients.filter((c) => c.id !== clientId),
      }));
      showToast(data.settings.language === 'ar' ? 'تم حذف العميل.' : 'Client deleted.');
    },
    [data.settings.language, showToast]
  );

  const rescheduleClient = useCallback(
    (clientId: string, nextDateISO: string) => {
      setData((prev) => ({
        ...prev,
        clients: prev.clients.map((c) =>
          c.id === clientId ? { ...c, nextDeliveryDate: nextDateISO } : c
        ),
      }));
      showToast(
        data.settings.language === 'ar'
          ? `تم تأجيل الموعد إلى ${nextDateISO}.`
          : `Delivery rescheduled to ${nextDateISO}.`
      );
    },
    [data.settings.language, showToast]
  );

  // Complete Delivery with historical USD->SYP rate locking
  const completeDelivery = useCallback(
    (params: {
      clientId: string;
      date: string;
      items: { productId: string; quantity: number; unitSellPrice: number }[];
      paid: boolean;
      notes?: string;
      advanceSchedule: boolean;
      saleCurrency?: CurrencyCode;
      exchangeRateOverride?: number;
    }) => {
      setData((prev) => {
        const client = prev.clients.find((c) => c.id === params.clientId);
        if (!client) return prev;

        const rate = params.exchangeRateOverride || prev.settings.usdToSypRate;
        const productMap = new Map(prev.products.map((p) => [p.id, p]));
        const saleItems: SaleLineItem[] = [];
        const newMovements: StockMovement[] = [];
        const stockDeductions = new Map<string, number>();

        let totalRevenue = 0;
        let totalCost = 0;
        let totalProfit = 0;
        let totalWeightKg = 0;

        for (const row of params.items) {
          if (row.quantity <= 0) continue;
          const product = productMap.get(row.productId);
          if (!product) continue;

          const revenue = row.unitSellPrice * row.quantity;
          const cost = product.purchaseCost * row.quantity;
          const profit = revenue - cost;
          const weightKg = unitWeightToKg(product.weightValue, product.weightUnit) * row.quantity;
          const weightLabel = formatWeightLabel(product.weightValue, product.weightUnit);

          saleItems.push({
            productId: product.id,
            productName: product.name,
            weightLabel,
            weightKg,
            quantity: row.quantity,
            unitCost: product.purchaseCost,
            unitSellPrice: row.unitSellPrice,
            revenue,
            cost,
            profit,
          });

          totalRevenue += revenue;
          totalCost += cost;
          totalProfit += profit;
          totalWeightKg += weightKg;

          stockDeductions.set(product.id, (stockDeductions.get(product.id) || 0) + row.quantity);

          newMovements.push({
            id: generateId('mov'),
            date: params.date,
            timestamp: Date.now(),
            type: 'sale',
            productId: product.id,
            productName: product.name,
            weightLabel,
            quantityDelta: -row.quantity,
            unitCost: product.purchaseCost,
            totalAmount: revenue,
            exchangeRateAtMovement: rate,
            totalAmountSyp: revenue * rate,
            counterparty: `${client.name} (${client.shopName})`,
            notes: params.notes,
          });
        }

        if (saleItems.length === 0) return prev;

        const newSale: DeliverySale = {
          id: generateId('sale'),
          date: params.date,
          timestamp: Date.now(),
          clientId: client.id,
          clientName: client.name,
          shopName: client.shopName,
          area: client.area,
          items: saleItems,
          totalRevenue,
          totalCost,
          totalProfit,
          exchangeRateAtSale: rate,
          totalRevenueSyp: totalRevenue * rate,
          totalCostSyp: totalCost * rate,
          totalProfitSyp: totalProfit * rate,
          saleCurrency: params.saleCurrency || 'USD',
          totalWeightKg,
          paid: params.paid,
          notes: params.notes,
        };

        const updatedProducts = prev.products.map((p) => {
          const deduct = stockDeductions.get(p.id) || 0;
          if (deduct === 0) return p;
          return { ...p, stockQty: Math.max(0, p.stockQty - deduct) };
        });

        const updatedClients = prev.clients.map((c) => {
          if (c.id !== client.id) return c;
          return {
            ...c,
            lastDeliveryDate: params.date,
            nextDeliveryDate: params.advanceSchedule
              ? addDaysISO(params.date, Math.max(1, c.frequencyDays))
              : c.nextDeliveryDate,
          };
        });

        return {
          ...prev,
          products: updatedProducts,
          clients: updatedClients,
          sales: [newSale, ...prev.sales],
          stockMovements: [...newMovements, ...prev.stockMovements],
        };
      });

      showToast(
        data.settings.language === 'ar'
          ? 'تم تسجيل التوصيل بسعر الصرف الحالي وخصم المخزون.'
          : 'Delivery logged with locked exchange rate & stock deducted.'
      );
    },
    [data.settings.language, showToast]
  );

  const deleteSale = useCallback(
    (saleId: string) => {
      setData((prev) => ({
        ...prev,
        sales: prev.sales.filter((s) => s.id !== saleId),
      }));
      showToast(data.settings.language === 'ar' ? 'تم حذف سجل الطلبية.' : 'Order record deleted.');
    },
    [data.settings.language, showToast]
  );

  const toggleSalePaid = useCallback((saleId: string) => {
    setData((prev) => ({
      ...prev,
      sales: prev.sales.map((s) => (s.id === saleId ? { ...s, paid: !s.paid } : s)),
    }));
  }, []);

  const updateSettings = useCallback(
    (partial: Partial<AppSettings>) => {
      setData((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...partial },
      }));
      showToast(data.settings.language === 'ar' ? 'تم حفظ الإعدادات.' : 'Settings saved.');
    },
    [data.settings.language, showToast]
  );

  const importBackupJSON = useCallback(
    (rawText: string) => {
      try {
        const parsed = JSON.parse(rawText) as Partial<AppData>;
        if (!Array.isArray(parsed.products) || !Array.isArray(parsed.clients)) {
          showToast(
            data.settings.language === 'ar'
              ? 'ملف النسخة الاحتياطية غير صالح.'
              : 'Invalid backup file format.'
          );
          return false;
        }
        setData(migrateData({ ...parsed, isSampleData: false }));
        showToast(
          data.settings.language === 'ar'
            ? 'تمت استعادة النسخة الاحتياطية بنجاح.'
            : 'Offline backup restored successfully.'
        );
        return true;
      } catch {
        showToast(
          data.settings.language === 'ar'
            ? 'تعذرت قراءة الملف.'
            : 'Could not read backup file.'
        );
        return false;
      }
    },
    [data.settings.language, showToast]
  );

  const clearAllData = useCallback(() => {
    setData((prev) => ({
      ...createEmptyData(),
      settings: {
        ...createEmptyData().settings,
        language: prev.settings.language,
        usdToSypRate: prev.settings.usdToSypRate,
      },
    }));
    showToast(
      data.settings.language === 'ar'
        ? 'تم مسح البيانات — جاهز لبياناتك الحقيقية.'
        : 'Workspace cleared — ready for your own data.'
    );
  }, [data.settings.language, showToast]);

  const loadSampleData = useCallback(() => {
    setData((prev) => ({
      ...createSeedData(),
      settings: {
        ...createSeedData().settings,
        language: prev.settings.language,
      },
    }));
    showToast(
      data.settings.language === 'ar'
        ? 'تمت استعادة البيانات التجريبية.'
        : 'Sample Al Ghabra Food data restored.'
    );
  }, [data.settings.language, showToast]);

  return {
    data,
    toast,
    showToast,
    requestNotificationPermission,
    triggerDueReminderNotification,
    addArea,
    updateArea,
    deleteArea,
    setUsdExchangeRate,
    deleteExchangeRateEntry,
    saveWhatsappTemplate,
    deleteWhatsappTemplate,
    saveProduct,
    deleteProduct,
    recordStockMovement,
    saveClient,
    deleteClient,
    rescheduleClient,
    completeDelivery,
    deleteSale,
    toggleSalePaid,
    updateSettings,
    importBackupJSON,
    clearAllData,
    loadSampleData,
  };
}
