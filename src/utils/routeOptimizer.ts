import { Client, Product, TimeWindow } from '../types';
import {
  calculateClientOrderMetrics,
  daysDiffFromToday,
  formatCurrency,
  formatWeightLabel,
  unitWeightToKg,
} from './format';

export interface CarLoadItem {
  productId: string;
  productName: string;
  weightLabel: string;
  neededQty: number;
  inStockQty: number;
  shortageQty: number;
  totalWeightKg: number;
}

export interface TripStop {
  client: Client;
  daysUntilDue: number;
  revenue: number;
  cost: number;
  profit: number;
  marginPct: number;
  weightKg: number;
  units: number;
  distanceFromPrevKm?: number;
}

export interface OptimizedTrip {
  id: string;
  areaName: string;
  stops: TripStop[];
  tripsSaved: number;
  earliestDueDays: number;
  latestDueDays: number;
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
  marginPct: number;
  totalWeightKg: number;
  vehicleLoadPct: number;
  carLoadItems: CarLoadItem[];
  hasStockShortage: boolean;
  recommendedWindow: TimeWindow;
  assistantSummary: string;
}

const WINDOW_ORDER: Record<TimeWindow, number> = {
  Morning: 0,
  Midday: 1,
  Afternoon: 2,
};

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeArea(area: string): string {
  return area.trim().toLowerCase().replace(/\s+/g, ' ');
}

