import React, { useState, useMemo } from 'react';
import { Search, Plus, Check, Minus, PlusCircle, PackageCheck, Layers } from 'lucide-react';
import type { Item, ShoppingList, ItemCreateInput } from '../types';
import { KITCHEN_ZONES } from '../types';
import { ItemModal } from '../components/ItemModal';

interface AuditPageProps {
  items: Item[];
  activeTrip: ShoppingList | null;
  onAddItemToTrip: (itemId: number, qty: number, unit?: string) => Promise<void>;
  onRemoveItemFromTrip: (listItemId: number) => Promise<void>;
  onUpdateTripItemQty: (listItemId: number, qty: number) => Promise<void>;
  onCreateMasterItem: (item: ItemCreateInput) => Promise<void>;
}

interface GenericGroup {
  genericName: string;
  category: string;
  kitchenZone: string;
  defaultUnit: string;
  isStaple: boolean;
  variants: Item[];
  selectedItem: Item;
}

export const AuditPage: React.FC<AuditPageProps> = ({
  items,
  activeTrip,
  onAddItemToTrip,
  onRemoveItemFromTrip,
  onUpdateTripItemQty,
  onCreateMasterItem,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedZone, setSelectedZone] = useState<string>('All');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [pendingQtyMap, setPendingQtyMap] = useState<Record<number, number>>({});
  // Selected variant per generic name
  const [selectedVariantMap, setSelectedVariantMap] = useState<Record<string, number>>({});

  // Map of active trip items by item_id
  const activeItemsMap = useMemo(() => {
    const map = new Map<number, { id: number; needed_qty: number; unit: string }>();
    if (activeTrip && activeTrip.items) {
      for (const li of activeTrip.items) {
        map.set(li.item_id, { id: li.id, needed_qty: li.needed_qty, unit: li.unit });
      }
    }
    return map;
  }, [activeTrip]);

  // Counts per kitchen zone in active trip
  const activeCountByZone = useMemo(() => {
    const counts: Record<string, number> = {};
    if (activeTrip && activeTrip.items) {
      for (const li of activeTrip.items) {
        counts[li.kitchen_zone] = (counts[li.kitchen_zone] || 0) + 1;
      }
    }
    return counts;
  }, [activeTrip]);

  // Filter items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        item.name.toLowerCase().includes(q) ||
        (item.generic_name && item.generic_name.toLowerCase().includes(q)) ||
        (item.brand && item.brand.toLowerCase().includes(q)) ||
        item.category.toLowerCase().includes(q);
      const matchesZone = selectedZone === 'All' || item.kitchen_zone === selectedZone;
      return matchesSearch && matchesZone;
    });
  }, [items, searchQuery, selectedZone]);

  // Group items by generic_name within each kitchen_zone
  const groupedByZoneAndGeneric = useMemo(() => {
    const zoneMap: Record<string, GenericGroup[]> = {};

    for (const item of filteredItems) {
      const z = item.kitchen_zone || 'Pantry';
      if (!zoneMap[z]) {
        zoneMap[z] = [];
      }

      const gName = (item.generic_name || item.name).trim();
      let group = zoneMap[z].find((g) => g.genericName.toLowerCase() === gName.toLowerCase());

      if (!group) {
        group = {
          genericName: gName,
          category: item.category,
          kitchenZone: z,
          defaultUnit: item.default_unit,
          isStaple: item.is_staple,
          variants: [item],
          selectedItem: item,
        };
        zoneMap[z].push(group);
      } else {
        group.variants.push(item);
        if (item.is_staple) group.isStaple = true;
      }
    }

    // Set selected item if variant selected or active in trip
    for (const z in zoneMap) {
      for (const g of zoneMap[z]) {
        const activeVar = g.variants.find((v) => activeItemsMap.has(v.id));
        if (activeVar) {
          g.selectedItem = activeVar;
        } else if (selectedVariantMap[g.genericName]) {
          const matchedVar = g.variants.find((v) => v.id === selectedVariantMap[g.genericName]);
          if (matchedVar) g.selectedItem = matchedVar;
        }
      }
    }

    if (selectedZone !== 'All') {
      return { [selectedZone]: zoneMap[selectedZone] || [] };
    }
    return zoneMap;
  }, [filteredItems, selectedZone, activeItemsMap, selectedVariantMap]);

  const getItemQty = (item: Item): number => {
    const active = activeItemsMap.get(item.id);
    if (active) return active.needed_qty;
    return pendingQtyMap[item.id] !== undefined ? pendingQtyMap[item.id] : 1;
  };

  const adjustQty = async (item: Item, delta: number) => {
    const active = activeItemsMap.get(item.id);
    if (active) {
      const newQty = Math.max(0.25, Number((active.needed_qty + delta).toFixed(2)));
      await onUpdateTripItemQty(active.id, newQty);
    } else {
      const current = pendingQtyMap[item.id] !== undefined ? pendingQtyMap[item.id] : 1;
      const newQty = Math.max(0.25, Number((current + delta).toFixed(2)));
      setPendingQtyMap((prev) => ({ ...prev, [item.id]: newQty }));
    }
  };

  const handleToggleTripItem = async (item: Item) => {
    const active = activeItemsMap.get(item.id);
    if (active) {
      await onRemoveItemFromTrip(active.id);
    } else {
      const qty = pendingQtyMap[item.id] !== undefined ? pendingQtyMap[item.id] : 1;
      await onAddItemToTrip(item.id, qty, item.default_unit);
    }
  };

  const handleSelectVariant = (genericName: string, variantItem: Item) => {
    setSelectedVariantMap((prev) => ({ ...prev, [genericName]: variantItem.id }));
  };

  return (
    <div className="pb-24 pt-4 px-3 sm:px-4 max-w-xl mx-auto space-y-4">
      {/* Top Header Card */}
      <div className="bg-emerald-700 text-white p-4 rounded-2xl shadow-md">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-emerald-200 text-xs font-semibold uppercase tracking-wider">
              Step 1 • Pre-Shopping Audit
            </span>
            <h1 className="text-xl font-black">Kitchen Stock Audit</h1>
          </div>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="flex items-center gap-1.5 bg-white/20 hover:bg-white/30 text-white text-xs font-bold px-3 py-2 rounded-xl backdrop-blur-xs transition"
          >
            <Plus className="w-4 h-4" />
            <span>New Item</span>
          </button>
        </div>
        <p className="text-xs text-emerald-100 mt-1">
          Items are cleanly grouped by generic commodity. Check stock 1–2 days before shopping at {activeTrip?.store_name || 'Reliance Smart'}.
        </p>

        {/* Progress Bar of List */}
        <div className="mt-3 pt-3 border-t border-emerald-600/60 flex items-center justify-between text-xs font-medium">
          <span>Items in current shopping list:</span>
          <span className="bg-emerald-900/60 px-2 py-0.5 rounded-full font-bold">
            {activeTrip?.items?.length || 0} items
          </span>
        </div>
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Search urad dal, atta, oil, soap..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none shadow-xs"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 font-bold px-1"
          >
            Clear
          </button>
        )}
      </div>

      {/* Kitchen Zone Pills */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-1">
        {KITCHEN_ZONES.map((zone) => {
          const isSelected = selectedZone === zone;
          const count = zone === 'All' ? activeTrip?.items?.length || 0 : activeCountByZone[zone] || 0;
          return (
            <button
              key={zone}
              onClick={() => setSelectedZone(zone)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                isSelected
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span>{zone}</span>
              {count > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    isSelected ? 'bg-emerald-800 text-white' : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Item List by Zones (Generic Grouping) */}
      {filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 shadow-xs">
          <PackageCheck className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <h3 className="font-bold text-slate-700 text-sm">No items found</h3>
          <p className="text-xs text-slate-400 mt-1">Try another search keyword or create a new item.</p>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:text-emerald-700"
          >
            <PlusCircle className="w-4 h-4" /> Add "{searchQuery}" to Master Catalog
          </button>
        </div>
      ) : (
        Object.entries(groupedByZoneAndGeneric).map(([zone, genericGroups]) => {
          if (!genericGroups || genericGroups.length === 0) return null;
          return (
            <div key={zone} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-black text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                  {zone}
                </h3>
                <span className="text-[11px] text-slate-400 font-medium">
                  {genericGroups.length} generic items
                </span>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs divide-y divide-slate-100 overflow-hidden">
                {genericGroups.map((group) => {
                  const targetItem = group.selectedItem;
                  const isInTrip = activeItemsMap.has(targetItem.id);
                  const currentQty = getItemQty(targetItem);

                  return (
                    <div
                      key={group.genericName}
                      className={`p-3 sm:p-3.5 transition-colors ${
                        isInTrip ? 'bg-emerald-50/40' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        {/* Generic Item Info */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="font-black text-slate-900 text-sm truncate">
                              {group.genericName}
                            </h4>
                            {group.isStaple && (
                              <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.2 rounded">
                                Staple
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500 flex-wrap">
                            <span>{group.category}</span>
                            <span>•</span>
                            <span className="font-medium text-slate-600">{group.defaultUnit}</span>
                            {targetItem.last_unit_price && (
                              <>
                                <span>•</span>
                                <span className="text-slate-500">
                                  Last: ₹{targetItem.last_unit_price.toFixed(0)}/{group.defaultUnit}
                                  {targetItem.last_store ? ` @ ${targetItem.last_store}` : ''}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Stepper + Toggle Button */}
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200">
                            <button
                              type="button"
                              onClick={() => adjustQty(targetItem, -1)}
                              className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-white text-slate-600 active:bg-slate-200 transition"
                              title="Decrease quantity"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-xs font-bold text-slate-800">
                              {currentQty}
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustQty(targetItem, 1)}
                              className="w-7 h-7 flex items-center justify-center rounded-md hover:bg-white text-slate-600 active:bg-slate-200 transition"
                              title="Increase quantity"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleToggleTripItem(targetItem)}
                            className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center gap-1 transition shadow-xs ${
                              isInTrip
                                ? 'bg-emerald-600 hover:bg-red-500 text-white'
                                : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800'
                            }`}
                          >
                            {isInTrip ? (
                              <>
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                                <span>Added</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Brand Variant Pills if multiple brands exist */}
                      {group.variants.length > 1 && (
                        <div className="mt-2 pt-2 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1">
                            <Layers className="w-3 h-3 text-slate-400" /> Brands:
                          </span>
                          {group.variants.map((v) => {
                            const isVarSelected = v.id === targetItem.id;
                            const isVarInTrip = activeItemsMap.has(v.id);
                            return (
                              <button
                                key={v.id}
                                type="button"
                                onClick={() => handleSelectVariant(group.genericName, v)}
                                className={`text-[11px] px-2 py-0.5 rounded-md font-semibold transition whitespace-nowrap border ${
                                  isVarSelected
                                    ? 'bg-slate-800 text-white border-slate-800'
                                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                {v.brand || 'Unbranded'}
                                {isVarInTrip && ' ✓'}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })
      )}

      {/* Item Modal */}
      <ItemModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSave={onCreateMasterItem}
        title="Add Item to Master Catalog"
      />
    </div>
  );
};
