'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface PageHeroBannerProps {
  title: string;
  subtitle?: string;
  badge?: string | number | null;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  secondaryActions?: React.ReactNode;
  className?: string;
}

/**
 * Unified CREST executive forest-green hero header banner
 * matching the Daily Schedule & Dispatch design language.
 */
export function PageHeroBanner({
  title,
  subtitle,
  badge,
  icon,
  actions,
  secondaryActions,
  className,
}: PageHeroBannerProps) {
  return (
    <div
      className={cn(
        'rounded-2xl bg-gradient-to-r from-[#1d442d] via-[#275439] to-[#2e5b3e] text-white p-5 sm:p-6 shadow-md print:hidden',
        className
      )}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            {icon && (
              <span className="p-2 rounded-xl bg-white/15 border border-white/15 text-emerald-100 shrink-0">
                {icon}
              </span>
            )}
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              {title}
            </h1>
            {badge !== undefined && badge !== null && badge !== '' && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/15 border border-white/20 text-emerald-50">
                {badge}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-xs sm:text-sm text-emerald-100/90 mt-1.5 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {actions}
          </div>
        )}
      </div>

      {secondaryActions && (
        <div className="mt-4 pt-3.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2">
          {secondaryActions}
        </div>
      )}
    </div>
  );
}
