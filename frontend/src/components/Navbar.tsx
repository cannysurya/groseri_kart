import React from 'react';
import { ClipboardCheck, ShoppingBag, Layers, Camera, TrendingUp } from 'lucide-react';

export type TabType = 'audit' | 'shop' | 'scan' | 'insights' | 'catalog';

interface NavbarProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
  shopBadgeCount?: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onTabChange,
  shopBadgeCount = 0,
}) => {
  const tabs: { id: TabType; label: string; icon: React.FC<{ className?: string }>; badge?: number }[] = [
    {
      id: 'audit',
      label: 'Audit',
      icon: ClipboardCheck,
    },
    {
      id: 'shop',
      label: 'Shop',
      icon: ShoppingBag,
      badge: shopBadgeCount,
    },
    {
      id: 'scan',
      label: 'Scan',
      icon: Camera,
    },
    {
      id: 'insights',
      label: 'Insights',
      icon: TrendingUp,
    },
    {
      id: 'catalog',
      label: 'Catalog',
      icon: Layers,
    },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-lg pb-safe">
      <div className="max-w-md mx-auto flex items-center justify-around h-16 px-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={`relative flex flex-col items-center justify-center w-full h-full transition-all duration-200 ${
                isActive
                  ? 'text-emerald-700 font-semibold scale-105'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 sm:w-6 sm:h-6 transition-transform ${isActive ? 'stroke-[2.5px]' : 'stroke-2'}`} />
                {Boolean(tab.badge && tab.badge > 0) && (
                  <span className="absolute -top-1.5 -right-2.5 bg-emerald-600 text-white text-[10px] font-black w-4 h-4 rounded-full flex items-center justify-center border-2 border-white shadow-xs">
                    {tab.badge}
                  </span>
                )}
              </div>
              <span className={`text-[10px] sm:text-[11px] mt-1 whitespace-nowrap ${isActive ? 'font-bold text-emerald-800' : 'font-medium'}`}>
                {tab.label}
              </span>
              {isActive && (
                <span className="absolute top-0 w-8 h-1 bg-emerald-600 rounded-b-full" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
