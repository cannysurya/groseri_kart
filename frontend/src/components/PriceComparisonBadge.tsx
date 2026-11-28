import React from 'react';
import { TrendingDown, TrendingUp, Minus } from 'lucide-react';

interface PriceComparisonBadgeProps {
  currentPricePaid?: number | null;
  neededQty: number;
  unit: string;
  lastUnitPrice?: number | null;
  lastStore?: string | null;
}

export function computeCurrentUnitPrice(pricePaid: number, qty: number, unit: string): { unitPrice: number; baseUnit: string } {
  if (qty <= 0) return { unitPrice: pricePaid, baseUnit: `/${unit}` };
  const u = unit.toLowerCase().trim();
  if (u === 'kg') {
    return { unitPrice: pricePaid / qty, baseUnit: '/kg' };
  } else if (u === 'g') {
    return { unitPrice: (pricePaid / qty) * 1000, baseUnit: '/kg' };
  } else if (u === 'l' || u === 'ltr' || u === 'litre' || u === 'liter') {
    return { unitPrice: pricePaid / qty, baseUnit: '/L' };
  } else if (u === 'ml') {
    return { unitPrice: (pricePaid / qty) * 1000, baseUnit: '/L' };
  } else if (u === 'pack') {
    return { unitPrice: pricePaid / qty, baseUnit: '/pack' };
  } else {
    return { unitPrice: pricePaid / qty, baseUnit: '/pc' };
  }
}

export const PriceComparisonBadge: React.FC<PriceComparisonBadgeProps> = ({
  currentPricePaid,
  neededQty,
  unit,
  lastUnitPrice,
}) => {
  if (currentPricePaid === undefined || currentPricePaid === null || currentPricePaid <= 0) {
    return null;
  }

  const { unitPrice: currentUnitPrice, baseUnit } = computeCurrentUnitPrice(currentPricePaid, neededQty, unit);

  if (lastUnitPrice === undefined || lastUnitPrice === null) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        ₹{currentUnitPrice.toFixed(0)}{baseUnit}
      </span>
    );
  }

  const diff = currentUnitPrice - lastUnitPrice;
  const absDiff = Math.abs(diff);

  if (diff < -0.5) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-green-100 text-green-800 border border-green-300 shadow-sm animate-pulse">
        <TrendingDown className="w-3.5 h-3.5 text-green-700" />
        ₹{absDiff.toFixed(0)}{baseUnit} cheaper!
      </span>
    );
  } else if (diff > 0.5) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-red-100 text-red-800 border border-red-300 shadow-sm">
        <TrendingUp className="w-3.5 h-3.5 text-red-700" />
        ₹{absDiff.toFixed(0)}{baseUnit} higher
      </span>
    );
  } else {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
        <Minus className="w-3.5 h-3.5 text-slate-500" />
        Same price (₹{lastUnitPrice.toFixed(0)}{baseUnit})
      </span>
    );
  }
};
