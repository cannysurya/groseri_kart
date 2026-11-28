import React, { useState, useRef } from 'react';
import {
  Camera,
  X,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  Edit2,
  Sparkles,
  Store,
  RotateCcw,
  Info
} from 'lucide-react';
import type { ExtractedItem, DuplicateFlag, ReceiptScanResponse } from '../types';
import { STORES, CATEGORIES, KITCHEN_ZONES, UNITS } from '../types';
import { scanReceipt, confirmReceipt } from '../api/receipts';

interface ScanBillPageProps {
  onConfirmSuccess: () => Promise<void>;
  showToast: (message: string, type?: 'success' | 'error') => void;
}

export const ScanBillPage: React.FC<ScanBillPageProps> = ({
  onConfirmSuccess,
  showToast,
}) => {
  // Step 1: Upload state
  const [selectedStore, setSelectedStore] = useState<string>(STORES[0]);
  const [customStore, setCustomStore] = useState<string>('');
  const [linkActiveTrip, setLinkActiveTrip] = useState<boolean>(true);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [filePreviews, setFilePreviews] = useState<string[]>([]);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Step 2: Review state
  const [scanResult, setScanResult] = useState<ReceiptScanResponse | null>(null);
  const [editableItems, setEditableItems] = useState<ExtractedItem[]>([]);
  const [activeFlags, setActiveFlags] = useState<DuplicateFlag[]>([]);
  const [editingItemIndex, setEditingItemIndex] = useState<number | null>(null);
  const [isConfirming, setIsConfirming] = useState<boolean>(false);

  // Modal editing item state
  const [editBrand, setEditBrand] = useState('');
  const [editGeneric, setEditGeneric] = useState('');
  const [editQty, setEditQty] = useState<number>(1);
  const [editUnit, setEditUnit] = useState('kg');
  const [editPrice, setEditPrice] = useState<number>(0);
  const [editCategory, setEditCategory] = useState<string>(CATEGORIES[0]);
  const [editZone, setEditZone] = useState<string>(KITCHEN_ZONES[1]);

  // Handle file selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const incomingFiles = Array.from(e.target.files);
    const combined = [...selectedFiles, ...incomingFiles].slice(0, 5);
    setSelectedFiles(combined);

    // Generate previews
    const previews = combined.map((file) => URL.createObjectURL(file));
    setFilePreviews(previews);

    if (e.target.files.length + selectedFiles.length > 5) {
      showToast('Maximum 5 photos allowed. Kept first 5 photos.', 'error');
    }
  };

  const handleRemovePhoto = (index: number) => {
    const updatedFiles = selectedFiles.filter((_, i) => i !== index);
    const updatedPreviews = filePreviews.filter((_, i) => i !== index);
    setSelectedFiles(updatedFiles);
    setFilePreviews(updatedPreviews);
  };

  // Submit scan to backend
  const handleStartScan = async () => {
    if (selectedFiles.length === 0) {
      showToast('Please select at least 1 photo of the receipt', 'error');
      return;
    }

    try {
      setIsScanning(true);
      const store = selectedStore === 'Other' && customStore.trim() ? customStore.trim() : selectedStore;
      const res = await scanReceipt(selectedFiles, store, linkActiveTrip);

      setScanResult(res);
      setEditableItems(res.items);
      setActiveFlags(res.flags);
      showToast(`Scanned ${res.items.length} items from bill!`);
    } catch (err: any) {
      showToast(err.message || 'Receipt scan failed', 'error');
    } finally {
      setIsScanning(false);
    }
  };

  // Duplicate resolution
  const handleRemoveDuplicate = (flag: DuplicateFlag) => {
    // Remove the flagged duplicate item
    setEditableItems((prev) => prev.filter((_, i) => i !== flag.item_index));
    // Remove this flag
    setActiveFlags((prev) => prev.filter((f) => f.item_index !== flag.item_index));
    showToast(`Removed duplicate item: ${flag.raw_receipt_name}`);
  };

  const handleDismissFlag = (flagIndex: number) => {
    setActiveFlags((prev) => prev.filter((_, i) => i !== flagIndex));
  };

  // Item deletion
  const handleDeleteItem = (index: number) => {
    setEditableItems((prev) => prev.filter((_, i) => i !== index));
    // Also remove any flag associated with this item
    setActiveFlags((prev) => prev.filter((f) => f.item_index !== index));
  };

  // Open Edit Modal
  const handleStartEdit = (index: number) => {
    const it = editableItems[index];
    setEditingItemIndex(index);
    setEditBrand(it.brand);
    setEditGeneric(it.generic_name);
    setEditQty(it.qty);
    setEditUnit(it.unit);
    setEditPrice(it.net_price);
    setEditCategory(it.category || CATEGORIES[0]);
    setEditZone(it.kitchen_zone || KITCHEN_ZONES[1]);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingItemIndex === null) return;

    setEditableItems((prev) =>
      prev.map((item, idx) => {
        if (idx === editingItemIndex) {
          return {
            ...item,
            brand: editBrand.trim() || 'Unbranded',
            generic_name: editGeneric.trim(),
            qty: editQty,
            unit: editUnit,
            net_price: editPrice,
            category: editCategory,
            kitchen_zone: editZone,
          };
        }
        return item;
      })
    );
    setEditingItemIndex(null);
  };

  // Confirm receipt audit
  const handleConfirmAudit = async () => {
    if (!scanResult) return;
    if (editableItems.length === 0) {
      showToast('No items left to confirm', 'error');
      return;
    }

    try {
      setIsConfirming(true);
      const store = selectedStore === 'Other' && customStore.trim() ? customStore.trim() : scanResult.store_name;
      await confirmReceipt(scanResult.audit_id, {
        store_name: store,
        trip_date: scanResult.trip_date,
        total_bill_amount: scanResult.total_bill_amount || calculatedTotal,
        items: editableItems,
      });

      showToast(`Confirmed ${editableItems.length} items & saved prices to catalog!`);
      await onConfirmSuccess();
      handleResetScan();
    } catch (err: any) {
      showToast(err.message || 'Confirmation failed', 'error');
    } finally {
      setIsConfirming(false);
    }
  };

  const handleResetScan = () => {
    setScanResult(null);
    setEditableItems([]);
    setActiveFlags([]);
    setSelectedFiles([]);
    setFilePreviews([]);
    setEditingItemIndex(null);
  };

  const calculatedTotal = editableItems.reduce((acc, curr) => acc + curr.net_price, 0);

  return (
    <div className="pb-28 pt-4 px-3 sm:px-4 max-w-xl mx-auto space-y-4">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-800 to-teal-700 text-white p-4 rounded-2xl shadow-md">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-emerald-200 text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> AI Receipt Audit
            </span>
            <h1 className="text-xl font-black">Scan Supermarket Bill</h1>
          </div>
          <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-xs">
            <Camera className="w-6 h-6 stroke-[2.2]" />
          </div>
        </div>
        <p className="text-xs text-emerald-100 mt-1">
          Upload 1–5 overlapping photos of long supermarket bills. Gemini extracts line items, flags cashier double-scans, and updates price memory.
        </p>
      </div>

      {/* STEP 1: UPLOAD PHOTOS */}
      {!scanResult ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
          {/* Store Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1 flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5 text-emerald-600" />
              Supermarket Store
            </label>
            <div className="flex gap-2">
              <select
                value={selectedStore}
                onChange={(e) => setSelectedStore(e.target.value)}
                className="flex-1 px-3 py-2 text-sm font-semibold border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none bg-white"
              >
                {STORES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              {selectedStore === 'Other' && (
                <input
                  type="text"
                  placeholder="Enter store name..."
                  value={customStore}
                  onChange={(e) => setCustomStore(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
                />
              )}
            </div>
          </div>

          {/* Link to Active Shopping List Toggle */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
            <div className="pr-2">
              <span className="text-xs font-bold text-slate-800 block">Link to Active Shopping List</span>
              <span className="text-[11px] text-slate-500 block leading-tight">
                Automatically checks off cart items and marks trip complete.
              </span>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={linkActiveTrip}
                onChange={(e) => setLinkActiveTrip(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
            </label>
          </div>

          {/* Multi-Photo Picker */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                Receipt Photos ({selectedFiles.length} / 5)
              </label>
              <span className="text-[11px] text-slate-400">1–5 photos</span>
            </div>

            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              multiple
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />

            {/* Thumbnail Grid */}
            <div className="grid grid-cols-3 gap-2.5">
              {filePreviews.map((previewUrl, index) => (
                <div key={index} className="relative aspect-3/4 rounded-xl overflow-hidden border border-slate-200 shadow-xs group bg-slate-100">
                  <img
                    src={previewUrl}
                    alt={`Receipt fragment ${index + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-1 left-1 bg-black/60 text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                    #{index + 1}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(index)}
                    className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-1 shadow-md hover:bg-red-700 transition"
                    title="Remove photo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {selectedFiles.length < 5 && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="aspect-3/4 border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/50 hover:bg-emerald-50 rounded-xl flex flex-col items-center justify-center text-emerald-700 gap-1.5 transition p-2 text-center"
                >
                  <Camera className="w-6 h-6 text-emerald-600" />
                  <span className="text-xs font-bold">+ Add Photo</span>
                  <span className="text-[10px] text-slate-400">Snap or select</span>
                </button>
              )}
            </div>

            {/* Tip Box */}
            <div className="mt-3 p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2 text-amber-900 text-xs">
              <Info className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <span>
                <strong>Tip for long receipts:</strong> Snap 2–4 overlapping photos from top to bottom. Gemini will automatically stitch them and deduplicate edge overlaps.
              </span>
            </div>
          </div>

          {/* Scan Action Button */}
          <button
            type="button"
            disabled={selectedFiles.length === 0 || isScanning}
            onClick={handleStartScan}
            className="w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-black text-sm rounded-xl shadow-lg shadow-emerald-700/20 flex items-center justify-center gap-2 transition disabled:opacity-50"
          >
            {isScanning ? (
              <>
                <Sparkles className="w-5 h-5 animate-spin text-emerald-200" />
                <span>Analyzing receipt with Gemini...</span>
              </>
            ) : (
              <>
                <Camera className="w-5 h-5" />
                <span>Scan Bill & Check Duplicates ({selectedFiles.length})</span>
              </>
            )}
          </button>
        </div>
      ) : (
        /* STEP 2: REVIEW & DEDUPLICATION STEP */
        <div className="space-y-4">
          {/* Top Review Bar */}
          <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-lg flex items-center justify-between">
            <div>
              <span className="text-slate-400 text-xs font-semibold uppercase flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5 text-emerald-400" /> {scanResult.store_name}
              </span>
              <h2 className="text-base font-black text-white">
                Extracted {editableItems.length} Line Items
              </h2>
            </div>
            <button
              onClick={handleResetScan}
              className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold px-3 py-1.5 rounded-xl border border-slate-700 flex items-center gap-1 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Rescan
            </button>
          </div>

          {/* RED ALERT CARD: Suspected duplicates & quantity spikes */}
          {activeFlags.length > 0 && (
            <div className="bg-red-50 border-2 border-red-500 rounded-2xl p-4 shadow-sm animate-fade-in space-y-2.5">
              <div className="flex items-center gap-2 text-red-800 font-black text-sm">
                <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 animate-bounce" />
                <span>Duplicate / Anomaly Alerts ({activeFlags.length})</span>
              </div>
              <p className="text-xs text-red-700">
                Potential accidental double-scans detected on this thermal bill:
              </p>

              <div className="space-y-2 pt-1">
                {activeFlags.map((flag, idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-red-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs"
                  >
                    <div className="text-xs text-slate-800">
                      <span className="font-bold text-red-700 uppercase tracking-wider text-[10px] block">
                        {flag.type === 'duplicate' ? '⚠️ Suspected Duplicate' : '🔍 Quantity Sanity Check'}
                      </span>
                      {flag.message}
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0 self-end sm:self-center">
                      {flag.type === 'duplicate' && (
                        <button
                          type="button"
                          onClick={() => handleRemoveDuplicate(flag)}
                          className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg shadow-xs transition"
                        >
                          Remove Duplicate
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDismissFlag(idx)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold rounded-lg transition"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Extracted Items List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-black text-slate-600 uppercase tracking-wider">
                Confirmed Line Items ({editableItems.length})
              </h3>
              <span className="text-xs font-bold text-emerald-700">
                Subtotal: ₹{calculatedTotal.toFixed(2)}
              </span>
            </div>

            {editableItems.length === 0 ? (
              <div className="p-8 bg-white rounded-2xl text-center text-slate-400 border">
                No items remaining.
              </div>
            ) : (
              editableItems.map((item, index) => (
                <div
                  key={index}
                  className="bg-white rounded-2xl border border-slate-200 p-3 sm:p-3.5 shadow-xs hover:border-emerald-300 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-black text-slate-900 text-sm">
                          {item.brand !== 'Unbranded' ? `${item.brand} ` : ''}{item.generic_name}
                        </span>
                        {item.is_new ? (
                          <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-1.5 py-0.2 rounded">
                            NEW SKU
                          </span>
                        ) : (
                          <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.2 rounded flex items-center gap-0.5">
                            <CheckCircle2 className="w-2.5 h-2.5" /> Matched
                          </span>
                        )}
                      </div>

                      {/* Raw Receipt OCR Monospace text */}
                      <span className="font-mono text-[11px] text-slate-400 block truncate mt-0.5">
                        {item.raw_receipt_name}
                      </span>

                      {/* Qty and Price tags */}
                      <div className="flex items-center gap-2 mt-1.5 text-xs text-slate-600 flex-wrap">
                        <span className="bg-slate-100 px-2 py-0.5 rounded-md font-semibold text-slate-700">
                          {item.qty} {item.unit}
                        </span>
                        <span>•</span>
                        <span className="font-black text-emerald-800 text-sm">
                          ₹{item.net_price.toFixed(2)}
                        </span>
                        {item.qty > 0 && (
                          <span className="text-[11px] text-slate-400">
                            (₹{(item.net_price / item.qty).toFixed(1)}/{item.unit})
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Edit & Delete Buttons */}
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartEdit(index)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 transition"
                        title="Edit item details"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(index)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                        title="Delete line item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Sticky Confirmation Footer */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-lg sticky bottom-20 z-30">
            <div className="flex justify-between items-baseline mb-3">
              <div>
                <span className="text-xs text-slate-500 font-medium block">Total Receipt Amount</span>
                <span className="text-xs text-slate-400 font-mono">
                  {editableItems.length} items verified
                </span>
              </div>
              <div className="text-right">
                <span className="text-xl font-black text-slate-900">
                  ₹{(scanResult.total_bill_amount || calculatedTotal).toFixed(2)}
                </span>
                {scanResult.total_bill_amount && Math.abs(calculatedTotal - scanResult.total_bill_amount) > 1 && (
                  <span className="block text-[10px] text-amber-600 font-medium">
                    (Line items sum: ₹{calculatedTotal.toFixed(2)})
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={isConfirming || editableItems.length === 0}
              onClick={handleConfirmAudit}
              className="w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-black text-sm rounded-xl shadow-lg shadow-emerald-700/20 flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              {isConfirming ? (
                <span>Saving to Master Catalog...</span>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5 stroke-[2.5]" />
                  <span>Confirm & Save to Catalog</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editingItemIndex !== null && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden animate-slide-up flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 bg-slate-50">
              <h3 className="font-bold text-slate-800 text-sm">Edit Extracted Item</h3>
              <button
                onClick={() => setEditingItemIndex(null)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-3.5 overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Brand</label>
                  <input
                    type="text"
                    value={editBrand}
                    onChange={(e) => setEditBrand(e.target.value)}
                    placeholder="e.g. Tata Sampann, Premia"
                    className="w-full px-3 py-2 text-sm border rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Generic Name *</label>
                  <input
                    type="text"
                    required
                    value={editGeneric}
                    onChange={(e) => setEditGeneric(e.target.value)}
                    placeholder="e.g. Urad Dal"
                    className="w-full px-3 py-2 text-sm border rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Quantity</label>
                  <input
                    type="number"
                    step="any"
                    min="0.1"
                    required
                    value={editQty}
                    onChange={(e) => setEditQty(parseFloat(e.target.value) || 1)}
                    className="w-full px-3 py-2 text-sm border rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Unit</label>
                  <select
                    value={editUnit}
                    onChange={(e) => setEditUnit(e.target.value)}
                    className="w-full px-2 py-2 text-sm border rounded-xl outline-none bg-white focus:ring-2 focus:ring-emerald-500"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Net Paid (₹)</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={editPrice}
                    onChange={(e) => setEditPrice(parseFloat(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm border rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border rounded-xl outline-none bg-white focus:ring-2 focus:ring-emerald-500"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Kitchen Zone</label>
                  <select
                    value={editZone}
                    onChange={(e) => setEditZone(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border rounded-xl outline-none bg-white focus:ring-2 focus:ring-emerald-500"
                  >
                    {KITCHEN_ZONES.filter((z) => z !== 'All').map((z) => (
                      <option key={z} value={z}>{z}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-2.5 bg-emerald-600 text-white font-bold rounded-xl shadow-md hover:bg-emerald-700 text-sm"
                >
                  Save Item Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
