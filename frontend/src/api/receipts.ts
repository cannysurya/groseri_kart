import { request } from './client';
import type { ReceiptScanResponse, ReceiptConfirmPayload } from '../types';

const MAX_IMAGE_WIDTH = 1600;
const JPEG_QUALITY = 0.85;

/**
 * Resizes and compresses a photo to JPEG in the browser before upload
 * so multi-megapixel mobile photos don't stall or hit proxy limits.
 */
async function compressImageForUpload(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const scale = bitmap.width > MAX_IMAGE_WIDTH ? MAX_IMAGE_WIDTH / bitmap.width : 1;
    const targetWidth = Math.round(bitmap.width * scale);
    const targetHeight = Math.round(bitmap.height * scale);

    // Skip re-encoding if already reasonably small JPEG
    if (scale === 1 && file.type === 'image/jpeg' && file.size <= 600 * 1024) {
      bitmap.close();
      return file;
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return file;
    }

    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY)
    );
    if (!blob) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'receipt';
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } catch {
    // Fallback to original file if the browser cannot decode the format (e.g. HEIC)
    return file;
  }
}

export async function scanReceipt(
  files: File[],
  storeName?: string,
  linkActiveTrip: boolean = false
): Promise<ReceiptScanResponse> {
  const compressedFiles = await Promise.all(files.map(compressImageForUpload));

  const formData = new FormData();
  for (const file of compressedFiles) {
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
    let errorDetail = `Receipt scan failed (${response.status})`;
    try {
      const errJson = await response.json();
      errorDetail = errJson.detail || errorDetail;
    } catch {
      if (response.statusText) {
        errorDetail = `${response.statusText} (${response.status})`;
      }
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
