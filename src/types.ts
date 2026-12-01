export type WeightUnit = 'kg' | 'g' | 'L' | 'pack';

export type ProductCategory = 'Ghee' | 'Cooking Oil' | 'Rice & Grains' | 'Dairy' | 'Other';

export type CurrencyCode = 'USD' | 'SYP';

export type CurrencyDisplayMode = 'both' | 'USD' | 'SYP';

export type Language = 'en' | 'ar';

export interface AreaItem {
  id: string;
  name: string;
  notes?: string;
  lat?: number;
  lng?: number;
}

export interface ExchangeRateEntry {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: number;
  rate: number; // SYP per 1 USD
  note?: string;
}

export interface WhatsAppTemplate {
  id: string;
  name: string;
  body: string; // supports [username], [shop], [area], [products], [total_usd], [total_syp], [date], [rate]
}

export type ReminderMode = 'same_day' | 'day_before' | 'two_days_before' | 'every_morning' | 'custom_days';

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  weightValue: number;
  weightUnit: WeightUnit;
  /** Stored canonically in USD for stable margin math; inputCurrency remembers how the owner entered it */
  purchaseCost: number;
  defaultPrice: number;
  inputCurrency?: CurrencyCode;
  stockQty: number;
  lowStockThreshold: number;
  notes?: string;
}

export interface ClientProductOrder {
  productId: string;
  quantity: number;
  /** Canonical USD selling price per unit */
  customPrice: number;
  priceCurrency?: CurrencyCode;
}

export type TimeWindow = 'Morning' | 'Midday' | 'Afternoon';

export interface Client {
  id: string;
  name: string;
  shopName: string;
  phone: string; // Strictly Syrian 10-digit starting with 09
  area: string;
  address: string;
  lat?: number;
  lng?: number;
  frequencyDays: number;
  preferredWindow: TimeWindow;
  nextDeliveryDate: string; // YYYY-MM-DD
  lastDeliveryDate?: string; // YYYY-MM-DD
  standingOrder: ClientProductOrder[];
  notes?: string;
  active: boolean;
}

export interface SaleLineItem {
  productId: string;
  productName: string;
  weightLabel: string;
  weightKg: number;
  quantity: number;
  unitCost: number; // USD
  unitSellPrice: number; // USD
  revenue: number; // USD
  cost: number; // USD
  profit: number; // USD
}

export interface DeliverySale {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: number;
  clientId: string;
  clientName: string;
  shopName: string;
  area: string;
  items: SaleLineItem[];
  totalRevenue: number; // USD
  totalCost: number; // USD
  totalProfit: number; // USD
  /** Exchange rate (SYP per 1 USD) locked at the exact time of this sale */
  exchangeRateAtSale: number;
  totalRevenueSyp: number;
  totalCostSyp: number;
  totalProfitSyp: number;
  saleCurrency: CurrencyCode;
  totalWeightKg: number;
  paid: boolean;
  notes?: string;
}

export type StockMovementType = 'purchase' | 'sale' | 'adjustment';

export interface StockMovement {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: number;
  type: StockMovementType;
  productId: string;
  productName: string;
  weightLabel: string;
  quantityDelta: number;
  unitCost: number; // USD
  totalAmount: number; // USD
  exchangeRateAtMovement: number;
  totalAmountSyp: number;
  counterparty: string;
  notes?: string;
}

export interface AppSettings {
  language: Language;
  currencySymbol: string;
  usdToSypRate: number;
  currencyDisplayMode: CurrencyDisplayMode;
  vehicleCapacityKg: number;
  notificationsEnabled: boolean;
  defaultClusterWindowDays: number;
  reminderMode: ReminderMode;
  reminderDaysBefore: number;
  reminderTime: string; // HH:mm e.g. "08:00"
  activeWhatsappTemplateId: string;
  whatsappTemplates: WhatsAppTemplate[];
}

export interface AppData {
  areas: AreaItem[];
  exchangeRateHistory: ExchangeRateEntry[];
  products: Product[];
  clients: Client[];
  sales: DeliverySale[];
  stockMovements: StockMovement[];
  settings: AppSettings;
  isSampleData: boolean;
}

export type AppTab =
  | 'today'
  | 'dashboard'
  | 'clients'
  | 'products'
  | 'map'
  | 'routes'
  | 'reports';

export type ReportPeriod = 'week' | 'month' | 'year' | 'all';
