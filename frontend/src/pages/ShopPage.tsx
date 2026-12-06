import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Store,
  Calendar,
  CheckCircle2,
  Trash2,
  IndianRupee,
  ShoppingBag,
  Layers,
  TrendingUp,
} from 'lucide-react';
import type { ShoppingList, ListItem } from '../types';
import { STORES } from '../types';
import { PriceComparisonBadge } from '../components/PriceComparisonBadge';
import { CompleteTripModal } from '../components/CompleteTripModal';

interface ShopPageProps {
  activeTrip: ShoppingList | null;
  onUpdateStore: (storeName: string) => Promise<void>;
  onToggleChecked: (item: ListItem, isChecked: boolean) => Promise<void>;
  onUpdateItemPrice: (item: ListItem, pricePaid: number | null) => Promise<void>;
  onRemoveItemFromTrip: (listItemId: number) => Promise<void>;
  onCompleteTrip: (totalBill: number) => Promise<void>;
  onViewInsights?: (genericName: string) => void;
}

export const ShopPage: React.FC<ShopPageProps> = ({
  activeTrip,
  onUpdateStore,
  onToggleChecked,
  onUpdateItemPrice,
  onRemoveItemFromTrip,
  onCompleteTrip,
  onViewInsights,
}) => {
  const [isOtherStore, setIsOtherStore] = useState(false);
  const [customStore, setCustomStore] = useState('');
  const [isInCartExpanded, setIsInCartExpanded] = useState(true);
  const [activePriceInputId, setActivePriceInputId] = useState<number | null>(null);
  const [priceInputValues, setPriceInputValues] = useState<Record<number, string>>({});
  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);

  if (!activeTrip) {
    return (
      <div className="p-8 text-center text-slate-500">
        Loading shopping trip...
      </div>
    );
  }

  const items = activeTrip.items || [];
  const toBuyItems = items.filter((i) => !i.is_checked_in_cart);
  const inCartItems = items.filter((i) => i.is_checked_in_cart);
  const checkedCount = inCartItems.length;
  const totalCount = items.length;
  const progressPercent = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

  // Handle store selector change
  const handleStoreChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (val === 'Other') {
      setIsOtherStore(true);
    } else {
      setIsOtherStore(false);
      await onUpdateStore(val);
    }
  };

  const handleCustomStoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (customStore.trim()) {
      await onUpdateStore(customStore.trim());
      setIsOtherStore(false);
    }
  };

  const handlePriceChange = (itemId: number, val: string) => {
    setPriceInputValues((prev) => ({ ...prev, [itemId]: val }));
  };

  const handlePriceBlur = async (item: ListItem) => {
    const valStr = priceInputValues[item.id];
    if (valStr !== undefined) {
      const val = parseFloat(valStr);
      await onUpdateItemPrice(item, isNaN(val) ? null : val);
    }
  };

  const renderItemCard = (item: ListItem, isDimmed: boolean = false) => {
    const isPriceEditing = activePriceInputId === item.id;
    const currentPrice = priceInputValues[item.id] !== undefined
      ? parseFloat(priceInputValues[item.id])
      : item.price_paid || null;

    const baseUnit = item.unit === 'g' || item.unit === 'kg' ? 'kg' : item.unit === 'ml' || item.unit === 'L' ? 'L' : item.unit;

    return (
      <div
        key={item.id}
        className={`bg-white rounded-2xl border p-3.5 sm:p-4 shadow-xs transition-all duration-200 ${
          isDimmed
            ? 'opacity-65 border-slate-200 bg-slate-50/80'
            : 'border-slate-200/90 shadow-sm'
        }`}
      >
        <div className="flex items-start gap-3">
          {/* Big Checkbox */}
          <button
            type="button"
            onClick={() => onToggleChecked(item, !item.is_checked_in_cart)}
            className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 transition-all mt-0.5 ${
              item.is_checked_in_cart
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'border-2 border-slate-300 hover:border-emerald-500 bg-white'
            }`}
            title={item.is_checked_in_cart ? 'Mark unbought' : 'Mark in cart'}
          >
            {item.is_checked_in_cart && <Check className="w-5 h-5 stroke-[3]" />}
          </button>

          {/* Item Main Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <h4
                  className={`font-black text-sm sm:text-base leading-tight truncate ${
                    item.is_checked_in_cart ? 'line-through text-slate-500' : 'text-slate-900'
                  }`}
                >
                  {item.item_name}
                </h4>
                {item.generic_name && item.generic_name !== item.item_name && (
                  <span className="text-[11px] text-slate-400 font-semibold block">
                    Generic: {item.generic_name}
                  </span>
                )}
              </div>
              <span className="font-extrabold text-sm sm:text-base text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-lg flex-shrink-0 border border-emerald-100">
                {item.needed_qty} {item.unit}
              </span>
            </div>

            {/* Price Memory Badge */}
            <div className="mt-1.5 flex items-center gap-1.5 flex-wrap text-xs">
              {item.last_unit_price ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                  <span>Last:</span>
                  <span className="font-bold text-slate-700">
                    ₹{item.last_unit_price.toFixed(0)}/{baseUnit}
                  </span>
                  {item.last_store && (
                    <span className="text-slate-400">@{item.last_store}</span>
                  )}
                </span>
              ) : (
                <span className="text-[11px] text-slate-400 italic">
                  No price history yet
                </span>
              )}

              {/* Dynamic Price Comparison Badge if price is entered */}
              {currentPrice !== null && (
                <PriceComparisonBadge
                  currentPricePaid={currentPrice}
                  neededQty={item.needed_qty}
                  unit={item.unit}
                  lastUnitPrice={item.last_unit_price}
                  lastStore={item.last_store}
                />
              )}

              {/* Store-to-Store Comparison Badge */}
              {item.store_comparison && (() => {
                const sc = item.store_comparison;
                const currentStore = (activeTrip.store_name || '').trim().toLowerCase();
                const isBestHere = currentStore === sc.cheapest_store.trim().toLowerCase();
                const savingsText = `₹${sc.savings_per_unit.toFixed(0)}/${sc.normalized_unit}`;
                return isBestHere ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200">
                    Best price here (Save {savingsText}{sc.compared_store ? ` vs ${sc.compared_store}` : ''})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full border border-amber-200">
                    Usually {savingsText} cheaper @ {sc.cheapest_store}
                  </span>
                );
              })()}
            </div>

            {/* Brand Price History Comparison (Phase 2 feature) */}
            {item.brand_price_history && item.brand_price_history.length > 0 && (
              <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center gap-1.5 flex-wrap text-[11px]">
                <span className="text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1 text-[10px]">
                  <Layers className="w-3 h-3 text-slate-400" /> Brands:
                </span>
                {item.brand_price_history.map((bp, bpIdx) => (
                  <span
                    key={bpIdx}
                    className="bg-slate-50 border border-slate-200 text-slate-700 px-2 py-0.5 rounded-md text-[11px] font-medium"
                  >
                    <span className="font-bold text-slate-800">{bp.brand}</span>
                    {bp.last_store ? ` @ ${bp.last_store}` : ''}: <span className="font-bold text-emerald-800">₹{bp.last_unit_price?.toFixed(0)}/{bp.unit}</span>
                  </span>
                ))}
              </div>
            )}

            {/* Price Input Row */}
            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActivePriceInputId(isPriceEditing ? null : item.id);
                    if (priceInputValues[item.id] === undefined) {
                      setPriceInputValues((prev) => ({
                        ...prev,
                        [item.id]: item.price_paid !== null && item.price_paid !== undefined ? String(item.price_paid) : '',
                      }));
                    }
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    item.price_paid !== null && item.price_paid !== undefined
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <IndianRupee className="w-3.5 h-3.5" />
                  <span>
                    {item.price_paid !== null && item.price_paid !== undefined
                      ? `Paid: ₹${item.price_paid}`
                      : 'Enter Shelf Price'}
                  </span>
                </button>

                {isPriceEditing && (
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-bold text-slate-400">₹</span>
                    <input
                      type="number"
                      step="any"
                      placeholder="0.00"
                      value={priceInputValues[item.id] ?? (item.price_paid ?? '')}
                      onChange={(e) => handlePriceChange(item.id, e.target.value)}
                      onBlur={() => handlePriceBlur(item)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          handlePriceBlur(item);
                          setActivePriceInputId(null);
                        }
                      }}
                      className="w-20 px-2 py-1 text-xs font-bold border border-emerald-400 rounded-md focus:ring-2 focus:ring-emerald-500 outline-none text-slate-800"
                      autoFocus
                    />
                  </div>
                )}
              </div>

              {/* Chart & Delete item buttons */}
              <div className="flex items-center gap-1">
                {onViewInsights && (
                  <button
                    type="button"
                    onClick={() => onViewInsights(item.generic_name || item.item_name)}
                    className="text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 p-1.5 rounded-md transition"
                    title="View price trends"
                  >
                    <TrendingUp className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onRemoveItemFromTrip(item.id)}
                  className="text-slate-300 hover:text-red-500 p-1 rounded-md transition"
                  title="Remove from this trip"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="pb-28 pt-4 px-3 sm:px-4 max-w-xl mx-auto space-y-4">
      {/* Top Header Card */}
      <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-lg">
        {/* Store Selector */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1">
            <Store className="w-5 h-5 text-emerald-400 flex-shrink-0" />
            {!isOtherStore ? (
              <select
                value={activeTrip.store_name}
                onChange={handleStoreChange}
                className="bg-slate-800 text-white font-bold text-sm px-2.5 py-1.5 rounded-xl border border-slate-700 outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {STORES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            ) : (
              <form onSubmit={handleCustomStoreSubmit} className="flex items-center gap-1.5 flex-1">
                <input
                  type="text"
                  placeholder="Enter store name..."
                  value={customStore}
                  onChange={(e) => setCustomStore(e.target.value)}
                  className="bg-slate-800 text-white text-xs px-2.5 py-1.5 rounded-lg border border-emerald-500 outline-none w-full"
                  autoFocus
                />
                <button
                  type="submit"
                  className="bg-emerald-600 px-2 py-1.5 rounded-lg text-xs font-bold"
                >
                  Save
                </button>
              </form>
            )}
          </div>

          <div className="flex items-center gap-1 text-slate-400 text-xs font-medium">
            <Calendar className="w-3.5 h-3.5" />
            <span>{activeTrip.trip_date}</span>
          </div>
        </div>

        {/* In-Cart Counter & Progress Bar */}
        <div className="mt-4 pt-3 border-t border-slate-800">
          <div className="flex justify-between items-baseline mb-1.5">
            <span className="text-xs font-semibold text-slate-300">Cart Progress</span>
            <span className="text-sm font-extrabold text-emerald-400">
              {checkedCount} / {totalCount} in cart ({progressPercent}%)
            </span>
          </div>
          <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-emerald-500 h-full transition-all duration-300 rounded-full"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Items Section */}
      {items.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 shadow-xs">
          <ShoppingBag className="w-12 h-12 text-slate-300 mx-auto mb-2" />
          <h3 className="font-bold text-slate-700 text-base">Your shopping cart is empty</h3>
          <p className="text-xs text-slate-400 mt-1">
            Head to the "Kitchen Audit" tab or "Scan Bill" tab to add groceries.
          </p>
        </div>
      ) : (
        <>
          {/* To Buy Items */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-black text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse"></span>
                To Pick Up ({toBuyItems.length})
              </h3>
            </div>

            {toBuyItems.length === 0 ? (
              <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-center text-xs font-bold flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>All items picked and in cart! Ready to checkout.</span>
              </div>
            ) : (
              toBuyItems.map((item) => renderItemCard(item, false))
            )}
          </div>

          {/* In Cart Collapsible Section */}
          {inCartItems.length > 0 && (
            <div className="space-y-2.5 pt-3">
              <button
                type="button"
                onClick={() => setIsInCartExpanded(!isInCartExpanded)}
                className="w-full flex items-center justify-between px-2 py-1 text-slate-500 hover:text-slate-800 transition"
              >
                <span className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  In Cart ({inCartItems.length})
                </span>
                {isInCartExpanded ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </button>

              {isInCartExpanded && (
                <div className="space-y-2.5">
                  {inCartItems.map((item) => renderItemCard(item, true))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Floating or Bottom "Complete Trip" Action Bar */}
      {items.length > 0 && (
        <div className="fixed bottom-16 left-0 right-0 p-3 bg-gradient-to-t from-slate-100 via-slate-100/90 to-transparent z-30 pointer-events-none">
          <div className="max-w-md mx-auto pointer-events-auto">
            <button
              type="button"
              onClick={() => setIsCompleteModalOpen(true)}
              className="w-full py-3.5 px-5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-black text-sm rounded-2xl shadow-xl shadow-emerald-700/25 flex items-center justify-center gap-2 transition transform active:scale-98"
            >
              <CheckCircle2 className="w-5 h-5 stroke-[2.5]" />
              <span>Complete Trip & Save Prices</span>
            </button>
          </div>
        </div>
      )}

      {/* Complete Trip Confirmation Modal */}
      <CompleteTripModal
        isOpen={isCompleteModalOpen}
        onClose={() => setIsCompleteModalOpen(false)}
        trip={activeTrip}
        onConfirm={onCompleteTrip}
      />
    </div>
  );
};
