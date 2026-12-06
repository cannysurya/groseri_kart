import React, { useState, useMemo } from 'react';
import { Search, Plus, Edit2, Trash2, Layers, IndianRupee, MapPin, Tag, TrendingUp } from 'lucide-react';
import type { Item, ItemCreateInput, ItemUpdateInput } from '../types';
import { CATEGORIES, KITCHEN_ZONES } from '../types';
import { ItemModal } from '../components/ItemModal';

interface CatalogPageProps {
  items: Item[];
  onCreateItem: (item: ItemCreateInput) => Promise<void>;
  onUpdateItem: (id: number, item: ItemUpdateInput) => Promise<void>;
  onDeleteItem: (id: number) => Promise<void>;
  onViewInsights?: (genericName: string) => void;
}

export const CatalogPage: React.FC<CatalogPageProps> = ({
  items,
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
  onViewInsights,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedZone, setSelectedZone] = useState<string>('All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        item.name.toLowerCase().includes(q) ||
        (item.generic_name && item.generic_name.toLowerCase().includes(q)) ||
        (item.brand && item.brand.toLowerCase().includes(q)) ||
        item.category.toLowerCase().includes(q) ||
        item.kitchen_zone.toLowerCase().includes(q);
      const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
      const matchesZone = selectedZone === 'All' || item.kitchen_zone === selectedZone;
      return matchesSearch && matchesCategory && matchesZone;
    });
  }, [items, searchQuery, selectedCategory, selectedZone]);

  const handleOpenCreate = () => {
    setEditingItem(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: Item) => {
    setEditingItem(item);
    setIsModalOpen(true);
  };

  const handleSaveModal = async (input: ItemCreateInput) => {
    if (editingItem) {
      await onUpdateItem(editingItem.id, input);
    } else {
      await onCreateItem(input);
    }
  };

  const handleDelete = async (id: number, name: string) => {
    if (window.confirm(`Are you sure you want to delete "${name}" from master catalog?`)) {
      setDeletingId(id);
      try {
        await onDeleteItem(id);
      } finally {
        setDeletingId(null);
      }
    }
  };

  return (
    <div className="pb-24 pt-4 px-3 sm:px-4 max-w-xl mx-auto space-y-4">
      {/* Header */}
      <div className="bg-slate-800 text-white p-4 rounded-2xl shadow-md">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-slate-400 text-xs font-semibold uppercase tracking-wider">
              Master Household Catalog
            </span>
            <h1 className="text-xl font-black">All Grocery SKUs ({items.length})</h1>
          </div>
          <button
            onClick={handleOpenCreate}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2 rounded-xl transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Item</span>
          </button>
        </div>
        <p className="text-xs text-slate-300 mt-1">
          Brand-specific SKUs grouped by generic commodity with supermarket price memory.
        </p>
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Search by brand, generic commodity, or SKU..."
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

      {/* Filter Tabs / Selectors */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Category</label>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-700 outline-none focus:ring-1 focus:ring-emerald-500"
          >
            <option value="All">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Kitchen Zone</label>
          <select
            value={selectedZone}
            onChange={(e) => setSelectedZone(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl font-medium text-slate-700 outline-none focus:ring-1 focus:ring-emerald-500"
          >
            {KITCHEN_ZONES.map((z) => (
              <option key={z} value={z}>{z === 'All' ? 'All Zones' : z}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Master Items Cards */}
      {filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 shadow-xs">
          <Layers className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <h3 className="font-bold text-slate-700 text-sm">No catalog items match</h3>
          <p className="text-xs text-slate-400 mt-1">Adjust filters or add a new item.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 shadow-xs hover:border-slate-300 transition"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="font-black text-slate-900 text-sm sm:text-base">
                      {item.name}
                    </h3>
                    {item.is_staple && (
                      <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.2 rounded">
                        Staple
                      </span>
                    )}
                  </div>

                  {/* Generic Commodity and Brand tags */}
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs">
                    {item.generic_name && (
                      <span className="text-emerald-800 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100 text-[11px]">
                        Generic: {item.generic_name}
                      </span>
                    )}
                    {item.brand && item.brand !== 'Unbranded' && (
                      <span className="text-slate-600 font-semibold bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                        Brand: {item.brand}
                      </span>
                    )}
                  </div>

                  {/* Metadata Chips */}
                  <div className="flex items-center gap-2 mt-1.5 flex-wrap text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-md font-medium text-slate-700">
                      <Tag className="w-3 h-3 text-slate-400" />
                      {item.category}
                    </span>
                    <span className="inline-flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-md font-medium text-slate-700">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      {item.kitchen_zone}
                    </span>
                    <span className="bg-emerald-50 text-emerald-800 font-bold px-2 py-0.5 rounded-md border border-emerald-100">
                      Unit: {item.default_unit}
                    </span>
                  </div>

                  {/* Price History if available */}
                  <div className="mt-2 text-xs">
                    {item.last_unit_price ? (
                      <div className="inline-flex items-center gap-1.5 bg-emerald-50/70 border border-emerald-200/60 px-2.5 py-1 rounded-lg text-emerald-900 font-semibold">
                        <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Last Paid: ₹{item.last_unit_price.toFixed(0)}/{item.default_unit === 'g' || item.default_unit === 'kg' ? 'kg' : item.default_unit === 'ml' || item.default_unit === 'L' ? 'L' : item.default_unit}</span>
                        {item.last_store && (
                          <span className="text-emerald-700 font-normal">@{item.last_store}</span>
                        )}
                        {item.last_trip_date && (
                          <span className="text-emerald-600 font-normal">({item.last_trip_date})</span>
                        )}
                      </div>
                    ) : item.last_store ? (
                      <span className="text-slate-500 text-[11px] font-medium">Recorded at @{item.last_store}</span>
                    ) : (
                      <span className="text-slate-400 italic text-[11px]">No shopping trips recorded yet</span>
                    )}
                  </div>
                </div>

                {/* Insights, Edit & Delete Action Buttons */}
                <div className="flex items-center gap-1 flex-shrink-0">
                  {onViewInsights && (
                    <button
                      type="button"
                      onClick={() => onViewInsights(item.generic_name || item.name)}
                      className="p-2 rounded-xl text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition"
                      title="View price trends"
                    >
                      <TrendingUp className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(item)}
                    className="p-2 rounded-xl text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition"
                    title="Edit item"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id, item.name)}
                    disabled={deletingId === item.id}
                    className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition disabled:opacity-40"
                    title="Delete item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Item Modal (Create or Edit) */}
      <ItemModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveModal}
        initialItem={editingItem}
        title={editingItem ? 'Edit Catalog Item' : 'Add New Item to Catalog'}
      />
    </div>
  );
};
