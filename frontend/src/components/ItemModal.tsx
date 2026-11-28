import React, { useState, useEffect } from 'react';
import { X, Check } from 'lucide-react';
import type { Item, ItemCreateInput } from '../types';
import { CATEGORIES, KITCHEN_ZONES, UNITS } from '../types';

interface ItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (item: ItemCreateInput) => Promise<void>;
  initialItem?: Item | null;
  title?: string;
}

export const ItemModal: React.FC<ItemModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialItem,
  title = 'Add New Grocery Item',
}) => {
  const [name, setName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [brand, setBrand] = useState('Unbranded');
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [kitchenZone, setKitchenZone] = useState<string>(KITCHEN_ZONES[1]); // 'Pantry'
  const [defaultUnit, setDefaultUnit] = useState<string>('kg');
  const [isStaple, setIsStaple] = useState<boolean>(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialItem) {
      setName(initialItem.name);
      setGenericName(initialItem.generic_name || initialItem.name);
      setBrand(initialItem.brand || 'Unbranded');
      setCategory(initialItem.category);
      setKitchenZone(initialItem.kitchen_zone);
      setDefaultUnit(initialItem.default_unit);
      setIsStaple(initialItem.is_staple);
    } else {
      setName('');
      setGenericName('');
      setBrand('Unbranded');
      setCategory(CATEGORIES[0]);
      setKitchenZone(KITCHEN_ZONES[1]);
      setDefaultUnit('kg');
      setIsStaple(true);
    }
    setError(null);
  }, [initialItem, isOpen]);

  if (!isOpen) return null;

  const handleGenericChange = (val: string) => {
    setGenericName(val);
    if (!initialItem) {
      if (brand && brand !== 'Unbranded') {
        setName(`${brand} ${val}`.trim());
      } else {
        setName(val);
      }
    }
  };

  const handleBrandChange = (val: string) => {
    setBrand(val);
    if (!initialItem && genericName) {
      if (val && val !== 'Unbranded') {
        setName(`${val} ${genericName}`.trim());
      } else {
        setName(genericName);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Item SKU name is required');
      return;
    }
    try {
      setLoading(true);
      setError(null);
      await onSave({
        name: name.trim(),
        generic_name: genericName.trim() || name.trim(),
        brand: brand.trim() || 'Unbranded',
        category,
        kitchen_zone: kitchenZone,
        default_unit: defaultUnit,
        is_staple: isStaple,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save item');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden animate-slide-up max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50">
          <h3 className="font-bold text-slate-800 text-lg">{title}</h3>
          <button
            onClick={onClose}
            className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                Generic Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Urad Dal, Atta, Ghee"
                value={genericName}
                onChange={(e) => handleGenericChange(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition font-medium"
                autoFocus
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                Brand
              </label>
              <input
                type="text"
                placeholder="e.g. Tata Sampann, Premia"
                value={brand}
                onChange={(e) => handleBrandChange(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
              Full SKU Display Name *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Tata Sampann Urad Dal"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition font-semibold"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none bg-white"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                Kitchen Zone
              </label>
              <select
                value={kitchenZone}
                onChange={(e) => setKitchenZone(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none bg-white"
              >
                {KITCHEN_ZONES.filter((z) => z !== 'All').map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
                Default Unit
              </label>
              <select
                value={defaultUnit}
                onChange={(e) => setDefaultUnit(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none bg-white"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end">
              <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer hover:bg-slate-100 transition">
                <input
                  type="checkbox"
                  checked={isStaple}
                  onChange={(e) => setIsStaple(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded-md focus:ring-emerald-500 border-slate-300"
                />
                <span className="text-xs font-medium text-slate-700">Monthly Staple</span>
              </label>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-semibold rounded-xl shadow-md transition flex items-center justify-center gap-2 disabled:opacity-60 text-sm"
            >
              {loading ? (
                <span>Saving...</span>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{initialItem ? 'Save Changes' : 'Add to Catalog'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
