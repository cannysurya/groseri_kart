import { request } from './client';
import type { ShoppingList, ListItem, ShoppingListSummary } from '../types';

export async function fetchActiveTrip(): Promise<ShoppingList> {
  return request<ShoppingList>('/trips/active');
}

export async function updateActiveTrip(payload: { store_name?: string; trip_date?: string }): Promise<ShoppingList> {
  return request<ShoppingList>('/trips/active', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function addActiveItem(payload: {
  item_id: number;
  needed_qty: number;
  unit?: string;
}): Promise<ListItem> {
  return request<ListItem>('/trips/active/items', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function patchActiveItem(
  listItemId: number,
  payload: {
    is_checked_in_cart?: boolean;
    needed_qty?: number;
    unit?: string;
    price_paid?: number | null;
  }
): Promise<ListItem> {
  return request<ListItem>(`/trips/active/items/${listItemId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteActiveItem(listItemId: number): Promise<void> {
  return request<void>(`/trips/active/items/${listItemId}`, {
    method: 'DELETE',
  });
}

export async function completeActiveTrip(total_bill_amount?: number): Promise<{
  message: string;
  completed_trip: ShoppingList;
  new_active_trip_id: number;
}> {
  return request<{ message: string; completed_trip: ShoppingList; new_active_trip_id: number }>(
    '/trips/active/complete',
    {
      method: 'POST',
      body: JSON.stringify({ total_bill_amount }),
    }
  );
}

export async function fetchTripHistory(): Promise<ShoppingListSummary[]> {
  return request<ShoppingListSummary[]>('/trips/history');
}
