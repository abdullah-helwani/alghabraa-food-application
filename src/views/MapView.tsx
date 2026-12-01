import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  MapPin,
  Maximize2,
  MessageCircle,
  Navigation,
  Pencil,
  Phone,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AppData, AppTab, Client } from '../types';
import { getStrings, WINDOW_LABELS } from '../i18n/translations';
import {
  buildGoogleMapsSingleLink,
  buildTelLink,
  buildWhatsAppOrderLink,
  calculateClientOrderMetrics,
  formatCurrency,
  formatDueLabel,
  formatFrequency,
  formatKg,
  formatSyp,
  formatSyrianPhoneDisplay,
  formatWeightLabel,
} from '../utils/format';

interface MapViewProps {
  data: AppData;
  onDeliverClient: (client: Client) => void;
  onEditClient: (client: Client) => void;
  onNavigateTab: (tab: AppTab) => void;
}

interface ProjectedClient {
  client: Client;
  x: number; // 0..1000 SVG space
  y: number; // 0..640 SVG space
  tone: 'overdue' | 'today' | 'soon' | 'upcoming';
  revenue: number;
  profit: number;
}

interface ProjectedArea {
  name: string;
  x: number;
  y: number;
  radius: number;
  count: number;
}

const SVG_W = 1000;
const SVG_H = 620;
const PAD = 95;

