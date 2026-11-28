import { request } from './client';
import type { Item, ItemCreateInput, ItemUpdateInput } from '../types';

export async function fetchItems(): Promise<Item[]> {
  return request<Item[]>('/items');
}

export async function createItem(item: ItemCreateInput): Promise<Item> {
  return request<Item>('/items', {
    method: 'POST',
    body: JSON.stringify(item),
  });
}

export async function updateItem(id: number, item: ItemUpdateInput): Promise<Item> {
  return request<Item>(`/items/${id}`, {
    method: 'PUT',
    body: JSON.stringify(item),
  });
}

export async function deleteItem(id: number): Promise<void> {
  return request<void>(`/items/${id}`, {
    method: 'DELETE',
  });
}
