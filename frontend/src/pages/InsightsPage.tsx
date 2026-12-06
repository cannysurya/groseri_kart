import React, { useState, useEffect, useMemo } from 'react';
import {
  TrendingUp,
  Search,
  BarChart3,
  Award,
  Calendar,
  Store,
  RefreshCw,
  ChevronDown,
  Info,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  BarChart,
  Bar,
} from 'recharts';
import type { Item, PriceHistoryResponse, PriceHistoryPoint, MonthlySpendItem } from '../types';
import { fetchPriceHistory, fetchMonthlySpend } from '../api/analytics';

interface InsightsPageProps {
  items: Item[];
  initialGenericName?: string | null;
}

const SERIES_COLORS = [
  '#059669', // emerald-600
  '#2563eb', // blue-600
  '#d97706', // amber-600
  '#9333ea', // purple-600
  '#dc2626', // red-600
  '#0891b2', // cyan-600
  '#db2777', // pink-600
];

const TIME_RANGES: { label: string; months: number | undefined }[] = [
  { label: '3M', months: 3 },
  { label: '6M', months: 6 },
  { label: '1Y', months: 12 },
  { label: 'All', months: undefined },
];

function formatCompactDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = parts[0].slice(2);
  const monthIdx = parseInt(parts[1], 10) - 1;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[monthIdx] || parts[1]} '${year}`;
}

function formatMonthLabel(ym: string): string {
  const parts = ym.split('-');
  if (parts.length !== 2) return ym;
  const year = parts[0].slice(2);
  const monthIdx = parseInt(parts[1], 10) - 1;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[monthIdx] || parts[1]} '${year}`;
}