export const MapView: React.FC<MapViewProps> = ({
  data,
  onDeliverClient,
  onEditClient,
  onNavigateTab,
}) => {
  const lang = data.settings.language;
  const isAr = lang === 'ar';
  const t = getStrings(lang);
  const rate = data.settings.usdToSypRate;

  const [selectedArea, setSelectedArea] = useState<string>('ALL');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const visibleClients = useMemo(() => {
    if (selectedArea === 'ALL') return data.clients;
    return data.clients.filter(
      (c) => c.area.trim().toLowerCase() === selectedArea.trim().toLowerCase()
    );
  }, [data.clients, selectedArea]);

  // Project clients & area halos cleanly into interactive offline SVG cartographic coordinates
  const { projectedClients, projectedAreas } = useMemo(() => {
    const areaMap = new Map(
      data.areas.map((a) => [a.name.trim().toLowerCase(), a])
    );

    // Deterministic coordinate resolution (real GPS if available, else area center + spiral offset)
    const rawCoords = new Map<string, { lat: number; lng: number }>();
    const areaCounts = new Map<string, number>();

    // Fallback synthetic grid for areas without lat/lng
    const allAreaNames = Array.from(
      new Set([
        ...data.areas.map((a) => a.name.trim()),
        ...data.clients.map((c) => c.area.trim()).filter(Boolean),
      ])
    );
    const fallbackAreaCenter = new Map<string, { lat: number; lng: number }>();
    allAreaNames.forEach((name, idx) => {
      const saved = areaMap.get(name.toLowerCase());
      if (saved?.lat !== undefined && saved?.lng !== undefined) {
        fallbackAreaCenter.set(name.toLowerCase(), { lat: saved.lat, lng: saved.lng });
      } else {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        fallbackAreaCenter.set(name.toLowerCase(), {
          lat: 33.485 + row * 0.018,
          lng: 36.26 + col * 0.036,
        });
      }
    });

    for (const c of visibleClients) {
      if (c.lat !== undefined && c.lng !== undefined) {
        rawCoords.set(c.id, { lat: c.lat, lng: c.lng });
      } else {
        const key = c.area.trim().toLowerCase();
        const center = fallbackAreaCenter.get(key) || { lat: 33.5, lng: 36.29 };
        const n = areaCounts.get(key) || 0;
        areaCounts.set(key, n + 1);
        const angle = n * 2.1;
        const r = 0.0032 + n * 0.0012;
        rawCoords.set(c.id, {
          lat: center.lat + Math.sin(angle) * r,
          lng: center.lng + Math.cos(angle) * r,
        });
      }
    }

    const coordList = Array.from(rawCoords.values());
    if (coordList.length === 0) {
      return { projectedClients: [] as ProjectedClient[], projectedAreas: [] as ProjectedArea[] };
    }

    let minLat = Math.min(...coordList.map((p) => p.lat));
    let maxLat = Math.max(...coordList.map((p) => p.lat));
    let minLng = Math.min(...coordList.map((p) => p.lng));
    let maxLng = Math.max(...coordList.map((p) => p.lng));

    // Prevent collapse when 1 client or very tight cluster
    if (maxLat - minLat < 0.012) {
      const mid = (minLat + maxLat) / 2;
      minLat = mid - 0.008;
      maxLat = mid + 0.008;
    }
    if (maxLng - minLng < 0.016) {
      const mid = (minLng + maxLng) / 2;
      minLng = mid - 0.01;
      maxLng = mid + 0.01;
    }

    const toXY = (lat: number, lng: number) => ({
      x: PAD + ((lng - minLng) / (maxLng - minLng)) * (SVG_W - PAD * 2),
      y: SVG_H - PAD - ((lat - minLat) / (maxLat - minLat)) * (SVG_H - PAD * 2),
    });

    const pClients: ProjectedClient[] = visibleClients.map((client) => {
      const pt = toXY(rawCoords.get(client.id)!.lat, rawCoords.get(client.id)!.lng);
      const due = formatDueLabel(client.nextDeliveryDate, lang);
      const metrics = calculateClientOrderMetrics(client, data.products);
      return {
        client,
        x: pt.x,
        y: pt.y,
        tone: due.tone,
        revenue: metrics.revenue,
        profit: metrics.profit,
      };
    });

    // Build area zone halos
    const byArea = new Map<string, ProjectedClient[]>();
    for (const pc of pClients) {
      const key = pc.client.area.trim() || 'Other';
      const arr = byArea.get(key) || [];
      arr.push(pc);
      byArea.set(key, arr);
    }

    const pAreas: ProjectedArea[] = Array.from(byArea.entries()).map(([name, group]) => {
      const cx = group.reduce((s, p) => s + p.x, 0) / group.length;
      const cy = group.reduce((s, p) => s + p.y, 0) / group.length;
      const maxDist = group.reduce(
        (m, p) => Math.max(m, Math.hypot(p.x - cx, p.y - cy)),
        0
      );
      return {
        name,
        x: cx,
        y: cy,
        radius: Math.max(58, maxDist + 42),
        count: group.length,
      };
    });

    return { projectedClients: pClients, projectedAreas: pAreas };
  }, [visibleClients, data.areas, data.clients, data.products, lang]);

  const selectedClient = useMemo(
    () => data.clients.find((c) => c.id === selectedClientId) || null,
    [data.clients, selectedClientId]
  );

  const selectedMetrics = useMemo(
    () => (selectedClient ? calculateClientOrderMetrics(selectedClient, data.products) : null),
    [selectedClient, data.products]
  );

  const selectedLifetime = useMemo(() => {
    if (!selectedClient) return { orders: 0, revenue: 0, profit: 0 };
    const sales = data.sales.filter((s) => s.clientId === selectedClient.id);
    return {
      orders: sales.length,
      revenue: sales.reduce((s, x) => s + x.totalRevenue, 0),
      profit: sales.reduce((s, x) => s + x.totalProfit, 0),
    };
  }, [selectedClient, data.sales]);

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    setDragging({ startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    setPan({
      x: dragging.origX + (e.clientX - dragging.startX) / zoom,
      y: dragging.origY + (e.clientY - dragging.startY) / zoom,
    });
  };

  const handlePointerUp = () => setDragging(null);

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const pinColor = (tone: ProjectedClient['tone']) => {
    if (tone === 'overdue') return '#B91C1C';
    if (tone === 'today') return '#B8862D';
    return '#13263E';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {isAr ? 'خريطة العملاء والمناطق' : 'Clients & Areas Map'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {isAr
              ? 'استعرض جميع العملاء موزعين حسب المناطق واضغط على أي عميل لعرض كامل تفاصيله (يعمل بدون إنترنت).'
              : 'View all clients grouped by area and tap any pin to inspect full profile, pricing, and actions (works 100% offline).'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('routes')}
          className="min-h-[44px] px-4 rounded-xl bg-[#13263E] text-white text-xs sm:text-sm font-semibold hover:bg-[#1B3454] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Compass className="w-4 h-4 text-[#DFB464]" />
          <span>{isAr ? 'فتح مساعد المسارات' : 'Open Route Assistant'}</span>
        </button>
      </div>

      {/* Area Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => {
            setSelectedArea('ALL');
            resetView();
          }}
          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            selectedArea === 'ALL'
              ? 'bg-[#13263E] text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          {t.allAreas} ({data.clients.length})
        </button>
        {data.areas.map((a) => {
          const count = data.clients.filter(
            (c) => c.area.trim().toLowerCase() === a.name.trim().toLowerCase()
          ).length;
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => {
                setSelectedArea(a.name);
                resetView();
              }}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedArea === a.name
                  ? 'bg-[#13263E] text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {a.name} ({count})
            </button>
          );
        })}
      </div>

      {/* Interactive Map Canvas + Client Inspector Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-8 rounded-2xl bg-[#EEF2F6] border border-slate-200/90 overflow-hidden relative min-h-[430px] sm:min-h-[520px] flex flex-col">
          {/* Map Controls */}
          <div className="absolute top-3 end-3 z-20 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.3).toFixed(2))))}
              aria-label="Zoom in"
              className="w-10 h-10 rounded-xl bg-white/95 border border-slate-200 shadow-xs flex items-center justify-center text-slate-700 hover:bg-white cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.3).toFixed(2))))}
              aria-label="Zoom out"
              className="w-10 h-10 rounded-xl bg-white/95 border border-slate-200 shadow-xs flex items-center justify-center text-slate-700 hover:bg-white cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={resetView}
              aria-label="Reset map view"
              className="w-10 h-10 rounded-xl bg-white/95 border border-slate-200 shadow-xs flex items-center justify-center text-slate-700 hover:bg-white cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>

          {/* Legend */}
          <div className="absolute bottom-3 start-3 z-20 rounded-xl bg-white/95 backdrop-blur-xs border border-slate-200 px-3 py-2 flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-700 shadow-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#B91C1C]" />
              {isAr ? 'متأخر' : 'Overdue'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#B8862D]" />
              {isAr ? 'مستحق اليوم' : 'Due Today'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#13263E]" />
              {isAr ? 'قادم' : 'Upcoming'}
            </span>
          </div>

          {projectedClients.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500 gap-2">
              <MapPin className="w-8 h-8 text-slate-400" />
              <p className="text-sm font-semibold text-slate-700">
                {isAr ? 'لا يوجد عملاء في هذه المنطقة بعد' : 'No clients found in this area yet'}
              </p>
            </div>
          ) : (
            <svg
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className={`w-full h-full flex-1 select-none touch-none ${
                dragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              <defs>
                <pattern id="mapGrid" width="60" height="60" patternUnits="userSpaceOnUse">
                  <path
                    d="M 60 0 L 0 0 0 60"
                    fill="none"
                    stroke="#DCE3EC"
                    strokeWidth="1"
                  />
                </pattern>
              </defs>

              <rect width={SVG_W} height={SVG_H} fill="#F3F6FA" />
              <rect width={SVG_W} height={SVG_H} fill="url(#mapGrid)" />

              <g
                transform={`translate(${SVG_W / 2}, ${SVG_H / 2}) scale(${zoom}) translate(${
                  -SVG_W / 2 + pan.x
                }, ${-SVG_H / 2 + pan.y})`}
              >
                {/* Decorative arterial road lines connecting area centers */}
                {projectedAreas.map((a, i) =>
                  projectedAreas.slice(i + 1).map((b) => (
                    <line
                      key={`road_${a.name}_${b.name}`}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="#CBD5E1"
                      strokeWidth="3"
                      strokeDasharray="8 6"
                      opacity="0.7"
                    />
                  ))
                )}

                {/* Area Zone Halos */}
                {projectedAreas.map((area) => (
                  <g key={area.name}>
                    <circle
                      cx={area.x}
                      cy={area.y}
                      r={area.radius}
                      fill="#13263E"
                      fillOpacity="0.055"
                      stroke="#C9973E"
                      strokeOpacity="0.45"
                      strokeWidth="1.5"
                      strokeDasharray="5 5"
                    />
                    <text
                      x={area.x}
                      y={area.y - area.radius - 10}
                      textAnchor="middle"
                      fill="#13263E"
                      fontSize="13"
                      fontWeight="700"
                    >
                      {area.name} ({area.count})
                    </text>
                  </g>
                ))}

                {/* Client Location Pins */}
                {projectedClients.map((pc) => {
                  const isSelected = selectedClient?.id === pc.client.id;
                  const fill = pinColor(pc.tone);
                  return (
                    <g
                      key={pc.client.id}
                      transform={`translate(${pc.x}, ${pc.y})`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedClientId(pc.client.id);
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      {isSelected && (
                        <circle r="26" fill={fill} fillOpacity="0.18" stroke={fill} strokeWidth="2" />
                      )}
                      <circle
                        r={isSelected ? 15 : 12}
                        fill={fill}
                        stroke="#FFFFFF"
                        strokeWidth="3"
                      />
                      <circle r="4" fill="#FFFFFF" />
                      <g transform="translate(0, 26)">
                        <rect
                          x="-66"
                          y="-11"
                          width="132"
                          height="22"
                          rx="6"
                          fill="#FFFFFF"
                          fillOpacity="0.94"
                          stroke={isSelected ? fill : '#CBD5E1'}
                          strokeWidth={isSelected ? '1.5' : '1'}
                        />
                        <text
                          textAnchor="middle"
                          y="4"
                          fontSize="11"
                          fontWeight="600"
                          fill="#0F172A"
                        >
                          {pc.client.name.length > 18
                            ? pc.client.name.slice(0, 17) + '…'
                            : pc.client.name}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </g>
            </svg>
          )}
        </div>

        {/* Client Info Side Card */}
        <div className="xl:col-span-4 rounded-2xl bg-white border border-slate-200/90 p-5 flex flex-col justify-between">
          <AnimatePresence mode="wait">
            {!selectedClient || !selectedMetrics ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex-1 flex flex-col justify-between gap-4"
              >
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-900">
                    {isAr ? 'اختر عميلاً من الخريطة' : 'Select a Client Pin'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isAr
                      ? 'اضغط على أي نقطة على الخريطة أو اختر عميلاً من القائمة أدناه لعرض كامل معلوماته.'
                      : 'Tap any pin on the map or pick a client below to view complete order & contact details.'}
                  </p>
                </div>

                <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden max-h-[360px] overflow-y-auto">
                  {visibleClients.map((c) => {
                    const due = formatDueLabel(c.nextDeliveryDate, lang);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedClientId(c.id)}
                        className="w-full text-start px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between gap-2 text-xs cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{c.name}</p>
                          <p className="text-slate-500 truncate">{c.area} · {c.shopName}</p>
                        </div>
                        <span
                          className={`shrink-0 font-semibold ${
                            due.tone === 'overdue'
                              ? 'text-red-700'
                              : due.tone === 'today'
                              ? 'text-[#9C6F1E]'
                              : 'text-slate-500'
                          }`}
                        >
                          {due.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={selectedClient.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#9C6F1E]">{selectedClient.area}</p>
                    <h2 className="text-lg font-semibold text-slate-900 truncate">
                      {selectedClient.name}
                    </h2>
                    <p className="text-xs text-slate-500 truncate">{selectedClient.shopName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedClientId(null)}
                    aria-label={t.close}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Full Client Info */}
                <div className="space-y-1.5 text-xs pt-3 border-t border-slate-100">
                  <p className="text-slate-600">
                    {isAr ? 'الهاتف:' : 'Phone:'}{' '}
                    <span className="font-mono-num font-semibold text-slate-900">
                      {formatSyrianPhoneDisplay(selectedClient.phone)}
                    </span>
                  </p>
                  <p className="text-slate-600">
                    {isAr ? 'العنوان:' : 'Address:'}{' '}
                    <span className="text-slate-900">
                      {selectedClient.address || selectedClient.area}
                    </span>
                  </p>
                  <p className="text-slate-600">
                    {isAr ? 'الموعد القادم:' : 'Next Delivery:'}{' '}
                    <span className="font-semibold text-slate-900">
                      {selectedClient.nextDeliveryDate} ({formatDueLabel(selectedClient.nextDeliveryDate, lang).label})
                    </span>
                  </p>
                  <p className="text-slate-600">
                    {isAr ? 'التكرار:' : 'Schedule:'}{' '}
                    <span className="text-slate-900">
                      {formatFrequency(selectedClient.frequencyDays, lang)} ·{' '}
                      {WINDOW_LABELS[lang][selectedClient.preferredWindow]}
                    </span>
                  </p>
                  {selectedClient.notes && (
                    <p className="text-slate-600">
                      {isAr ? 'ملاحظات:' : 'Notes:'}{' '}
                      <span className="text-slate-800">{selectedClient.notes}</span>
                    </p>
                  )}
                </div>

                {/* Products & Prices in USD + SYP */}
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    {isAr ? 'الطلبية والأسعار' : 'Order & Custom Prices'}
                  </p>
                  {selectedMetrics.lines.map((line) => (
                    <div key={line.product.id} className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-700 truncate">
                        <span className="font-mono-num font-semibold">{line.quantity}×</span>{' '}
                        {line.product.name} ({formatWeightLabel(line.product.weightValue, line.product.weightUnit)})
                      </span>
                      <span className="font-mono-num text-slate-900 shrink-0">
                        {formatCurrency(line.customPrice, '$')}
                      </span>
                    </div>
                  ))}

                  <div className="pt-2 border-t border-slate-100 flex items-baseline justify-between text-xs">
                    <span className="text-slate-500">
                      {isAr ? 'المجموع' : 'Order Total'} ({formatKg(selectedMetrics.totalWeightKg, lang)})
                    </span>
                    <div className="text-end font-mono-num">
                      <p className="font-semibold text-slate-900">
                        {formatCurrency(selectedMetrics.revenue, '$')} ·{' '}
                        <span className="text-emerald-700">
                          +{formatCurrency(selectedMetrics.profit, '$')}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatSyp(selectedMetrics.revenue * rate, lang)}
                      </p>
                    </div>
                  </div>

                  {selectedLifetime.orders > 0 && (
                    <p className="text-[11px] text-slate-500">
                      {isAr ? 'إجمالي المبيعات السابقة:' : 'History:'}{' '}
                      <span className="font-mono-num font-semibold text-slate-800">
                        {selectedLifetime.orders}
                      </span>{' '}
                      {isAr ? 'طلبات · ربح' : 'orders · profit'}{' '}
                      <span className="font-mono-num text-emerald-700 font-semibold">
                        +{formatCurrency(selectedLifetime.profit, '$')}
                      </span>
                    </p>
                  )}
                </div>

                {/* Actions */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onDeliverClient(selectedClient)}
                    className="col-span-2 min-h-[44px] rounded-xl bg-[#13263E] text-white text-xs font-semibold hover:bg-[#1B3454] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#DFB464]" />
                    <span>{t.completeDelivery}</span>
                  </button>

                  <a
                    href={buildTelLink(selectedClient.phone)}
                    className="min-h-[42px] rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#B8862D]" />
                    <span>{t.call}</span>
                  </a>

                  <a
                    href={buildWhatsAppOrderLink(selectedClient, data.products, data.settings)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{t.whatsapp}</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => onEditClient(selectedClient)}
                    className="min-h-[42px] rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-slate-500" />
                    <span>{t.edit}</span>
                  </button>

                  <a
                    href={buildGoogleMapsSingleLink(selectedClient)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5"
                  >
                    <Navigation className="w-3.5 h-3.5 text-slate-500" />
                    <span>{isAr ? 'خرائط غوغل' : 'Google Maps'}</span>
                  </a>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
