import { request } from './client';
import type {
  PriceHistoryResponse,
  StoreComparisonItem,
  MonthlySpendItem,
} from '../types';

export async function fetchPriceHistory(params: {
  generic_name: string;
  brand?: string;
  months?: number;
}): Promise<PriceHistoryResponse> {
  const qs = new URLSearchParams();
  qs.set('generic_name', params.generic_name);
  if (params.brand && params.brand !== 'All') {
    qs.set('brand', params.brand);
  }
  if (params.months !== undefined) {
    qs.set('months', String(params.months));
  }
  return request<PriceHistoryResponse>(`/analytics/price-history?${qs.toString()}`);
}

export async function fetchStoreComparison(generic_name?: string): Promise<StoreComparisonItem[]> {
  const qs = generic_name ? `?generic_name=${encodeURIComponent(generic_name)}` : '';
  return request<StoreComparisonItem[]>(`/analytics/store-comparison${qs}`);
}

export async function fetchMonthlySpend(months: number = 12): Promise<MonthlySpendItem[]> {
  return request<MonthlySpendItem[]>(`/analytics/monthly-spend?months=${months}`);
}
