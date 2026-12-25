'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface AdminSubTabItem {
  key: string;
  label: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  badge?: string | number;
  badgeTone?: 'default' | 'ok' | 'warn';
}

interface AdminSubTabsProps {
  tabs: AdminSubTabItem[];
  activeTab: string;
  onChange: (key: string) => void;
  syncUrl?: boolean;
  ariaLabel?: string;
  itemRole?: 'tab' | 'button';
}

/**
 * Resolves an initial sub-tab key from server-provided `initialTab` or client `?tab=`
 * query param and syncs tab changes via `window.history.replaceState` without full page reload.
 */
export function useAdminTab<T extends string>(
  validKeys: readonly T[],
  defaultTab: T,
  initialTab?: string
): [T, (next: T) => void] {
  const resolveTab = useCallback(
    (candidate?: string): T => {
      if (candidate && (validKeys as readonly string[]).includes(candidate)) {
        return candidate as T;
      }
      return defaultTab;
    },
    [validKeys, defaultTab]
  );

  const [activeTab, setActiveTabState] = useState<T>(() => resolveTab(initialTab));

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const param = new URLSearchParams(window.location.search).get('tab');
    if (param && (validKeys as readonly string[]).includes(param)) {
      setActiveTabState(param as T);
    }
  }, [validKeys]);

  const setActiveTab = useCallback(
    (next: T) => {
      const resolved = resolveTab(next);
      setActiveTabState(resolved);
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (resolved === defaultTab) {
          url.searchParams.delete('tab');
        } else {
          url.searchParams.set('tab', resolved);
        }
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
    },
    [defaultTab, resolveTab]
  );

  return [activeTab, setActiveTab];
}

export function AdminSubTabs({
  tabs,
  activeTab,
  onChange,
  syncUrl = false,
  ariaLabel = 'Section tabs',
  itemRole = 'tab',
}: AdminSubTabsProps) {
  const activeItem = tabs.find((t) => t.key === activeTab);
  const railRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    window.addEventListener('resize', updateScrollState);
    return () => window.removeEventListener('resize', updateScrollState);
  }, [updateScrollState, tabs.length]);

  useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    const activeBtn = el.querySelector<HTMLButtonElement>('[aria-selected="true"], [aria-pressed="true"]');
    if (activeBtn && el.scrollWidth > el.clientWidth) {
      activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }
    updateScrollState();
  }, [activeTab, updateScrollState]);

  const scrollByAmount = (delta: number) => {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleSelect = (key: string) => {
    onChange(key);
    if (syncUrl && typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', key);
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  };

  return (
    <div className="space-y-2 border-b border-border-warm pb-3">
      <div className="relative flex items-center gap-1.5">
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollByAmount(-220)}
            aria-label="Scroll tabs left"
            className="sm:hidden flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border-warm bg-white text-char shadow-xs hover:bg-cream-deep cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}

        <div
          ref={railRef}
          onScroll={updateScrollState}
          role={itemRole === 'tab' ? 'tablist' : undefined}
          aria-label={ariaLabel}
          className="flex min-w-0 flex-1 max-w-full items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible pb-1 sm:pb-0"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            const badgeClasses = isActive
              ? 'bg-cream text-ember'
              : tab.badgeTone === 'ok'
                ? 'bg-herb/15 text-herb'
                : tab.badgeTone === 'warn'
                  ? 'bg-saffron/30 text-char'
                  : 'bg-cream-deep text-smoke';

            return (
              <button
                key={tab.key}
                type="button"
                role={itemRole === 'tab' ? 'tab' : undefined}
                aria-selected={itemRole === 'tab' ? isActive : undefined}
                aria-pressed={itemRole === 'button' ? isActive : undefined}
                onClick={() => handleSelect(tab.key)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer',
                  isActive
                    ? 'bg-ember text-cream shadow-xs'
                    : 'border border-border-warm bg-white text-char hover:bg-cream-deep'
                )}
              >
                {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge !== '' && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none',
                      badgeClasses
                    )}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {canScrollRight && (
          <button
            type="button"
            onClick={() => scrollByAmount(220)}
            aria-label="Scroll tabs right"
            className="sm:hidden flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border-warm bg-white text-char shadow-xs hover:bg-cream-deep cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>
      {activeItem?.description && (
        <p className="text-xs text-smoke">{activeItem.description}</p>
      )}
    </div>
  );
}
