import { request } from './client';
import type { ReceiptScanResponse, ReceiptConfirmPayload } from '../types';

export async function scanReceipt(
  files: File[],
  storeName?: string,
  linkActiveTrip: boolean = false
): Promise<ReceiptScanResponse> {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }
  if (storeName) {
    formData.append('store_name', storeName);
  }
  formData.append('link_active_trip', String(linkActiveTrip));

  const response = await fetch('/api/receipts/scan', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    let errorDetail = 'Receipt scan failed';
    try {
      const errJson = await response.json();
      errorDetail = errJson.detail || errorDetail;
    } catch {
      errorDetail = response.statusText || errorDetail;
    }
    throw new Error(errorDetail);
  }

  return response.json();
}

export async function confirmReceipt(
  auditId: number,
  payload: ReceiptConfirmPayload
): Promise<{
  message: string;
  audit_id: number;
  trip_id: number;
  items_count: number;
  total_bill_amount: number;
}> {
  return request(`/receipts/${auditId}/confirm`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
