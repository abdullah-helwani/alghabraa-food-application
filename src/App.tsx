import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  Compass,
  DollarSign,
  Globe,
  LayoutDashboard,
  Map as MapIcon,
  Package,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ClientModal } from './components/ClientModal';
import { DeliveryModal } from './components/DeliveryModal';
import { ExchangeRateModal } from './components/ExchangeRateModal';
import { OfflineBanner, PWAInstallButton } from './components/PWAInstallButton';
import { ProductModal } from './components/ProductModal';
import { QuickActionsFAB } from './components/QuickActionsFAB';
import { StockPurchaseModal } from './components/StockPurchaseModal';
import { useAppStore } from './hooks/useAppStore';
import { getStrings } from './i18n/translations';
import { AppTab, Client, Product, ProductCategory } from './types';
import { isClientTriggeredByReminder } from './utils/format';
import { ClientsView } from './views/ClientsView';
import { DashboardView } from './views/DashboardView';
import { MapView } from './views/MapView';
import { ProductsView } from './views/ProductsView';
import { ReportsView } from './views/ReportsView';
import { RoutesView } from './views/RoutesView';
import { TodayView } from './views/TodayView';

export default function App() {
  const store = useAppStore();
  const { data, toast } = store;
  const lang = data.settings.language;
  const isAr = lang === 'ar';
  const t = getStrings(lang);

  const [activeTab, setActiveTab] = useState<AppTab>('today');

  // Modal states
  const [deliveryModalOpen, setDeliveryModalOpen] = useState(false);
  const [deliveringClient, setDeliveringClient] = useState<Client | null>(null);

  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productPrefill, setProductPrefill] = useState<{
    name: string;
    category: ProductCategory;
  } | null>(null);

  const [stockModalOpen, setStockModalOpen] = useState(false);
  const [stockInitialProductId, setStockInitialProductId] = useState<string | undefined>(undefined);

  const [exchangeRateModalOpen, setExchangeRateModalOpen] = useState(false);

  const dueCount = useMemo(
    () => data.clients.filter((c) => isClientTriggeredByReminder(c, data.settings)).length,
    [data.clients, data.settings]
  );

  const lowStockCount = useMemo(
    () => data.products.filter((p) => p.stockQty <= p.lowStockThreshold).length,
    [data.products]
  );

  // Modal openers
  const openNewOrder = (client: Client | null = null) => {
    setDeliveringClient(client);
    setDeliveryModalOpen(true);
  };

  const openAddClient = () => {
    setEditingClient(null);
    setClientModalOpen(true);
  };

  const openEditClient = (client: Client) => {
    setEditingClient(client);
    setClientModalOpen(true);
  };

  const openAddProduct = (prefill?: { name: string; category: ProductCategory }) => {
    setEditingProduct(null);
    setProductPrefill(prefill || null);
    setProductModalOpen(true);
  };

  const openEditProduct = (product: Product) => {
    setEditingProduct(product);
    setProductPrefill(null);
    setProductModalOpen(true);
  };

  const openStockModal = (productId?: string) => {
    setStockInitialProductId(productId);
    setStockModalOpen(true);
  };

  const toggleLanguage = () => {
    store.updateSettings({ language: lang === 'en' ? 'ar' : 'en' });
  };

  const desktopNavItems: {
    id: AppTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'today', label: t.navTodayFull, shortLabel: t.navToday, icon: Bell, badge: dueCount },
    {
      id: 'dashboard',
      label: t.navDashboardFull,
      shortLabel: t.navDashboard,
      icon: LayoutDashboard,
    },
    { id: 'clients', label: t.navClientsFull, shortLabel: t.navClients, icon: Users },
    {
      id: 'products',
      label: t.navProductsFull,
      shortLabel: t.navProducts,
      icon: Package,
      badge: lowStockCount,
    },
    { id: 'map', label: t.navMapFull, shortLabel: t.navMap, icon: MapIcon },
    { id: 'routes', label: t.navRoutesFull, shortLabel: t.navRoutes, icon: Compass },
    { id: 'reports', label: t.navReportsFull, shortLabel: t.navReports, icon: BarChart3 },
  ];

  // 5 primary thumb tabs for mobile bottom bar
  const mobileBottomTabs: {
    id: AppTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'today', label: t.navToday, icon: Bell, badge: dueCount },
    { id: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
    { id: 'products', label: t.navProducts, icon: Package, badge: lowStockCount },
    { id: 'map', label: t.navMap, icon: MapIcon },
    { id: 'reports', label: t.navReports, icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#0F1B2D]">
      <OfflineBanner lang={lang} />

      {/* Desktop Left Sidebar (mirrors to right automatically in RTL via logical start-0) */}
      <aside className="hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:start-0 lg:w-64 bg-[#13263E] text-white border-e border-[#1F3A5C] z-30">
        {/* Brand Header */}
        <div className="px-5 pt-5 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/alghabra_food_logo_75dd7d7c.jpg"
              alt="alghabraa food"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover border border-[#C9973E]/50 shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display text-lg font-semibold leading-tight text-[#F7EFE0] truncate">
                {t.appName}
              </p>
              <p className="text-[11px] text-[#DFB464]/90 truncate mt-0.5">{t.tagline}</p>
            </div>
          </div>

          {/* Live USD Rate & Language Controls */}
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setExchangeRateModalOpen(true)}
              className="flex-1 min-h-[38px] px-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-[#C9973E]/30 flex items-center justify-between gap-1.5 text-start transition-colors cursor-pointer"
              title={isAr ? 'تعديل سعر صرف الدولار' : 'Update USD exchange rate'}
            >
              <span className="inline-flex items-center gap-1 text-[11px] text-[#DFB464] font-medium">
                <DollarSign className="w-3.5 h-3.5 shrink-0" />
                <span>$1</span>
              </span>
              <span className="font-mono-num text-xs font-semibold text-white">
                {data.settings.usdToSypRate.toLocaleString()} {isAr ? 'ل.س' : 'SYP'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleLanguage}
              className="min-h-[38px] px-2.5 rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 inline-flex items-center gap-1 text-xs font-semibold text-[#F7EFE0] transition-colors cursor-pointer shrink-0"
              aria-label="Toggle language"
            >
              <Globe className="w-3.5 h-3.5 text-[#DFB464]" />
              <span>{isAr ? 'EN' : 'عربي'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {desktopNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#C9973E] text-[#0C1A2B]'
                    : 'text-slate-200 hover:bg-white/8 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4.5 h-4.5 shrink-0 ${active ? 'text-[#0C1A2B]' : 'text-[#DFB464]'}`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`font-mono-num text-xs font-semibold shrink-0 ${
                      active ? 'text-[#0C1A2B]' : 'text-[#DFB464]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <PWAInstallButton lang={lang} />
          <p className="text-[11px] text-slate-400 leading-relaxed">{t.offlineFoot}</p>
        </div>
      </aside>

      {/* Mobile Compact Top Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#13263E] text-white border-b border-[#C9973E]/25 px-3.5 h-[54px] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('today')}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer"
        >
          <img
            src="/assets/aistudio/alghabra_food_logo_75dd7d7c.jpg"
            alt="alghabraa food"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover border border-[#C9973E]/50 shrink-0"
          />
          <span className="font-display text-base font-semibold text-[#F7EFE0] truncate">
            {t.appName}
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setExchangeRateModalOpen(true)}
            className="min-h-[36px] px-2.5 rounded-lg bg-white/10 border border-[#C9973E]/35 inline-flex items-center gap-1 text-[11px] font-mono-num font-semibold text-[#F7EFE0] cursor-pointer"
          >
            <span className="text-[#DFB464]">$1=</span>
            <span>{data.settings.usdToSypRate.toLocaleString()}</span>
          </button>

          <button
            type="button"
            onClick={toggleLanguage}
            className="min-h-[36px] px-2.5 rounded-lg bg-white/10 border border-white/15 inline-flex items-center gap-1 text-xs font-semibold text-white cursor-pointer"
            aria-label="Toggle language"
          >
            <Globe className="w-3.5 h-3.5 text-[#DFB464]" />
            <span>{isAr ? 'EN' : 'عربي'}</span>
          </button>
        </div>
      </header>

      {/* Main Content Shell (uses logical ps-64 for RTL support) */}
      <div className="lg:ps-64 pb-24 lg:pb-12">
        <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-7">
          {/* Mobile non-sticky quick switcher for Clients Filter & Route Assistant */}
          <div className="lg:hidden flex items-center gap-2 mb-4 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setActiveTab('clients')}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'clients'
                  ? 'bg-[#13263E] text-white'
                  : 'bg-white border border-slate-200/80 text-slate-700'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#B8862D]" />
              <span>{t.navClientsFull}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('routes')}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'routes'
                  ? 'bg-[#13263E] text-white'
                  : 'bg-white border border-slate-200/80 text-slate-700'
              }`}
            >
              <Compass className="w-3.5 h-3.5 text-[#B8862D]" />
              <span>{t.navRoutesFull}</span>
            </button>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
            >
              {activeTab === 'today' && (
                <TodayView
                  data={data}
                  onDeliverClient={(client) => openNewOrder(client)}
                  onRescheduleClient={store.rescheduleClient}
                  onEditClient={openEditClient}
                  onAddClient={openAddClient}
                  onNavigateTab={setActiveTab}
                  onRequestNotifications={store.requestNotificationPermission}
                  onTestNotification={() => store.triggerDueReminderNotification(true)}
                />
              )}

              {activeTab === 'dashboard' && (
                <DashboardView
                  data={data}
                  onAddClient={openAddClient}
                  onEditClient={openEditClient}
                  onDeleteClient={store.deleteClient}
                  onDeliverClient={(client) => openNewOrder(client)}
                  onAddProduct={openAddProduct}
                  onEditProduct={openEditProduct}
                  onDeleteProduct={store.deleteProduct}
                  onOpenStockPurchase={openStockModal}
                  onAddArea={store.addArea}
                  onUpdateArea={store.updateArea}
                  onDeleteArea={store.deleteArea}
                  onSaveRate={store.setUsdExchangeRate}
                  onDeleteRate={store.deleteExchangeRateEntry}
                  onToggleSalePaid={store.toggleSalePaid}
                  onDeleteSale={store.deleteSale}
                  onToast={store.showToast}
                />
              )}

              {activeTab === 'clients' && (
                <ClientsView
                  data={data}
                  onAddClient={openAddClient}
                  onEditClient={openEditClient}
                  onDeliverClient={(client) => openNewOrder(client)}
                />
              )}

              {activeTab === 'products' && (
                <ProductsView
                  data={data}
                  onAddProduct={openAddProduct}
                  onEditProduct={openEditProduct}
                  onDeleteProduct={store.deleteProduct}
                  onOpenStockPurchase={openStockModal}
                />
              )}

              {activeTab === 'map' && (
                <MapView
                  data={data}
                  onDeliverClient={(client) => openNewOrder(client)}
                  onEditClient={openEditClient}
                  onNavigateTab={setActiveTab}
                />
              )}

              {activeTab === 'routes' && (
                <RoutesView
                  data={data}
                  onDeliverClient={(client) => openNewOrder(client)}
                />
              )}

              {activeTab === 'reports' && (
                <ReportsView
                  data={data}
                  onToggleSalePaid={store.toggleSalePaid}
                  onUpdateSettings={store.updateSettings}
                  onOpenExchangeRateModal={() => setExchangeRateModalOpen(true)}
                  onSaveWhatsappTemplate={store.saveWhatsappTemplate}
                  onDeleteWhatsappTemplate={store.deleteWhatsappTemplate}
                  onImportBackup={store.importBackupJSON}
                  onClearAllData={store.clearAllData}
                  onLoadSampleData={store.loadSampleData}
                  onToast={store.showToast}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Quick Actions FAB (bottom right across main screens) */}
      <QuickActionsFAB
        lang={lang}
        onNewOrder={() => openNewOrder(null)}
        onNewClient={openAddClient}
        onNewStock={() => openStockModal(undefined)}
        onNewProduct={() => openAddProduct()}
      />

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-1.5 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-5 gap-1">
          {mobileBottomTabs.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative min-h-[50px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active ? 'text-[#13263E] bg-[#F7EFE0]/75' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${active ? 'text-[#13263E]' : 'text-slate-500'}`} />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -top-1.5 -end-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B8862D] text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className={`text-[11px] leading-tight truncate max-w-full px-0.5 ${active ? 'font-semibold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <DeliveryModal
        open={deliveryModalOpen}
        client={deliveringClient}
        clients={data.clients}
        products={data.products}
        settings={data.settings}
        onClose={() => {
          setDeliveryModalOpen(false);
          setDeliveringClient(null);
        }}
        onConfirm={store.completeDelivery}
      />

      <ClientModal
        open={clientModalOpen}
        editingClient={editingClient}
        products={data.products}
        areas={data.areas}
        settings={data.settings}
        onClose={() => {
          setClientModalOpen(false);
          setEditingClient(null);
        }}
        onSave={store.saveClient}
        onDelete={store.deleteClient}
        onAddArea={store.addArea}
      />

      <ProductModal
        open={productModalOpen}
        editingProduct={editingProduct}
        prefillTemplate={productPrefill}
        settings={data.settings}
        onClose={() => {
          setProductModalOpen(false);
          setEditingProduct(null);
          setProductPrefill(null);
        }}
        onSave={store.saveProduct}
        onDelete={store.deleteProduct}
      />

      <StockPurchaseModal
        open={stockModalOpen}
        products={data.products}
        initialProductId={stockInitialProductId}
        settings={data.settings}
        onClose={() => {
          setStockModalOpen(false);
          setStockInitialProductId(undefined);
        }}
        onSubmit={store.recordStockMovement}
      />

      <ExchangeRateModal
        open={exchangeRateModalOpen}
        settings={data.settings}
        history={data.exchangeRateHistory}
        onClose={() => setExchangeRateModalOpen(false)}
        onSaveRate={store.setUsdExchangeRate}
        onDeleteEntry={store.deleteExchangeRateEntry}
      />

      {/* Floating Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.16 }}
            className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] px-4 py-2.5 rounded-xl bg-[#13263E] text-[#F7EFE0] text-sm font-medium shadow-xl border border-[#C9973E]/40 text-center"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
