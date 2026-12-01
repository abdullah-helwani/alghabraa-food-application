import {
  AppSettings,
  Client,
  Language,
  Product,
  WeightUnit,
} from '../types';

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function daysDiffFromToday(targetISO: string): number {
  const [ty, tm, td] = todayISO().split('-').map(Number);
  const [y, m, d] = targetISO.split('-').map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const targetUtc = Date.UTC(y, m - 1, d);
  return Math.round((targetUtc - todayUtc) / 86400000);
}

export function formatShortDate(iso: string, lang: Language = 'en'): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(lang === 'ar' ? 'ar-SY' : 'en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatFullDate(iso: string, lang: Language = 'en'): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(lang === 'ar' ? 'ar-SY' : 'en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDueLabel(
  targetISO: string,
  lang: Language = 'en'
): {
  label: string;
  tone: 'overdue' | 'today' | 'soon' | 'upcoming';
  days: number;
} {
  const diff = daysDiffFromToday(targetISO);
  if (diff < 0) {
    const abs = Math.abs(diff);
    return {
      label:
        lang === 'ar'
          ? abs === 1
            ? 'متأخر يوم واحد'
            : `متأخر ${abs} أيام`
          : abs === 1
          ? 'Overdue 1 day'
          : `Overdue ${abs} days`,
      tone: 'overdue',
      days: diff,
    };
  }
  if (diff === 0) {
    return { label: lang === 'ar' ? 'مستحق اليوم' : 'Due today', tone: 'today', days: 0 };
  }
  if (diff === 1) {
    return { label: lang === 'ar' ? 'غداً' : 'Tomorrow', tone: 'soon', days: 1 };
  }
  if (diff <= 3) {
    return {
      label: lang === 'ar' ? `بعد ${diff} أيام` : `In ${diff} days`,
      tone: 'soon',
      days: diff,
    };
  }
  return {
    label:
      lang === 'ar'
        ? `بعد ${diff} يوم (${formatShortDate(targetISO, lang)})`
        : `In ${diff} days (${formatShortDate(targetISO, lang)})`,
    tone: 'upcoming',
    days: diff,
  };
}

export function getReminderLeadDays(settings: AppSettings): number {
  switch (settings.reminderMode) {
    case 'same_day':
      return 0;
    case 'day_before':
      return 1;
    case 'two_days_before':
      return 2;
    case 'every_morning':
      return Math.max(1, settings.reminderDaysBefore || 2);
    case 'custom_days':
      return Math.max(0, settings.reminderDaysBefore || 1);
  }
}

export function isClientTriggeredByReminder(
  client: Client,
  settings: AppSettings
): boolean {
  if (!client.active || client.standingOrder.length === 0) return false;
  const diff = daysDiffFromToday(client.nextDeliveryDate);
  const lead = getReminderLeadDays(settings);
  return diff <= lead;
}

export function formatCurrency(amount: number, symbol = '$'): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  return `${sign}${symbol}${abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatSyp(amountSyp: number, lang: Language = 'en'): string {
  const sign = amountSyp < 0 ? '-' : '';
  const rounded = Math.round(Math.abs(amountSyp));
  const formatted = rounded.toLocaleString('en-US');
  return lang === 'ar' ? `${sign}${formatted} ل.س` : `${sign}${formatted} SYP`;
}

export function formatMoneyPair(
  usdAmount: number,
  settings: Pick<AppSettings, 'usdToSypRate' | 'currencyDisplayMode' | 'language'>,
  overrideRate?: number
): { primary: string; secondary: string; usd: string; syp: string } {
  const rate = overrideRate ?? settings.usdToSypRate;
  const usd = formatCurrency(usdAmount, '$');
  const syp = formatSyp(usdAmount * rate, settings.language);

  if (settings.currencyDisplayMode === 'SYP') {
    return { primary: syp, secondary: usd, usd, syp };
  }
  if (settings.currencyDisplayMode === 'USD') {
    return { primary: usd, secondary: syp, usd, syp };
  }
  return { primary: usd, secondary: syp, usd, syp };
}

export function formatWeightLabel(value: number, unit: WeightUnit): string {
  return `${value} ${unit}`;
}

export function unitWeightToKg(value: number, unit: WeightUnit): number {
  switch (unit) {
    case 'kg':
      return value;
    case 'g':
      return value / 1000;
    case 'L':
      return value * 0.92;
    case 'pack':
      return value;
  }
}

export function formatKg(kg: number, lang: Language = 'en'): string {
  const val = kg >= 100 ? Math.round(kg) : Number(kg.toFixed(1));
  return lang === 'ar' ? `${val} كغ` : `${val} kg`;
}

export function formatFrequency(days: number, lang: Language = 'en'): string {
  if (lang === 'ar') {
    if (days === 1) return 'يومياً';
    if (days === 7) return 'أسبوعياً';
    if (days === 14) return 'كل أسبوعين';
    if (days === 30) return 'شهرياً';
    return `كل ${days} أيام`;
  }
  if (days === 1) return 'Daily';
  if (days === 7) return 'Weekly';
  if (days === 14) return 'Every 2 weeks';
  if (days === 30) return 'Monthly';
  return `Every ${days} days`;
}

export function calculateClientOrderMetrics(client: Client, products: Product[]) {
  const productMap = new Map(products.map((p) => [p.id, p]));
  let revenue = 0;
  let cost = 0;
  let totalWeightKg = 0;
  let totalUnits = 0;

  const lines = client.standingOrder
    .map((item) => {
      const product = productMap.get(item.productId);
      if (!product || item.quantity <= 0) return null;
      const lineRevenue = item.customPrice * item.quantity;
      const lineCost = product.purchaseCost * item.quantity;
      const lineProfit = lineRevenue - lineCost;
      const lineWeightKg = unitWeightToKg(product.weightValue, product.weightUnit) * item.quantity;
      revenue += lineRevenue;
      cost += lineCost;
      totalWeightKg += lineWeightKg;
      totalUnits += item.quantity;
      return {
        product,
        quantity: item.quantity,
        customPrice: item.customPrice,
        lineRevenue,
        lineCost,
        lineProfit,
        lineWeightKg,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const profit = revenue - cost;
  const marginPct = revenue > 0 ? (profit / revenue) * 100 : 0;

  return { lines, revenue, cost, profit, marginPct, totalWeightKg, totalUnits };
}

export function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// Strict Syrian phone validation & normalization (09XXXXXXXX -> 10 digits)
export function sanitizeSyrianPhoneInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 10);
}

export function isValidSyrianPhone(phone: string): boolean {
  return /^09\d{8}$/.test(phone.trim());
}

export function formatSyrianPhoneDisplay(phone: string): string {
  const digits = sanitizeSyrianPhoneInput(phone);
  if (digits.length !== 10) return digits || phone;
  return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
}

export function buildTelLink(phone: string): string {
  const digits = sanitizeSyrianPhoneInput(phone);
  return `tel:${digits}`;
}

export function toSyrianWhatsAppNumber(phone: string): string {
  const digits = sanitizeSyrianPhoneInput(phone);
  if (digits.startsWith('09') && digits.length === 10) {
    return `963${digits.slice(1)}`;
  }
  return digits;
}

export function renderWhatsAppTemplate(
  templateBody: string,
  client: Client,
  products: Product[],
  settings: AppSettings
): string {
  const { lines, revenue } = calculateClientOrderMetrics(client, products);
  const productsText = lines
    .map(
      (l) =>
        `• ${l.quantity} × ${l.product.name} (${l.product.weightValue} ${l.product.weightUnit})`
    )
    .join('\n');

  const totalUsd = formatCurrency(revenue, '$');
  const totalSyp = formatSyp(revenue * settings.usdToSypRate, settings.language);
  const rateText = formatSyp(settings.usdToSypRate, settings.language);

  return templateBody
    .replace(/\[username\]/gi, client.name)
    .replace(/\[shop\]/gi, client.shopName)
    .replace(/\[area\]/gi, client.area)
    .replace(/\[products\]/gi, productsText || '—')
    .replace(/\[total_usd\]/gi, totalUsd)
    .replace(/\[total_syp\]/gi, totalSyp)
    .replace(/\[date\]/gi, client.nextDeliveryDate)
    .replace(/\[rate\]/gi, rateText);
}

export function buildWhatsAppOrderLink(
  client: Client,
  products: Product[],
  settings: AppSettings
): string {
  const waDigits = toSyrianWhatsAppNumber(client.phone);
  const activeTemplate =
    settings.whatsappTemplates.find((t) => t.id === settings.activeWhatsappTemplateId) ||
    settings.whatsappTemplates[0];
  const body = activeTemplate
    ? renderWhatsAppTemplate(activeTemplate.body, client, products, settings)
    : `مرحبا استاذ ${client.name} طلبيتك اليوم جاهزة`;

  return `https://wa.me/${waDigits}?text=${encodeURIComponent(body)}`;
}

export function buildGoogleMapsSingleLink(client: Client): string {
  if (client.lat !== undefined && client.lng !== undefined) {
    return `https://www.google.com/maps/search/?api=1&query=${client.lat},${client.lng}`;
  }
  const query = [client.address, client.area, 'Damascus'].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function buildGoogleMapsTripLink(clients: Client[]): string {
  if (clients.length === 0) return 'https://www.google.com/maps';
  if (clients.length === 1) return buildGoogleMapsSingleLink(clients[0]);

  const toQuery = (c: Client) =>
    c.lat !== undefined && c.lng !== undefined
      ? `${c.lat},${c.lng}`
      : [c.address, c.area, 'Damascus'].filter(Boolean).join(', ');

  const destination = encodeURIComponent(toQuery(clients[clients.length - 1]));
  const waypoints = clients
    .slice(0, -1)
    .map((c) => encodeURIComponent(toQuery(c)))
    .join('|');

  return `https://www.google.com/maps/dir/?api=1&destination=${destination}&waypoints=${waypoints}&travelmode=driving`;
}
