import { useState, useEffect, useCallback, useRef } from 'react';
import type { ShoppingList, Item } from '../types';
import { patchActiveItem } from '../api/trips';

export interface QueuedAction {
  id: string;
  type: 'PATCH_ITEM';
  listItemId: number;
  payload: {
    is_checked_in_cart?: boolean;
    needed_qty?: number;
    unit?: string;
    price_paid?: number | null;
  };
  timestamp: number;
}

const STORAGE_KEYS = {
  ACTIVE_TRIP: 'homecart_active_trip',
  ITEMS: 'homecart_items',
  SYNC_QUEUE: 'homecart_sync_queue',
};

export function useOfflineSync() {
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncQueue, setSyncQueue] = useState<QueuedAction[]>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.SYNC_QUEUE);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const isSyncingRef = useRef(false);

  // Sync state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SYNC_QUEUE, JSON.stringify(syncQueue));
    } catch (e) {
      console.error('Failed to save sync queue:', e);
    }
  }, [syncQueue]);

  // Sync function that drains the queue
  const drainQueue = useCallback(async () => {
    if (isSyncingRef.current || !navigator.onLine) return;
    
    let currentQueue: QueuedAction[] = [];
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.SYNC_QUEUE);
      currentQueue = stored ? JSON.parse(stored) : [];
    } catch {
      currentQueue = [];
    }

    if (currentQueue.length === 0) return;

    isSyncingRef.current = true;
    setIsSyncing(true);

    try {
      // Process one by one in order
      while (currentQueue.length > 0) {
        const action = currentQueue[0];
        try {
          if (action.type === 'PATCH_ITEM') {
            await patchActiveItem(action.listItemId, action.payload);
          }
          // Remove completed action
          currentQueue.shift();
          localStorage.setItem(STORAGE_KEYS.SYNC_QUEUE, JSON.stringify(currentQueue));
          setSyncQueue([...currentQueue]);
        } catch (err) {
          console.error('Failed to sync action:', action, err);
          // If network error, stop draining until next attempt
          if (!navigator.onLine) {
            break;
          }
          // If server error on specific item, drop it to prevent permanent blockage
          currentQueue.shift();
          localStorage.setItem(STORAGE_KEYS.SYNC_QUEUE, JSON.stringify(currentQueue));
          setSyncQueue([...currentQueue]);
        }
      }
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  }, []);

  // Monitor online / offline events
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      drainQueue();
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial check on mount
    if (navigator.onLine && syncQueue.length > 0) {
      drainQueue();
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [drainQueue, syncQueue.length]);

  // Helpers to get/set cached data
  const getCachedActiveTrip = (): ShoppingList | null => {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.ACTIVE_TRIP);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  };

  const setCachedActiveTrip = (trip: ShoppingList) => {
    try {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_TRIP, JSON.stringify(trip));
    } catch (e) {
      console.error('Failed to cache active trip:', e);
    }
  };

  const getCachedItems = (): Item[] => {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.ITEMS);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  };

  const setCachedItems = (items: Item[]) => {
    try {
      localStorage.setItem(STORAGE_KEYS.ITEMS, JSON.stringify(items));
    } catch (e) {
      console.error('Failed to cache items:', e);
    }
  };

  // Queue an offline patch action
  const queuePatchAction = (
    listItemId: number,
    payload: {
      is_checked_in_cart?: boolean;
      needed_qty?: number;
      unit?: string;
      price_paid?: number | null;
    }
  ) => {
    const action: QueuedAction = {
      id: `${Date.now()}-${Math.random()}`,
      type: 'PATCH_ITEM',
      listItemId,
      payload,
      timestamp: Date.now(),
    };

    setSyncQueue((prev) => {
      const updated = [...prev, action];
      try {
        localStorage.setItem(STORAGE_KEYS.SYNC_QUEUE, JSON.stringify(updated));
      } catch (e) {
        console.error('Failed to save action to queue:', e);
      }
      return updated;
    });

    if (navigator.onLine) {
      drainQueue();
    }
  };

  return {
    isOnline,
    isSyncing,
    pendingSyncCount: syncQueue.length,
    queuePatchAction,
    drainQueue,
    getCachedActiveTrip,
    setCachedActiveTrip,
    getCachedItems,
    setCachedItems,
  };
}
