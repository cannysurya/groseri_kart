export interface BrandPriceInfo {
  brand: string;
  item_name: string;
  last_store?: string | null;
  last_unit_price?: number | null;
  last_paid_price?: number | null;
  last_trip_date?: string | null;
  unit: string;
}

export interface Item {
  id: number;
  name: string;
  generic_name: string;
  brand: string;
  category: string;
  kitchen_zone: string;
  default_unit: string;
  is_staple: boolean;
  created_at: string;
  last_store?: string | null;
  last_paid_price?: number | null;
  last_unit_price?: number | null;
  last_trip_date?: string | null;
}

export interface ItemCreateInput {
  name: string;
  generic_name?: string;
  brand?: string;
  category: string;
  kitchen_zone: string;
  default_unit: string;
  is_staple: boolean;
  last_store?: string | null;
}

export interface ItemUpdateInput {
  name?: string;
  generic_name?: string;
  brand?: string;
  category?: string;
  kitchen_zone?: string;
  default_unit?: string;
  is_staple?: boolean;
  last_store?: string | null;
}

export interface StoreComparisonSummary {
  cheapest_store: string;
  cheapest_avg_price: number;
  savings_per_unit: number;
  normalized_unit: string;
  compared_store?: string | null;
}

export interface PriceHistoryPoint {
  trip_date: string;
  store_name: string;
  brand: string;
  item_name: string;
  qty: number;
  unit: string;
  price_paid: number;
  unit_price: number;
}

export interface PriceHistorySummary {
  min_unit_price?: number | null;
  min_store?: string | null;
  min_date?: string | null;
  max_unit_price?: number | null;
  avg_unit_price?: number | null;
  latest_unit_price?: number | null;
  latest_store?: string | null;
}

export interface PriceHistoryResponse {
  generic_name: string;
  normalized_unit: string;
  brands: string[];
  stores: string[];
  summary: PriceHistorySummary;
  points: PriceHistoryPoint[];
}

export interface StorePriceStats {
  store_name: string;
  avg_unit_price: number;
  latest_unit_price: number;
  last_bought_date: string;
  purchase_count: number;
}

export interface StoreComparisonItem {
  generic_name: string;
  normalized_unit: string;
  cheapest_store: string;
  cheapest_avg_price: number;
  savings_per_unit: number;
  compared_store?: string | null;
  stores: StorePriceStats[];
}

export interface MonthlySpendItem {
  month: string;
  total: number;
  by_store: Record<string, number>;
}

export interface ListItem {
  id: number;
  list_id: number;
  item_id: number;
  needed_qty: number;
  unit: string;
  is_checked_in_cart: boolean;
  price_paid?: number | null;
  unit_price?: number | null;
  item_name: string;
  generic_name?: string;
  brand?: string;
  category: string;
  kitchen_zone: string;
  default_unit: string;
  is_staple: boolean;
  last_paid_price?: number | null;
  last_unit_price?: number | null;
  last_store?: string | null;
  last_trip_date?: string | null;
  brand_price_history?: BrandPriceInfo[];
  store_comparison?: StoreComparisonSummary | null;
}

export interface ShoppingList {
  id: number;
  store_name: string;
  trip_date: string;
  status: 'active' | 'completed';
  total_bill_amount?: number | null;
  created_at: string;
  items: ListItem[];
}

export interface ShoppingListSummary {
  id: number;
  store_name: string;
  trip_date: string;
  status: string;
  total_bill_amount?: number | null;
  created_at: string;
  item_count: number;
  checked_count: number;
}

// --- Phase 2 AI Receipt Audit Schemas ---

export interface ExtractedItem {
  raw_receipt_name: string;
  brand: string;
  generic_name: string;
  category: string;
  kitchen_zone: string;
  qty: number;
  unit: string;
  mrp?: number | null;
  net_price: number;
  matched_item_id?: number | null;
  is_new: boolean;
}

export interface DuplicateFlag {
  type: string; // "duplicate" | "quantity_spike"
  message: string;
  item_index: number;
  raw_receipt_name: string;
  similarity_index?: number | null;
}

export interface ReceiptScanResponse {
  audit_id: number;
  store_name: string;
  trip_date: string;
  total_bill_amount?: number | null;
  items: ExtractedItem[];
  flags: DuplicateFlag[];
}

export interface ReceiptConfirmPayload {
  store_name: string;
  trip_date?: string;
  total_bill_amount?: number | null;
  items: ExtractedItem[];
}

export const KITCHEN_ZONES = [
  'All',
  'Pantry',
  'Spice Rack',
  'Fridge',
  'Cleaning & Utility',
  'Bathroom',
] as const;

export const CATEGORIES = [
  'Pulses & Grains',
  'Oils & Ghee',
  'Dairy',
  'Spices',
  'Cleaning',
  'Toiletries',
  'Snacks & Beverages',
  'Other',
] as const;

export const UNITS = ['kg', 'g', 'L', 'ml', 'pcs', 'pack'] as const;

export const STORES = [
  'Reliance Smart',
  'DMart',
  'Local Supermarket',
  'Other',
] as const;
