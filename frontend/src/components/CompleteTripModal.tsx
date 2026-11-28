import React, { useState, useEffect } from 'react';
import { X, CheckCircle2, ShoppingBag } from 'lucide-react';
import type { ShoppingList } from '../types';

interface CompleteTripModalProps {
  isOpen: boolean;
  onClose: () => void;
  trip: ShoppingList;
  onConfirm: (totalBill: number) => Promise<void>;
}

export const CompleteTripModal: React.FC<CompleteTripModalProps> = ({
  isOpen,
  onClose,
  trip,
  onConfirm,
}) => {
  const [totalBill, setTotalBill] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const checkedItems = trip.items.filter((i) => i.is_checked_in_cart);
  const calculatedTotal = trip.items.reduce(
    (acc, curr) => acc + (curr.price_paid || 0),
    0
  );

  useEffect(() => {
    if (isOpen) {
      setTotalBill(calculatedTotal > 0 ? calculatedTotal.toFixed(0) : '');
    }
  }, [isOpen, calculatedTotal]);

  if (!isOpen) return null;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      const bill = parseFloat(totalBill) || calculatedTotal || 0;
      await onConfirm(bill);
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
      <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden animate-slide-up flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-emerald-50">
          <div className="flex items-center gap-2 text-emerald-800">
            <ShoppingBag className="w-5 h-5 text-emerald-600" />
            <h3 className="font-bold text-lg">Complete Shopping Trip</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleConfirm} className="p-5 space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
            <div className="flex justify-between text-xs text-slate-500">
              <span>Store</span>
              <span className="font-semibold text-slate-700">{trip.store_name}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-500">
              <span>Items Checked in Cart</span>
              <span className="font-bold text-emerald-700">
                {checkedItems.length} of {trip.items.length} items
              </span>
            </div>
            <div className="flex justify-between text-xs text-slate-500 pt-1 border-t border-slate-200">
              <span>Sum of entered shelf prices</span>
              <span className="font-bold text-slate-800">₹{calculatedTotal.toFixed(2)}</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1">
              Final Supermarket Bill Amount (₹)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-base">
                ₹
              </span>
              <input
                type="number"
                step="any"
                min="0"
                value={totalBill}
                onChange={(e) => setTotalBill(e.target.value)}
                placeholder="Total printed on bill receipt"
                className="w-full pl-8 pr-4 py-3 text-lg font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none text-slate-900"
                autoFocus
              />
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              Entered prices will be recorded as memory for next month.
            </p>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold rounded-xl shadow-lg shadow-emerald-700/20 transition flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>{loading ? 'Archiving Trip...' : 'Confirm & Save to History'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
