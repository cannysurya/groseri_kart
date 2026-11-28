import React from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';

interface OfflineBannerProps {
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({
  isOnline,
  isSyncing,
  pendingSyncCount,
}) => {
  if (isOnline && !isSyncing && pendingSyncCount === 0) {
    return null;
  }

  if (!isOnline) {
    return (
      <div className="bg-amber-600 text-white px-4 py-2 text-xs md:text-sm font-medium flex items-center justify-between sticky top-0 z-50 shadow-sm animate-fade-in">
        <div className="flex items-center gap-2">
          <WifiOff className="w-4 h-4 animate-pulse text-amber-200" />
          <span>Offline Mode — Changes saved locally</span>
        </div>
        {pendingSyncCount > 0 && (
          <span className="bg-amber-700/80 px-2 py-0.5 rounded-full text-[11px] font-semibold">
            {pendingSyncCount} queued
          </span>
        )}
      </div>
    );
  }

  if (isSyncing || pendingSyncCount > 0) {
    return (
      <div className="bg-blue-600 text-white px-4 py-2 text-xs md:text-sm font-medium flex items-center justify-between sticky top-0 z-50 shadow-sm">
        <div className="flex items-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-blue-200" />
          <span>Syncing changes to store database...</span>
        </div>
        <span className="bg-blue-700/80 px-2 py-0.5 rounded-full text-[11px]">
          {pendingSyncCount} left
        </span>
      </div>
    );
  }

  return null;
};