export const InsightsPage: React.FC<InsightsPageProps> = ({ items, initialGenericName }) => {
  const genericOptions = useMemo(() => {
    const set = new Set<string>();
    items.forEach((it) => {
      const g = (it.generic_name || it.name).trim();
      if (g) set.add(g);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const [selectedGeneric, setSelectedGeneric] = useState<string>(() => {
    if (initialGenericName) return initialGenericName;
    if (genericOptions.includes('Urad Dal')) return 'Urad Dal';
    return genericOptions[0] || '';
  });

  const [pickerSearch, setPickerSearch] = useState('');
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [selectedMonths, setSelectedMonths] = useState<number | undefined>(undefined);
  const [groupBy, setGroupBy] = useState<'brand' | 'store'>('brand');
  const [selectedBrand, setSelectedBrand] = useState<string>('All');

  const [priceHistory, setPriceHistory] = useState<PriceHistoryResponse | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [monthlySpend, setMonthlySpend] = useState<MonthlySpendItem[]>([]);
  const [loadingSpend, setLoadingSpend] = useState(false);

  // Sync if user clicked chart icon from Shop or Catalog
  useEffect(() => {
    if (initialGenericName) {
      setSelectedGeneric(initialGenericName);
      setSelectedBrand('All');
      setPickerSearch('');
      setIsPickerOpen(false);
    }
  }, [initialGenericName]);

  // Ensure a default generic is selected once items load
  useEffect(() => {
    if (!selectedGeneric && genericOptions.length > 0) {
      setSelectedGeneric(
        genericOptions.includes('Urad Dal') ? 'Urad Dal' : genericOptions[0]
      );
    }
  }, [genericOptions, selectedGeneric]);

  // Fetch price history
  useEffect(() => {
    if (!selectedGeneric) return;
    let cancelled = false;
    setLoadingHistory(true);
    setHistoryError(null);

    fetchPriceHistory({
      generic_name: selectedGeneric,
      brand: selectedBrand !== 'All' ? selectedBrand : undefined,
      months: selectedMonths,
    })
      .then((res) => {
        if (!cancelled) {
          setPriceHistory(res);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setHistoryError(err.message || 'Failed to load price history');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedGeneric, selectedBrand, selectedMonths]);

  // Fetch monthly spend once
  useEffect(() => {
    let cancelled = false;
    setLoadingSpend(true);
    fetchMonthlySpend(12)
      .then((res) => {
        if (!cancelled) setMonthlySpend(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingSpend(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredGenericOptions = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return genericOptions;
    return genericOptions.filter((g) => g.toLowerCase().includes(q));
  }, [genericOptions, pickerSearch]);

  // Build Recharts LineChart series & data
  const { chartData, seriesKeys } = useMemo(() => {
    const points = priceHistory?.points || [];
    if (points.length === 0) {
      return { chartData: [], seriesKeys: [] as string[] };
    }

    const keysSet = new Set<string>();
    const rowsByDate = new Map<string, Record<string, any>>();

    points.forEach((pt, idx) => {
      const seriesKey = groupBy === 'brand' ? pt.brand : pt.store_name;
      keysSet.add(seriesKey);

      // Group by trip_date; if same series appears twice on same date, create unique slot
      let dateKey = pt.trip_date;
      const existing = rowsByDate.get(dateKey);
      if (existing && existing[seriesKey] !== undefined) {
        dateKey = `${pt.trip_date}#${idx}`;
      }

      if (!rowsByDate.has(dateKey)) {
        rowsByDate.set(dateKey, {
          dateKey,
          trip_date: pt.trip_date,
          label: formatCompactDate(pt.trip_date),
        });
      }
      const row = rowsByDate.get(dateKey)!;
      row[seriesKey] = pt.unit_price;
      row[`__meta_${seriesKey}`] = pt;
    });

    return {
      chartData: Array.from(rowsByDate.values()),
      seriesKeys: Array.from(keysSet),
    };
  }, [priceHistory, groupBy]);

  // Store breakdown stats from current points
  const storeBreakdown = useMemo(() => {
    const points = priceHistory?.points || [];
    if (points.length === 0) return [];

    const map = new Map<
      string,
      { store_name: string; prices: number[]; latest: number; latestDate: string }
    >();
    points.forEach((pt) => {
      const existing = map.get(pt.store_name);
      if (!existing) {
        map.set(pt.store_name, {
          store_name: pt.store_name,
          prices: [pt.unit_price],
          latest: pt.unit_price,
          latestDate: pt.trip_date,
        });
      } else {
        existing.prices.push(pt.unit_price);
        existing.latest = pt.unit_price;
        existing.latestDate = pt.trip_date;
      }
    });

    const list = Array.from(map.values()).map((s) => ({
      store_name: s.store_name,
      avg_price: Math.round((s.prices.reduce((a, b) => a + b, 0) / s.prices.length) * 100) / 100,
      latest_price: s.latest,
      count: s.prices.length,
    }));

    list.sort((a, b) => a.avg_price - b.avg_price);
    return list;
  }, [priceHistory]);

  // Monthly spend chart data + distinct stores
  const { spendChartData, spendStores } = useMemo(() => {
    const storeSet = new Set<string>();
    const rows = monthlySpend.map((m) => {
      const row: Record<string, any> = {
        month: m.month,
        label: formatMonthLabel(m.month),
        total: m.total,
      };
      Object.entries(m.by_store).forEach(([store, amt]) => {
        storeSet.add(store);
        row[store] = amt;
      });
      return row;
    });
    return {
      spendChartData: rows,
      spendStores: Array.from(storeSet).sort(),
    };
  }, [monthlySpend]);

  const normUnit = priceHistory?.normalized_unit || 'kg';
  const summary = priceHistory?.summary;
  const points = priceHistory?.points || [];

  const renderPriceTooltip = ({ active, payload }: any) => {
    if (!active || !payload || payload.length === 0) return null;
    return (
      <div className="bg-slate-900 text-white p-2.5 rounded-xl shadow-lg border border-slate-700 text-xs space-y-1.5 max-w-[230px]">
        {payload.map((entry: any) => {
          const seriesName = entry.dataKey;
          const meta: PriceHistoryPoint | undefined = entry.payload?.[`__meta_${seriesName}`];
          if (!meta) return null;
          return (
            <div key={seriesName} className="space-y-0.5">
              <div className="flex items-center gap-1.5 font-bold">
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: entry.color }}
                />
                <span className="truncate">{meta.brand}</span>
                <span className="text-slate-400 font-normal">• {meta.store_name}</span>
              </div>
              <div className="text-[11px] text-slate-300">
                {meta.trip_date} • {meta.qty} {meta.unit} for ₹{meta.price_paid}
              </div>
              <div className="text-emerald-300 font-black text-xs">
                ₹{meta.unit_price.toFixed(0)}/{normUnit}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderSpendTooltip = ({ active, payload }: any) => {
    if (!active || !payload || payload.length === 0) return null;
    const row = payload[0]?.payload;
    return (
      <div className="bg-slate-900 text-white p-2.5 rounded-xl shadow-lg border border-slate-700 text-xs space-y-1">
        <div className="font-bold text-slate-200 border-b border-slate-700 pb-1">
          {row?.label} — Total ₹{row?.total?.toLocaleString('en-IN')}
        </div>
        {payload.map((entry: any) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-slate-300">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.dataKey}
            </span>
            <span className="font-bold text-white">₹{Number(entry.value).toLocaleString('en-IN')}</span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="pb-24 pt-4 px-3 sm:px-4 max-w-xl mx-auto space-y-5">
      {/* Page Header */}
      <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-md">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-emerald-400 text-[10px] font-bold uppercase tracking-widest">
              Price Intelligence
            </span>
            <h1 className="text-xl font-black flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
              Price & Spend Insights
            </h1>
          </div>
        </div>
        <p className="text-xs text-slate-300 mt-1">
          Unit-normalized price trends across brands and stores, plus monthly spend.
        </p>
      </div>

      {/* SECTION 1: Item Price Tracker */}
      <section className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 shadow-xs space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="font-black text-slate-900 text-sm sm:text-base">
            Item Price Tracker
          </h2>
          {priceHistory && (
            <span className="text-[11px] font-bold bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded-md border border-emerald-200">
              Normalized: ₹/{normUnit}
            </span>
          )}
        </div>

        {/* Searchable Generic Item Picker */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsPickerOpen((prev) => !prev)}
            className="w-full flex items-center justify-between px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-left text-sm font-bold text-slate-800 hover:border-emerald-400 transition"
          >
            <span className="truncate">
              {selectedGeneric || 'Select a generic product...'}
            </span>
            <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0" />
          </button>

          {isPickerOpen && (
            <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-20 overflow-hidden">
              <div className="p-2 border-b border-slate-100 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search generic item (e.g., Urad Dal)..."
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-500"
                  autoFocus
                />
              </div>
              <div className="max-h-52 overflow-y-auto divide-y divide-slate-50">
                {filteredGenericOptions.length === 0 ? (
                  <div className="p-3 text-xs text-slate-400 text-center">No matching items</div>
                ) : (
                  filteredGenericOptions.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        setSelectedGeneric(g);
                        setSelectedBrand('All');
                        setIsPickerOpen(false);
                        setPickerSearch('');
                      }}
                      className={`w-full text-left px-3 py-2 text-xs font-semibold transition ${
                        g === selectedGeneric
                          ? 'bg-emerald-50 text-emerald-800 font-bold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {g}
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Filter Controls: Time Range + Group By */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            {TIME_RANGES.map((tr) => {
              const active = selectedMonths === tr.months;
              return (
                <button
                  key={tr.label}
                  type="button"
                  onClick={() => setSelectedMonths(tr.months)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    active
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tr.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setGroupBy('brand')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                groupBy === 'brand'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              By Brand
            </button>
            <button
              type="button"
              onClick={() => setGroupBy('store')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                groupBy === 'store'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              By Store
            </button>
          </div>
        </div>

        {/* Optional Brand Filter Chips */}
        {priceHistory && priceHistory.brands.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {['All', ...priceHistory.brands].map((b) => {
              const active = selectedBrand === b;
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => setSelectedBrand(b)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap border transition ${
                    active
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {b}
                </button>
              );
            })}
          </div>
        )}

        {/* Loading / Error */}
        {loadingHistory ? (
          <div className="py-10 flex flex-col items-center justify-center text-slate-400 gap-2">
            <RefreshCw className="w-6 h-6 animate-spin text-emerald-600" />
            <span className="text-xs font-medium">Loading price history...</span>
          </div>
        ) : historyError ? (
          <div className="p-4 bg-red-50 text-red-700 rounded-xl text-xs font-semibold">
            {historyError}
          </div>
        ) : (
          <>
            {/* Summary KPI Strip (3 compact cards) */}
            {points.length > 0 && summary && (
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-2.5">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase block">
                    Lowest Ever
                  </span>
                  <span className="text-base sm:text-lg font-black text-emerald-900 block leading-tight mt-0.5">
                    ₹{summary.min_unit_price?.toFixed(0)}/{normUnit}
                  </span>
                  {summary.min_store && summary.min_date && (
                    <span className="text-[10px] text-emerald-700 font-medium block truncate mt-0.5">
                      {summary.min_store} • {formatCompactDate(summary.min_date)}
                    </span>
                  )}
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">
                    Average
                  </span>
                  <span className="text-base sm:text-lg font-black text-slate-900 block leading-tight mt-0.5">
                    ₹{summary.avg_unit_price?.toFixed(0)}/{normUnit}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                    {points.length} {points.length === 1 ? 'trip' : 'trips'}
                  </span>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">
                    Latest
                  </span>
                  <span className="text-base sm:text-lg font-black text-slate-900 block leading-tight mt-0.5">
                    ₹{summary.latest_unit_price?.toFixed(0)}/{normUnit}
                  </span>
                  {summary.latest_store && (
                    <span className="text-[10px] text-slate-500 font-medium block truncate mt-0.5">
                      @{summary.latest_store}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Chart / Single-Point / Empty State */}
            {points.length === 0 ? (
              <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-6 text-center space-y-1">
                <TrendingUp className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-xs font-bold text-slate-600">
                  No completed purchases found for {selectedGeneric}
                </p>
                <p className="text-[11px] text-slate-400">
                  Complete a shopping trip or confirm a scanned bill to track unit prices.
                </p>
              </div>
            ) : points.length === 1 ? (
              <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-4 space-y-2">
                <div className="flex items-start gap-2 text-amber-800 text-xs font-bold">
                  <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>Buy this item again to start seeing price trends</span>
                </div>
                <div className="bg-white rounded-lg p-3 border border-amber-100 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold text-slate-900">
                      {points[0].brand} • {points[0].store_name}
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                      <Calendar className="w-3 h-3" />
                      {points[0].trip_date} • {points[0].qty} {points[0].unit} for ₹{points[0].price_paid}
                    </div>
                  </div>
                  <span className="font-black text-sm text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100">
                    ₹{points[0].unit_price.toFixed(0)}/{normUnit}
                  </span>
                </div>
              </div>
            ) : (
              <div className="w-full h-60 pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickLine={false}
                      axisLine={{ stroke: '#cbd5e1' }}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `₹${v}`}
                      domain={['dataMin - 10', 'dataMax + 10']}
                    />
                    <Tooltip content={renderPriceTooltip} />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                    {seriesKeys.map((key, idx) => (
                      <Line
                        key={key}
                        type="monotone"
                        dataKey={key}
                        stroke={SERIES_COLORS[idx % SERIES_COLORS.length]}
                        strokeWidth={2.5}
                        connectNulls
                        dot={{ r: 4, strokeWidth: 2 }}
                        activeDot={{ r: 6 }}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Store Breakdown Table */}
            {storeBreakdown.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-slate-400" />
                  Store Breakdown
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="text-[10px] uppercase text-slate-400 border-b border-slate-100">
                        <th className="py-1.5 font-bold">Store</th>
                        <th className="py-1.5 font-bold text-right">Avg ₹/{normUnit}</th>
                        <th className="py-1.5 font-bold text-right">Latest ₹/{normUnit}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {storeBreakdown.map((st, idx) => {
                        const isBest = idx === 0 && storeBreakdown.length > 1;
                        return (
                          <tr key={st.store_name}>
                            <td className="py-2 font-semibold text-slate-800 flex items-center gap-1.5">
                              <span>{st.store_name}</span>
                              {isBest && (
                                <span className="inline-flex items-center gap-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                                  <Award className="w-2.5 h-2.5" />
                                  Best Price
                                </span>
                              )}
                            </td>
                            <td className="py-2 text-right font-bold text-slate-900">
                              ₹{st.avg_price.toFixed(0)}
                            </td>
                            <td className="py-2 text-right font-medium text-slate-600">
                              ₹{st.latest_price.toFixed(0)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* SECTION 2: Monthly Grocery Spend */}
      <section className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-black text-slate-900 text-sm sm:text-base flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-emerald-600" />
              Monthly Grocery Spend
            </h2>
            <p className="text-[11px] text-slate-400">Last 12 months stacked by store</p>
          </div>
        </div>

        {loadingSpend ? (
          <div className="py-8 flex justify-center text-slate-400">
            <RefreshCw className="w-5 h-5 animate-spin text-emerald-600" />
          </div>
        ) : spendChartData.length === 0 ? (
          <div className="bg-slate-50 border border-dashed border-slate-200 rounded-xl p-6 text-center text-xs text-slate-400">
            Complete a shopping trip to see your monthly grocery spend breakdown.
          </div>
        ) : (
          <div className="w-full h-56 pt-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={spendChartData} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `₹${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
                />
                <Tooltip content={renderSpendTooltip} />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                {spendStores.map((store, idx) => (
                  <Bar
                    key={store}
                    dataKey={store}
                    stackId="spend"
                    fill={SERIES_COLORS[idx % SERIES_COLORS.length]}
                    radius={idx === spendStores.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
};
