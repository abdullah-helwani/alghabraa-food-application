import * as XLSX from 'xlsx';
import { AppData, DeliverySale, ReportPeriod, StockMovement } from '../types';
import {
  calculateClientOrderMetrics,
  formatWeightLabel,
  todayISO,
  unitWeightToKg,
} from './format';
import { calculateProjectedDemand } from './routeOptimizer';

export function filterByPeriod<T extends { date: string }>(
  items: T[],
  period: ReportPeriod,
  customMonth?: string
): T[] {
  if (customMonth) {
    return items.filter((item) => item.date.startsWith(customMonth));
  }
  if (period === 'all') return items;

  const today = todayISO();
  const [y, m, d] = today.split('-').map(Number);
  const now = new Date(y, m - 1, d);

  let cutoff = new Date(y, m - 1, d);
  if (period === 'week') {
    cutoff.setDate(now.getDate() - 6);
  } else if (period === 'month') {
    cutoff = new Date(y, m - 1, 1);
  } else if (period === 'year') {
    cutoff = new Date(y, 0, 1);
  }

  const cutoffISO = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(cutoff.getDate()).padStart(2, '0')}`;
  return items.filter((item) => item.date >= cutoffISO);
}

export function exportToExcelReport(
  data: AppData,
  period: ReportPeriod,
  customMonth?: string
): string {
  const rate = data.settings.usdToSypRate;
  const sales: DeliverySale[] = filterByPeriod(data.sales, period, customMonth);
  const movements: StockMovement[] = filterByPeriod(data.stockMovements, period, customMonth);
  const purchases = movements.filter((m) => m.type === 'purchase');

  const totalRevenueUsd = sales.reduce((sum, s) => sum + s.totalRevenue, 0);
  const totalCostUsd = sales.reduce((sum, s) => sum + s.totalCost, 0);
  const totalProfitUsd = sales.reduce((sum, s) => sum + s.totalProfit, 0);
  const totalRevenueSypHist = sales.reduce(
    (sum, s) => sum + (s.totalRevenueSyp || s.totalRevenue * (s.exchangeRateAtSale || rate)),
    0
  );
  const totalProfitSypHist = sales.reduce(
    (sum, s) => sum + (s.totalProfitSyp || s.totalProfit * (s.exchangeRateAtSale || rate)),
    0
  );
  const totalMarginPct = totalRevenueUsd > 0 ? (totalProfitUsd / totalRevenueUsd) * 100 : 0;
  const totalWeightSoldKg = sales.reduce((sum, s) => sum + s.totalWeightKg, 0);
  const totalPurchasesUsd = purchases.reduce((sum, p) => sum + p.totalAmount, 0);
  const currentStockValueUsd = data.products.reduce(
    (sum, p) => sum + p.stockQty * p.purchaseCost,
    0
  );

  const periodLabel = customMonth
    ? `Month ${customMonth}`
    : period === 'week'
    ? 'Last 7 Days'
    : period === 'month'
    ? 'Current Month'
    : period === 'year'
    ? 'Current Year'
    : 'All Time';

  const wb = XLSX.utils.book_new();

  // 1. Summary
  const summaryRows = [
    { Metric: 'Company', Value: 'alghabraa food (الغبراء فوود)' },
    { Metric: 'Report Period', Value: periodLabel },
    { Metric: 'Generated On', Value: todayISO() },
    { Metric: 'Current USD Exchange Rate (SYP)', Value: rate },
    { Metric: 'Completed Deliveries', Value: sales.length },
    { Metric: 'Total Revenue (USD)', Value: Number(totalRevenueUsd.toFixed(2)) },
    { Metric: 'Total Revenue (SYP at historical sale rates)', Value: Math.round(totalRevenueSypHist) },
    { Metric: 'Total Revenue (SYP at today rate)', Value: Math.round(totalRevenueUsd * rate) },
    { Metric: 'Cost of Goods Sold (USD)', Value: Number(totalCostUsd.toFixed(2)) },
    { Metric: 'Net Profit (USD)', Value: Number(totalProfitUsd.toFixed(2)) },
    { Metric: 'Net Profit (SYP at historical sale rates)', Value: Math.round(totalProfitSypHist) },
    { Metric: 'Net Profit (SYP at today rate)', Value: Math.round(totalProfitUsd * rate) },
    { Metric: 'Average Profit Margin (%)', Value: Number(totalMarginPct.toFixed(1)) },
    { Metric: 'Total Weight Delivered (kg)', Value: Number(totalWeightSoldKg.toFixed(2)) },
    { Metric: 'Inventory Purchases Spend (USD)', Value: Number(totalPurchasesUsd.toFixed(2)) },
    { Metric: 'Current Stock Value (USD)', Value: Number(currentStockValueUsd.toFixed(2)) },
    { Metric: 'Current Stock Value (SYP)', Value: Math.round(currentStockValueUsd * rate) },
  ];
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 42 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

  // 2. Clients & Custom Prices
  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const clientRows = data.clients.map((c) => {
    const metrics = calculateClientOrderMetrics(c, data.products);
    const periodClientSales = sales.filter((s) => s.clientId === c.id);
    const periodRev = periodClientSales.reduce((s, x) => s + x.totalRevenue, 0);
    const periodProfit = periodClientSales.reduce((s, x) => s + x.totalProfit, 0);
    const customPricesText = c.standingOrder
      .map((o) => {
        const p = productMap.get(o.productId);
        if (!p) return '';
        return `${o.quantity}x ${p.name} (${formatWeightLabel(p.weightValue, p.weightUnit)}) @ $${o.customPrice} (${Math.round(o.customPrice * rate)} SYP)`;
      })
      .filter(Boolean)
      .join('; ');

    return {
      Client: c.name,
      Shop: c.shopName,
      Phone: c.phone,
      Area: c.area,
      Address: c.address,
      'Frequency (Days)': c.frequencyDays,
      'Preferred Time': c.preferredWindow,
      'Next Delivery': c.nextDeliveryDate,
      Status: c.active ? 'Active' : 'Paused',
      'Standing Order & Prices': customPricesText,
      'Order Value (USD)': Number(metrics.revenue.toFixed(2)),
      'Order Value (SYP)': Math.round(metrics.revenue * rate),
      'Order Profit (USD)': Number(metrics.profit.toFixed(2)),
      'Period Orders': periodClientSales.length,
      'Period Revenue (USD)': Number(periodRev.toFixed(2)),
      'Period Profit (USD)': Number(periodProfit.toFixed(2)),
    };
  });
  const wsClients = XLSX.utils.json_to_sheet(
    clientRows.length > 0 ? clientRows : [{ Client: 'No clients saved' }]
  );
  wsClients['!cols'] = [
    { wch: 20 },
    { wch: 22 },
    { wch: 14 },
    { wch: 14 },
    { wch: 24 },
    { wch: 15 },
    { wch: 14 },
    { wch: 14 },
    { wch: 10 },
    { wch: 48 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsClients, 'Clients & Prices');

  // 3. Products, Sizes & Demand
  const weekDemand = calculateProjectedDemand(data.clients, data.products, 7);
  const monthDemand = calculateProjectedDemand(data.clients, data.products, 30);
  const yearDemand = calculateProjectedDemand(data.clients, data.products, 365);

  const productRows = data.products.map((p) => {
    const soldQty = sales.reduce(
      (sum, s) =>
        sum +
        s.items.filter((i) => i.productId === p.id).reduce((q, i) => q + i.quantity, 0),
      0
    );
    const boughtQty = purchases
      .filter((m) => m.productId === p.id)
      .reduce((sum, m) => sum + m.quantityDelta, 0);
    const revenueUsd = sales.reduce(
      (sum, s) =>
        sum +
        s.items.filter((i) => i.productId === p.id).reduce((r, i) => r + i.revenue, 0),
      0
    );
    const profitUsd = sales.reduce(
      (sum, s) =>
        sum +
        s.items.filter((i) => i.productId === p.id).reduce((r, i) => r + i.profit, 0),
      0
    );

    return {
      Product: p.name,
      Category: p.category,
      Size: formatWeightLabel(p.weightValue, p.weightUnit),
      'Unit Cost (USD)': Number(p.purchaseCost.toFixed(2)),
      'Unit Cost (SYP)': Math.round(p.purchaseCost * rate),
      'Default Price (USD)': Number(p.defaultPrice.toFixed(2)),
      'Default Price (SYP)': Math.round(p.defaultPrice * rate),
      'Stock (Units)': p.stockQty,
      'Stock (kg)': Number((p.stockQty * unitWeightToKg(p.weightValue, p.weightUnit)).toFixed(2)),
      'Stock Value (USD)': Number((p.stockQty * p.purchaseCost).toFixed(2)),
      'Stock Value (SYP)': Math.round(p.stockQty * p.purchaseCost * rate),
      'Bought (Period)': boughtQty,
      'Sold (Period)': soldQty,
      'Weekly Need': Math.ceil(weekDemand.get(p.id)?.expectedUnits ?? 0),
      'Monthly Need': Math.ceil(monthDemand.get(p.id)?.expectedUnits ?? 0),
      'Yearly Need': Math.ceil(yearDemand.get(p.id)?.expectedUnits ?? 0),
      'Period Revenue (USD)': Number(revenueUsd.toFixed(2)),
      'Period Profit (USD)': Number(profitUsd.toFixed(2)),
    };
  });
  const wsProducts = XLSX.utils.json_to_sheet(
    productRows.length > 0 ? productRows : [{ Product: 'No products saved' }]
  );
  wsProducts['!cols'] = [
    { wch: 26 },
    { wch: 14 },
    { wch: 10 },
    { wch: 14 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
    { wch: 16 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
    { wch: 13 },
    { wch: 13 },
    { wch: 13 },
    { wch: 18 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsProducts, 'Products & Stock');

  // 4. Areas
  const areaRows = data.areas.map((a) => {
    const areaClients = data.clients.filter(
      (c) => c.area.trim().toLowerCase() === a.name.trim().toLowerCase()
    );
    const totalOrderUsd = areaClients.reduce(
      (sum, c) => sum + calculateClientOrderMetrics(c, data.products).revenue,
      0
    );
    return {
      Area: a.name,
      Clients: areaClients.length,
      'Combined Order Value (USD)': Number(totalOrderUsd.toFixed(2)),
      'Combined Order Value (SYP)': Math.round(totalOrderUsd * rate),
      Notes: a.notes || '',
    };
  });
  const wsAreas = XLSX.utils.json_to_sheet(
    areaRows.length > 0 ? areaRows : [{ Area: 'No areas saved' }]
  );
  wsAreas['!cols'] = [{ wch: 20 }, { wch: 10 }, { wch: 24 }, { wch: 24 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, wsAreas, 'Areas');

  // 5. Sales Ledger with Historical USD Rate
  const salesRows = sales.flatMap((sale) => {
    const saleRate = sale.exchangeRateAtSale || rate;
    return sale.items.map((item) => ({
      Date: sale.date,
      Client: sale.clientName,
      Shop: sale.shopName,
      Area: sale.area,
      Product: item.productName,
      Size: item.weightLabel,
      Quantity: item.quantity,
      'USD Rate on Sale Date': saleRate,
      'Unit Cost (USD)': Number(item.unitCost.toFixed(2)),
      'Client Price (USD)': Number(item.unitSellPrice.toFixed(2)),
      'Revenue (USD)': Number(item.revenue.toFixed(2)),
      'Revenue (SYP on Sale Date)': Math.round(item.revenue * saleRate),
      'Revenue (SYP Today)': Math.round(item.revenue * rate),
      'Net Profit (USD)': Number(item.profit.toFixed(2)),
      'Net Profit (SYP on Sale Date)': Math.round(item.profit * saleRate),
      'Margin (%)': item.revenue > 0 ? Number(((item.profit / item.revenue) * 100).toFixed(1)) : 0,
      Payment: sale.paid ? 'Paid' : 'Credit Due',
      Notes: sale.notes || '',
    }));
  });
  const wsSales = XLSX.utils.json_to_sheet(
    salesRows.length > 0 ? salesRows : [{ Date: 'No sales in period' }]
  );
  wsSales['!cols'] = [
    { wch: 12 },
    { wch: 20 },
    { wch: 20 },
    { wch: 14 },
    { wch: 24 },
    { wch: 10 },
    { wch: 10 },
    { wch: 20 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 22 },
    { wch: 18 },
    { wch: 16 },
    { wch: 22 },
    { wch: 12 },
    { wch: 12 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSales, 'Sales Ledger');

  // 6. Exchange Rate History
  const rateRows = data.exchangeRateHistory.map((r) => ({
    Date: r.date,
    'USD to SYP Rate': r.rate,
    Note: r.note || '',
  }));
  const wsRates = XLSX.utils.json_to_sheet(
    rateRows.length > 0 ? rateRows : [{ Date: todayISO(), 'USD to SYP Rate': rate }]
  );
  wsRates['!cols'] = [{ wch: 14 }, { wch: 18 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, wsRates, 'USD Rate History');

  // 7. Purchases & Stock Movements
  const movRows = movements.map((m) => {
    const movRate = m.exchangeRateAtMovement || rate;
    return {
      Date: m.date,
      Type: m.type,
      Product: m.productName,
      Size: m.weightLabel,
      'Qty Change': m.quantityDelta,
      'Unit Cost (USD)': Number(m.unitCost.toFixed(2)),
      'Total (USD)': Number(m.totalAmount.toFixed(2)),
      'USD Rate': movRate,
      'Total (SYP)': Math.round(m.totalAmountSyp || m.totalAmount * movRate),
      'Supplier / Client': m.counterparty,
      Notes: m.notes || '',
    };
  });
  const wsMov = XLSX.utils.json_to_sheet(
    movRows.length > 0 ? movRows : [{ Date: 'No movements in period' }]
  );
  wsMov['!cols'] = [
    { wch: 12 },
    { wch: 12 },
    { wch: 24 },
    { wch: 10 },
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 16 },
    { wch: 24 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMov, 'Stock Log');

  const suffix = customMonth || `${period}_${todayISO()}`;
  const filename = `AlGhabra_Food_Complete_${suffix}.xlsx`;
  XLSX.writeFile(wb, filename);
  return filename;
}

export function exportBackupJSON(data: AppData): string {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const filename = `alghabraa_food_backup_${todayISO()}.json`;
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}
