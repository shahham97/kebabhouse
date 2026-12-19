'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { usePathname, useSearchParams } from 'next/navigation';

function RouteTransitionLoaderInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams?.toString() ?? '';

  const [barVisible, setBarVisible] = useState(false);
  const [overlayVisible, setOverlayVisible] = useState(false);

  const showOverlayTimerRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);
  const currentRouteRef = useRef<string>(`${pathname}?${searchKey}`);

  const clearTimers = () => {
    if (showOverlayTimerRef.current !== null) {
      window.clearTimeout(showOverlayTimerRef.current);
      showOverlayTimerRef.current = null;
    }
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  };

  // Clear loader as soon as navigation completes
  useEffect(() => {
    currentRouteRef.current = `${pathname}?${searchKey}`;
    clearTimers();
    setBarVisible(false);
    setOverlayVisible(false);
  }, [pathname, searchKey]);

  useEffect(() => {
    const startLoading = () => {
      clearTimers();
      setBarVisible(true);
      // Only show full official-logo overlay if navigation takes noticeable time (> 180ms)
      showOverlayTimerRef.current = window.setTimeout(() => {
        setOverlayVisible(true);
      }, 180);
      // Safety auto-dismiss so the loader can never get stuck
      safetyTimerRef.current = window.setTimeout(() => {
        setBarVisible(false);
        setOverlayVisible(false);
      }, 8000);
    };

    const handleClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.hasAttribute('download')) return;
      if (anchor.target && anchor.target !== '_self') return;

      const rawHref = anchor.getAttribute('href');
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
        return;
      }

      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (url.origin !== window.location.origin) return;

      const targetRoute = `${url.pathname}?${url.searchParams.toString()}`;
      if (targetRoute === currentRouteRef.current) return;

      // Ignore hash-only navigation on the same path
      if (url.pathname === window.location.pathname && url.search === window.location.search) {
        return;
      }

      startLoading();
    };

    document.addEventListener('click', handleClick, true);
    return () => {
      document.removeEventListener('click', handleClick, true);
      clearTimers();
    };
  }, []);

  if (!barVisible && !overlayVisible) return null;

  return (
    <>
      {/* Sleek top ember/saffron progress bar */}
      {barVisible && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden bg-cream-deep/60"
        >
          <div className="h-full w-full bg-gradient-to-r from-ember via-saffron to-ember brand-progress-slide" />
        </div>
      )}

      {/* Official Star Kebab House Logo overlay on noticeable route lag */}
      {overlayVisible && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Loading page"
          className="pointer-events-none fixed inset-0 z-[99] flex items-center justify-center bg-cream/65 backdrop-blur-[2px] brand-overlay-in"
        >
          <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-cream shadow-xl ring-1 ring-border-warm">
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full border-[3px] border-transparent border-t-ember border-r-saffron brand-loader-spin"
            />
            <Image
              src="/images/logo-transparent.png"
              alt="Star Kebab House"
              width={72}
              height={47}
              sizes="72px"
              priority
              className="h-11 w-auto object-contain brand-loader-pulse"
            />
          </div>
        </div>
      )}
    </>
  );
}

export function RouteTransitionLoader() {
  return (
    <Suspense fallback={null}>
      <RouteTransitionLoaderInner />
    </Suspense>
  );
}