function orderStopsNearest(stops: TripStop[]): TripStop[] {
  if (stops.length <= 1) return stops;

  const sortedByUrgency = [...stops].sort((a, b) => {
    if (a.daysUntilDue !== b.daysUntilDue) return a.daysUntilDue - b.daysUntilDue;
    return WINDOW_ORDER[a.client.preferredWindow] - WINDOW_ORDER[b.client.preferredWindow];
  });

  const allHaveCoords = sortedByUrgency.every(
    (s) => s.client.lat !== undefined && s.client.lng !== undefined
  );
  if (!allHaveCoords) {
    return sortedByUrgency;
  }

  // Start with the most urgent stop, then greedy nearest-neighbor
  const remaining = [...sortedByUrgency];
  const ordered: TripStop[] = [remaining.shift()!];

  while (remaining.length > 0) {
    const prev = ordered[ordered.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const dist = haversineKm(
        prev.client.lat!,
        prev.client.lng!,
        remaining[i].client.lat!,
        remaining[i].client.lng!
      );
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    const next = remaining.splice(bestIdx, 1)[0];
    ordered.push({ ...next, distanceFromPrevKm: Number(bestDist.toFixed(1)) });
  }

  return ordered;
}

export function buildOptimizedTrips(
  clients: Client[],
  products: Product[],
  options: {
    windowDays: number;
    vehicleCapacityKg: number;
    currencySymbol: string;
    sortBy: 'profit' | 'urgency' | 'stops';
  }
): OptimizedTrip[] {
  const { windowDays, vehicleCapacityKg, currencySymbol, sortBy } = options;
  const productMap = new Map(products.map((p) => [p.id, p]));

  // Eligible clients: active, have standing order, and due <= windowDays (including overdue)
  const eligibleStops: TripStop[] = clients
    .filter((c) => c.active && c.standingOrder.length > 0)
    .map((client) => {
      const daysUntilDue = daysDiffFromToday(client.nextDeliveryDate);
      const metrics = calculateClientOrderMetrics(client, products);
      return {
        client,
        daysUntilDue,
        revenue: metrics.revenue,
        cost: metrics.cost,
        profit: metrics.profit,
        marginPct: metrics.marginPct,
        weightKg: metrics.totalWeightKg,
        units: metrics.totalUnits,
      };
    })
    .filter((stop) => stop.daysUntilDue <= windowDays && stop.units > 0);

  // Cluster by normalized area first, then merge clusters within 3.5 km GPS proximity
  const clusters: { areaNames: Set<string>; stops: TripStop[] }[] = [];

  for (const stop of eligibleStops) {
    const normArea = normalizeArea(stop.client.area || 'Unassigned Area');
    let matchedCluster = clusters.find((cluster) =>
      Array.from(cluster.areaNames).some((a) => normalizeArea(a) === normArea)
    );

    if (!matchedCluster && stop.client.lat !== undefined && stop.client.lng !== undefined) {
      matchedCluster = clusters.find((cluster) =>
        cluster.stops.some(
          (existing) =>
            existing.client.lat !== undefined &&
            existing.client.lng !== undefined &&
            haversineKm(
              stop.client.lat!,
              stop.client.lng!,
              existing.client.lat!,
              existing.client.lng!
            ) <= 3.5
        )
      );
    }

    if (matchedCluster) {
      matchedCluster.stops.push(stop);
      if (stop.client.area.trim()) matchedCluster.areaNames.add(stop.client.area.trim());
    } else {
      clusters.push({
        areaNames: new Set([stop.client.area.trim() || 'Unassigned Area']),
        stops: [stop],
      });
    }
  }

  const trips: OptimizedTrip[] = clusters.map((cluster, idx) => {
    const orderedStops = orderStopsNearest(cluster.stops);
    const areaName = Array.from(cluster.areaNames).join(' & ');

    let totalRevenue = 0;
    let totalCost = 0;
    let totalProfit = 0;
    let totalWeightKg = 0;
    let earliestDueDays = Infinity;
    let latestDueDays = -Infinity;

    const loadMap = new Map<string, CarLoadItem>();
    const windowVotes: Record<TimeWindow, number> = { Morning: 0, Midday: 0, Afternoon: 0 };

    for (const stop of orderedStops) {
      totalRevenue += stop.revenue;
      totalCost += stop.cost;
      totalProfit += stop.profit;
      totalWeightKg += stop.weightKg;
      earliestDueDays = Math.min(earliestDueDays, stop.daysUntilDue);
      latestDueDays = Math.max(latestDueDays, stop.daysUntilDue);
      windowVotes[stop.client.preferredWindow] += 1;

      for (const orderItem of stop.client.standingOrder) {
        const product = productMap.get(orderItem.productId);
        if (!product || orderItem.quantity <= 0) continue;
        const existing = loadMap.get(product.id);
        const addedWeight =
          unitWeightToKg(product.weightValue, product.weightUnit) * orderItem.quantity;
        if (existing) {
          existing.neededQty += orderItem.quantity;
          existing.totalWeightKg += addedWeight;
          existing.shortageQty = Math.max(0, existing.neededQty - existing.inStockQty);
        } else {
          loadMap.set(product.id, {
            productId: product.id,
            productName: product.name,
            weightLabel: formatWeightLabel(product.weightValue, product.weightUnit),
            neededQty: orderItem.quantity,
            inStockQty: product.stockQty,
            shortageQty: Math.max(0, orderItem.quantity - product.stockQty),
            totalWeightKg: addedWeight,
          });
        }
      }
    }

    const carLoadItems = Array.from(loadMap.values()).sort(
      (a, b) => b.totalWeightKg - a.totalWeightKg
    );
    const hasStockShortage = carLoadItems.some((item) => item.shortageQty > 0);
    const marginPct = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;
    const vehicleLoadPct =
      vehicleCapacityKg > 0 ? Math.min(999, (totalWeightKg / vehicleCapacityKg) * 100) : 0;
    const tripsSaved = Math.max(0, orderedStops.length - 1);

    const recommendedWindow = (Object.entries(windowVotes).sort(
      (a, b) => b[1] - a[1]
    )[0]?.[0] || 'Morning') as TimeWindow;

    const spanDays = Math.max(0, latestDueDays - earliestDueDays);
    let assistantSummary = '';
    if (orderedStops.length > 1) {
      const spanPhrase =
        spanDays === 0
          ? 'all due on the same day'
          : `scheduled within ${spanDays} day${spanDays === 1 ? '' : 's'} of each other`;
      assistantSummary = `Combine ${orderedStops.length} ${areaName} clients (${spanPhrase}) into 1 ${recommendedWindow.toLowerCase()} trip — saves ${tripsSaved} extra drive${tripsSaved === 1 ? '' : 's'} and yields ${formatCurrency(totalProfit, currencySymbol)} net profit.`;
    } else {
      const single = orderedStops[0];
      const urgencyNote =
        single.daysUntilDue < 0
          ? 'Overdue stop — call to confirm delivery'
          : single.daysUntilDue === 0
          ? 'Due today — standalone stop'
          : `Due in ${single.daysUntilDue} days — watch for nearby orders`;
      assistantSummary = `${urgencyNote} in ${areaName} (${formatCurrency(totalProfit, currencySymbol)} expected profit).`;
    }

    return {
      id: `trip_${idx}_${normalizeArea(areaName).replace(/[^a-z0-9]/g, '_')}`,
      areaName,
      stops: orderedStops,
      tripsSaved,
      earliestDueDays,
      latestDueDays,
      totalRevenue,
      totalCost,
      totalProfit,
      marginPct,
      totalWeightKg,
      vehicleLoadPct,
      carLoadItems,
      hasStockShortage,
      recommendedWindow,
      assistantSummary,
    };
  });

  trips.sort((a, b) => {
    if (sortBy === 'profit') return b.totalProfit - a.totalProfit;
    if (sortBy === 'stops') {
      if (b.stops.length !== a.stops.length) return b.stops.length - a.stops.length;
      return b.totalProfit - a.totalProfit;
    }
    // urgency
    if (a.earliestDueDays !== b.earliestDueDays) return a.earliestDueDays - b.earliestDueDays;
    return b.totalProfit - a.totalProfit;
  });

  return trips;
}

export function calculateProjectedDemand(
  clients: Client[],
  products: Product[],
  periodDays: number
): Map<string, { expectedUnits: number; expectedKg: number; expectedRevenue: number }> {
  const result = new Map<
    string,
    { expectedUnits: number; expectedKg: number; expectedRevenue: number }
  >();
  const productMap = new Map(products.map((p) => [p.id, p]));

  for (const p of products) {
    result.set(p.id, { expectedUnits: 0, expectedKg: 0, expectedRevenue: 0 });
  }

  for (const client of clients) {
    if (!client.active || client.frequencyDays <= 0) continue;
    const deliveriesInPeriod = periodDays / client.frequencyDays;
    for (const item of client.standingOrder) {
      const product = productMap.get(item.productId);
      if (!product || item.quantity <= 0) continue;
      const units = item.quantity * deliveriesInPeriod;
      const kg = unitWeightToKg(product.weightValue, product.weightUnit) * units;
      const rev = item.customPrice * units;
      const current = result.get(product.id) ?? {
        expectedUnits: 0,
        expectedKg: 0,
        expectedRevenue: 0,
      };
      current.expectedUnits += units;
      current.expectedKg += kg;
      current.expectedRevenue += rev;
      result.set(product.id, current);
    }
  }

  return result;
}
