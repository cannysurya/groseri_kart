import { useState, useEffect, useCallback } from 'react';
import type { TabType } from './components/Navbar';
import { Navbar } from './components/Navbar';
import { OfflineBanner } from './components/OfflineBanner';
import { LoginScreen } from './components/LoginScreen';
import { AuditPage } from './pages/AuditPage';
import { ShopPage } from './pages/ShopPage';
import { ScanBillPage } from './pages/ScanBillPage';
import { CatalogPage } from './pages/CatalogPage';
import { InsightsPage } from './pages/InsightsPage';
import type { Item, ShoppingList, ListItem, ItemCreateInput, ItemUpdateInput } from './types';
import { setUnauthorizedHandler } from './api/client';
import { fetchAuthStatus, getCachedAuthOk, setCachedAuthOk, logout } from './api/auth';
import { fetchItems, createItem, updateItem, deleteItem } from './api/items';
import {
  fetchActiveTrip,
  updateActiveTrip,
  addActiveItem,
  patchActiveItem,
  deleteActiveItem,
  completeActiveTrip,
} from './api/trips';
import { useOfflineSync } from './hooks/useOfflineSync';
import { ShoppingBag, RefreshCw, AlertCircle, CheckCircle2, LogOut } from 'lucide-react';

export function App() {
  const [authState, setAuthState] = useState<'checking' | 'authenticated' | 'unauthenticated'>('checking');
  const [authEnabled, setAuthEnabled] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<TabType>('shop');
  const [insightsGenericName, setInsightsGenericName] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [activeTrip, setActiveTrip] = useState<ShoppingList | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const {
    isOnline,
    isSyncing,
    pendingSyncCount,
    queuePatchAction,
    getCachedActiveTrip,
    setCachedActiveTrip,
    getCachedItems,
    setCachedItems,
  } = useOfflineSync();

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => {
      setNotification(null);
    }, 3500);
  };

  // Check authentication status on mount and wire 401 handler
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setCachedAuthOk(false);
      setAuthState('unauthenticated');
    });

    const checkAuth = async () => {
      if (!navigator.onLine) {
        setAuthState(getCachedAuthOk() ? 'authenticated' : 'unauthenticated');
        return;
      }
      try {
        const status = await fetchAuthStatus();
        setAuthEnabled(status.auth_enabled);
        if (status.authenticated) {
          setCachedAuthOk(true);
          setAuthState('authenticated');
        } else {
          setCachedAuthOk(false);
          setAuthState('unauthenticated');
        }
      } catch {
        // Fallback to cached auth state if server is temporarily unreachable
        setAuthState(getCachedAuthOk() ? 'authenticated' : 'unauthenticated');
      }
    };

    checkAuth();
    return () => setUnauthorizedHandler(null);
  }, []);

  // Initial load
  const loadInitialData = useCallback(async () => {
    setLoading(true);
    // First load cached data immediately for instant mobile render
    const cachedTrip = getCachedActiveTrip();
    const cachedItemsList = getCachedItems();
    if (cachedTrip) setActiveTrip(cachedTrip);
    if (cachedItemsList.length > 0) setItems(cachedItemsList);

    // If online, fetch fresh data from server
    if (navigator.onLine) {
      try {
        const [freshItems, freshTrip] = await Promise.all([
          fetchItems(),
          fetchActiveTrip(),
        ]);
        setItems(freshItems);
        setActiveTrip(freshTrip);
        setCachedItems(freshItems);
        setCachedActiveTrip(freshTrip);
      } catch (err: any) {
        console.warn('Network fetch failed, using local cache:', err);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (authState === 'authenticated') {
      loadInitialData();
    }
  }, [authState, loadInitialData]);

  // When back online, refresh server state
  useEffect(() => {
    if (authState === 'authenticated' && isOnline && !isSyncing && pendingSyncCount === 0) {
      // Refresh items and trip
      Promise.all([fetchItems(), fetchActiveTrip()])
        .then(([freshItems, freshTrip]) => {
          setItems(freshItems);
          setActiveTrip(freshTrip);
          setCachedItems(freshItems);
          setCachedActiveTrip(freshTrip);
        })
        .catch(() => {});
    }
  }, [authState, isOnline, isSyncing, pendingSyncCount]);

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      // Ignore network errors during logout
    }
    setCachedAuthOk(false);
    setAuthState('unauthenticated');
  };

  // --- Handlers for Active Trip ---

  const handleUpdateStore = async (storeName: string) => {
    if (!activeTrip) return;
    const updated = { ...activeTrip, store_name: storeName };
    setActiveTrip(updated);
    setCachedActiveTrip(updated);

    if (isOnline) {
      try {
        const res = await updateActiveTrip({ store_name: storeName });
        setActiveTrip(res);
        setCachedActiveTrip(res);
      } catch (err: any) {
        showToast(err.message, 'error');
      }
    }
  };

  const handleAddItemToTrip = async (itemId: number, qty: number, unit?: string) => {
    try {
      const addedItem = await addActiveItem({ item_id: itemId, needed_qty: qty, unit });
      if (activeTrip) {
        // Check if exists
        const exists = activeTrip.items.some((i) => i.id === addedItem.id);
        const updatedItems = exists
          ? activeTrip.items.map((i) => (i.id === addedItem.id ? addedItem : i))
          : [...activeTrip.items, addedItem];
        const updatedTrip = { ...activeTrip, items: updatedItems };
        setActiveTrip(updatedTrip);
        setCachedActiveTrip(updatedTrip);
      }
      showToast(`Added ${addedItem.item_name} to cart`);
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleRemoveItemFromTrip = async (listItemId: number) => {
    if (!activeTrip) return;
    const updatedItems = activeTrip.items.filter((i) => i.id !== listItemId);
    const updatedTrip = { ...activeTrip, items: updatedItems };
    setActiveTrip(updatedTrip);
    setCachedActiveTrip(updatedTrip);

    if (isOnline) {
      try {
        await deleteActiveItem(listItemId);
        showToast(`Removed from list`);
      } catch (err: any) {
        showToast(err.message, 'error');
      }
    }
  };

  const handleUpdateTripItemQty = async (listItemId: number, qty: number) => {
    if (!activeTrip) return;
    const updatedItems = activeTrip.items.map((i) =>
      i.id === listItemId ? { ...i, needed_qty: qty } : i
    );
    const updatedTrip = { ...activeTrip, items: updatedItems };
    setActiveTrip(updatedTrip);
    setCachedActiveTrip(updatedTrip);

    if (isOnline) {
      try {
        const patched = await patchActiveItem(listItemId, { needed_qty: qty });
        const finalItems = activeTrip.items.map((i) => (i.id === listItemId ? patched : i));
        setActiveTrip({ ...activeTrip, items: finalItems });
      } catch (err: any) {
        queuePatchAction(listItemId, { needed_qty: qty });
      }
    } else {
      queuePatchAction(listItemId, { needed_qty: qty });
    }
  };

  const handleToggleChecked = async (item: ListItem, isChecked: boolean) => {
    if (!activeTrip) return;
    // Optimistic local update
    const updatedItems = activeTrip.items.map((i) =>
      i.id === item.id ? { ...i, is_checked_in_cart: isChecked } : i
    );
    const updatedTrip = { ...activeTrip, items: updatedItems };
    setActiveTrip(updatedTrip);
    setCachedActiveTrip(updatedTrip);

    if (isOnline) {
      try {
        const patched = await patchActiveItem(item.id, { is_checked_in_cart: isChecked });
        const finalItems = activeTrip.items.map((i) => (i.id === item.id ? patched : i));
        setActiveTrip({ ...activeTrip, items: finalItems });
        setCachedActiveTrip({ ...activeTrip, items: finalItems });
      } catch {
        queuePatchAction(item.id, { is_checked_in_cart: isChecked });
      }
    } else {
      queuePatchAction(item.id, { is_checked_in_cart: isChecked });
    }
  };

  const handleUpdateItemPrice = async (item: ListItem, pricePaid: number | null) => {
    if (!activeTrip) return;
    // Optimistic local update
    const updatedItems = activeTrip.items.map((i) =>
      i.id === item.id ? { ...i, price_paid: pricePaid } : i
    );
    const updatedTrip = { ...activeTrip, items: updatedItems };
    setActiveTrip(updatedTrip);
    setCachedActiveTrip(updatedTrip);

    if (isOnline) {
      try {
        const patched = await patchActiveItem(item.id, { price_paid: pricePaid });
        const finalItems = activeTrip.items.map((i) => (i.id === item.id ? patched : i));
        setActiveTrip({ ...activeTrip, items: finalItems });
        setCachedActiveTrip({ ...activeTrip, items: finalItems });
      } catch {
        queuePatchAction(item.id, { price_paid: pricePaid });
      }
    } else {
      queuePatchAction(item.id, { price_paid: pricePaid });
    }
  };

  const handleCompleteTrip = async (totalBill: number) => {
    try {
      await completeActiveTrip(totalBill);
      showToast(`Trip archived! Saved ₹${totalBill} to history.`);
      // Fetch fresh active trip and refresh items to get updated last price memory
      const [freshItems, freshTrip] = await Promise.all([
        fetchItems(),
        fetchActiveTrip(),
      ]);
      setItems(freshItems);
      setActiveTrip(freshTrip);
      setCachedItems(freshItems);
      setCachedActiveTrip(freshTrip);
      setActiveTab('audit'); // Direct user to next month audit
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  // --- Handlers for Master Items ---

  const handleCreateMasterItem = async (input: ItemCreateInput) => {
    try {
      const newItem = await createItem(input);
      const updated = [...items, newItem];
      setItems(updated);
      setCachedItems(updated);
      showToast(`Created "${newItem.name}" in catalog`);
    } catch (err: any) {
      showToast(err.message, 'error');
      throw err;
    }
  };

  const handleUpdateMasterItem = async (id: number, input: ItemUpdateInput) => {
    try {
      const updatedItem = await updateItem(id, input);
      const updated = items.map((i) => (i.id === id ? updatedItem : i));
      setItems(updated);
      setCachedItems(updated);
      showToast(`Updated "${updatedItem.name}"`);
    } catch (err: any) {
      showToast(err.message, 'error');
      throw err;
    }
  };

  const handleDeleteMasterItem = async (id: number) => {
    try {
      await deleteItem(id);
      const updated = items.filter((i) => i.id !== id);
      setItems(updated);
      setCachedItems(updated);
      // Also remove from active trip if present
      if (activeTrip) {
        const updatedTripItems = activeTrip.items.filter((i) => i.item_id !== id);
        const updatedTrip = { ...activeTrip, items: updatedTripItems };
        setActiveTrip(updatedTrip);
        setCachedActiveTrip(updatedTrip);
      }
      showToast('Item deleted from catalog');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  // Handle Receipt Confirmation from ScanBillPage
  const handleReceiptConfirmed = async () => {
    const [freshItems, freshTrip] = await Promise.all([
      fetchItems(),
      fetchActiveTrip(),
    ]);
    setItems(freshItems);
    setActiveTrip(freshTrip);
    setCachedItems(freshItems);
    setCachedActiveTrip(freshTrip);
    setActiveTab('catalog');
  };

  const handleOpenInsights = (genericName: string) => {
    setInsightsGenericName(genericName);
    setActiveTab('insights');
  };

  // Count items not yet checked in cart for the badge
  const unpickedCount = activeTrip?.items?.filter((i) => !i.is_checked_in_cart).length || 0;

  if (authState === 'checking') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-12 text-slate-400 gap-3 font-sans">
        <RefreshCw className="w-8 h-8 animate-spin text-emerald-600" />
        <span className="text-xs font-semibold">Checking session...</span>
      </div>
    );
  }

  if (authState === 'unauthenticated') {
    return (
      <LoginScreen
        isOnline={isOnline}
        onSuccess={() => {
          setCachedAuthOk(true);
          setAuthState('authenticated');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      {/* Offline sync status banner */}
      <OfflineBanner
        isOnline={isOnline}
        isSyncing={isSyncing}
        pendingSyncCount={pendingSyncCount}
      />

      {/* Top App Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-2xs">
        <div className="max-w-xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-xs">
              <ShoppingBag className="w-4 h-4 stroke-[2.5]" />
            </div>
            <div>
              <span className="font-black text-slate-900 text-base tracking-tight leading-none">
                Groseri Kart
              </span>
              <span className="block text-[10px] text-emerald-700 font-bold uppercase tracking-widest leading-none mt-0.5">
                Audit & Shop
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isOnline ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Online
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Offline
              </span>
            )}
            {authEnabled && (
              <button
                onClick={handleLogout}
                title="Lock app"
                aria-label="Lock app"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {notification && (
        <div className="fixed top-16 left-4 right-4 z-50 max-w-sm mx-auto">
          <div
            className={`p-3 rounded-xl shadow-lg border text-xs font-bold flex items-center gap-2 ${
              notification.type === 'success'
                ? 'bg-emerald-800 text-white border-emerald-700'
                : 'bg-red-800 text-white border-red-700'
            }`}
          >
            {notification.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-300" />
            ) : (
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-300" />
            )}
            <span className="flex-1">{notification.message}</span>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1">
        {loading && items.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-slate-400 gap-3">
            <RefreshCw className="w-8 h-8 animate-spin text-emerald-600" />
            <span className="text-xs font-semibold">Loading Groseri Kart groceries...</span>
          </div>
        ) : (
          <>
            {activeTab === 'audit' && (
              <AuditPage
                items={items}
                activeTrip={activeTrip}
                onAddItemToTrip={handleAddItemToTrip}
                onRemoveItemFromTrip={handleRemoveItemFromTrip}
                onUpdateTripItemQty={handleUpdateTripItemQty}
                onCreateMasterItem={handleCreateMasterItem}
              />
            )}
            {activeTab === 'shop' && (
              <ShopPage
                activeTrip={activeTrip}
                onUpdateStore={handleUpdateStore}
                onToggleChecked={handleToggleChecked}
                onUpdateItemPrice={handleUpdateItemPrice}
                onRemoveItemFromTrip={handleRemoveItemFromTrip}
                onCompleteTrip={handleCompleteTrip}
                onViewInsights={handleOpenInsights}
              />
            )}
            {activeTab === 'scan' && (
              <ScanBillPage
                onConfirmSuccess={handleReceiptConfirmed}
                showToast={showToast}
              />
            )}
            {activeTab === 'insights' && (
              <InsightsPage
                items={items}
                initialGenericName={insightsGenericName}
              />
            )}
            {activeTab === 'catalog' && (
              <CatalogPage
                items={items}
                onCreateItem={handleCreateMasterItem}
                onUpdateItem={handleUpdateMasterItem}
                onDeleteItem={handleDeleteMasterItem}
                onViewInsights={handleOpenInsights}
              />
            )}
          </>
        )}
      </main>

      {/* Fixed Bottom Navigation Bar (4 tabs) */}
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        shopBadgeCount={unpickedCount}
      />
    </div>
  );
}

export default App;
