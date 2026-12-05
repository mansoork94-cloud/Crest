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

interface MatrixKpiCardProps {
  label: string;
  value: string | number;
  icon?: React.ReactNode;
  valueClassName?: string;
  iconBgClassName?: string;
  cardClassName?: string;
}

/**
 * Unified KPI summary card matching the Troubleshooting Matrix stat strip.
 */
export function MatrixKpiCard({
  label,
  value,
  icon,
  valueClassName,
  iconBgClassName,
  cardClassName,
}: MatrixKpiCardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white p-3.5 flex items-center justify-between gap-3',
        cardClassName
      )}
    >
      <div className="space-y-0.5 min-w-0">
        <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider truncate">
          {label}
        </p>
        <p className={cn('text-xl font-bold text-gray-900 truncate', valueClassName)}>{value}</p>
      </div>
      {icon && (
        <div className={cn('p-2.5 rounded-xl bg-[#edf6f0] text-[#2e5b3e] shrink-0', iconBgClassName)}>
          {icon}
        </div>
      )}
    </div>
  );
}

export function MatrixKpiGrid({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3', className)}>
      {children}
    </div>
  );
}
