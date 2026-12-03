'use client';

import React from 'react';
import Link from 'next/link';
import {
  Building2,
  FileBadge,
  Globe,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type { CompanyProfile } from '@/lib/types';

interface DashboardCompanyInfoCardProps {
  companyProfile: CompanyProfile | null | undefined;
  canEdit?: boolean;
}

export function formatCompanyLocation(companyProfile: CompanyProfile | null | undefined): string {
  if (!companyProfile) return '';
  const addr = String(companyProfile.address || '').trim();
  const addrLower = addr.toLowerCase();
  const parts: string[] = [];
  if (addr) parts.push(addr);

  const poBox = String(companyProfile.poBox || '').trim();
  if (poBox && !addrLower.includes(poBox.toLowerCase())) {
    parts.push(`P.O. Box ${poBox}`);
  }
  const city = String(companyProfile.city || '').trim();
  if (city && !addrLower.includes(city.toLowerCase())) {
    parts.push(city);
  }
  const country = String(companyProfile.country || '').trim();
  if (country && !addrLower.includes(country.toLowerCase())) {
    parts.push(country);
  }
  return parts.join(', ');
}

export function HeroCompanyIdentity({
  companyProfile,
  compact = false,
}: {
  companyProfile: CompanyProfile | null | undefined;
  compact?: boolean;
}) {
  if (!companyProfile) return null;
  const addressLine = String(companyProfile.about || '').trim() || formatCompanyLocation(companyProfile);

  return (
    <div className={compact ? 'flex items-center gap-2.5 min-w-0' : 'flex items-center gap-3.5 sm:gap-4 min-w-0'}>
      {companyProfile.logoUrl ? (
        <div
          className={
            compact
              ? 'h-11 w-16 rounded-lg bg-white p-1 flex items-center justify-center shrink-0 shadow-sm border border-white/30'
              : 'h-14 w-20 sm:h-16 sm:w-24 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 shadow-sm border border-white/30'
          }
        >
          <img
            src={companyProfile.logoUrl}
            alt={companyProfile.name || 'Company Logo'}
            className="max-h-full max-w-full object-contain"
          />
        </div>
      ) : (
        <div
          className={
            compact
              ? 'h-10 w-10 rounded-lg bg-white text-[#173824] flex items-center justify-center font-black text-base shrink-0 shadow-sm'
              : 'h-14 w-14 rounded-xl bg-white text-[#173824] flex items-center justify-center font-black text-xl shrink-0 shadow-sm'
          }
        >
          {(companyProfile.name || 'C').charAt(0)}
        </div>
      )}

      <div className="min-w-0">
        <h2
          className={
            compact
              ? 'text-sm sm:text-base font-extrabold tracking-tight text-white uppercase leading-tight truncate'
              : 'text-base sm:text-xl font-extrabold tracking-tight text-white uppercase leading-tight truncate'
          }
        >
          {companyProfile.name || 'CREST Solutions'}
        </h2>
        {companyProfile.tagline && (
          <p
            className={
              compact
                ? 'text-[11px] font-semibold text-emerald-200 leading-tight truncate'
                : 'text-xs sm:text-sm font-semibold text-emerald-200 leading-snug'
            }
          >
            {companyProfile.tagline}
          </p>
        )}
        {addressLine && (
          <p
            className={
              compact
                ? 'text-[10px] text-emerald-100/80 leading-tight truncate'
                : 'text-[11px] sm:text-xs text-emerald-100/85 leading-snug'
            }
          >
            {addressLine}
          </p>
        )}
      </div>
    </div>
  );
}

export function DashboardCompanyInfoCard({
  companyProfile,
  canEdit = false,
}: DashboardCompanyInfoCardProps) {
  if (!companyProfile) return null;

  const fullLocation = formatCompanyLocation(companyProfile);

  const websiteHref = companyProfile.website
    ? /^https?:\/\//i.test(companyProfile.website.trim())
      ? companyProfile.website.trim()
      : `https://${companyProfile.website.trim()}`
    : null;

  const hasCompliance = Boolean(
    companyProfile.tradeLicenseNo || companyProfile.trnNumber || companyProfile.mccLicenseNo
  );

  return (
    <Card className="rounded-2xl border border-gray-100 bg-white shadow-xs overflow-hidden">
      <div className="px-4 sm:px-5 py-3 bg-[#fafcfb] border-b border-gray-100 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="p-1.5 rounded-lg bg-emerald-50 text-[#2e5b3e]">
            <Building2 className="h-4 w-4" />
          </span>
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#173824]">
            Company Information
          </span>
        </div>
        {canEdit && (
          <Button asChild variant="ghost" size="sm" className="h-7 text-xs font-bold text-[#2e5b3e]">
            <Link href="/settings/company-profile">
              <Pencil className="h-3 w-3 mr-1" />
              Edit Profile
            </Link>
          </Button>
        )}
      </div>

      <CardContent className="p-4 sm:p-5 space-y-4">
        {/* Identity Row */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          {companyProfile.logoUrl ? (
            <div className="h-14 w-20 rounded-xl border border-gray-100 bg-white p-1.5 flex items-center justify-center shrink-0 shadow-2xs">
              <img
                src={companyProfile.logoUrl}
                alt={companyProfile.name || 'Company Logo'}
                className="max-h-full max-w-full object-contain"
              />
            </div>
          ) : (
            <div className="h-12 w-12 rounded-xl bg-[#2e5b3e] text-white flex items-center justify-center font-black text-lg shrink-0">
              {(companyProfile.name || 'C').charAt(0)}
            </div>
          )}

          <div className="min-w-0 space-y-0.5">
            <h2 className="text-base sm:text-lg font-extrabold text-gray-900 leading-tight">
              {companyProfile.name || 'CREST Solutions'}
            </h2>
            {companyProfile.tagline && (
              <p className="text-xs font-semibold text-[#2e5b3e]">{companyProfile.tagline}</p>
            )}
            {companyProfile.about && (
              <p className="text-xs text-gray-500 line-clamp-2 pt-0.5">{companyProfile.about}</p>
            )}
          </div>
        </div>

        {/* Contact & Location Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {fullLocation && (
            <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50/70 border border-slate-100">
              <MapPin className="h-4 w-4 text-[#2e5b3e] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Address</p>
                <p className="text-xs font-semibold text-gray-800 leading-snug">{fullLocation}</p>
              </div>
            </div>
          )}

          {companyProfile.phone && (
            <a
              href={`tel:${companyProfile.phone}`}
              className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50/70 border border-slate-100 hover:border-emerald-200 transition-colors"
            >
              <Phone className="h-4 w-4 text-[#2e5b3e] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Office Phone</p>
                <p className="text-xs font-semibold text-gray-800 truncate">{companyProfile.phone}</p>
              </div>
            </a>
          )}

          {companyProfile.mobile && (
            <a
              href={`tel:${companyProfile.mobile}`}
              className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50/70 border border-slate-100 hover:border-emerald-200 transition-colors"
            >
              <Smartphone className="h-4 w-4 text-[#2e5b3e] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Mobile / Support</p>
                <p className="text-xs font-semibold text-gray-800 truncate">{companyProfile.mobile}</p>
              </div>
            </a>
          )}

          {companyProfile.email && (
            <a
              href={`mailto:${companyProfile.email}`}
              className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50/70 border border-slate-100 hover:border-emerald-200 transition-colors"
            >
              <Mail className="h-4 w-4 text-[#2e5b3e] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Email</p>
                <p className="text-xs font-semibold text-gray-800 truncate">{companyProfile.email}</p>
              </div>
            </a>
          )}

          {websiteHref && (
            <a
              href={websiteHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50/70 border border-slate-100 hover:border-emerald-200 transition-colors"
            >
              <Globe className="h-4 w-4 text-[#2e5b3e] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Website</p>
                <p className="text-xs font-semibold text-[#2e5b3e] truncate">{companyProfile.website}</p>
              </div>
            </a>
          )}
        </div>

        {/* Compliance & Licensing Badges */}
        {hasCompliance && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
            {companyProfile.tradeLicenseNo && (
              <Badge
                variant="outline"
                className="text-[11px] font-semibold bg-emerald-50/60 text-[#173824] border-emerald-200/80 gap-1.5 py-1"
              >
                <FileBadge className="h-3.5 w-3.5 text-[#2e5b3e]" />
                Trade License: <span className="font-mono font-bold">{companyProfile.tradeLicenseNo}</span>
              </Badge>
            )}
            {companyProfile.trnNumber && (
              <Badge
                variant="outline"
                className="text-[11px] font-semibold bg-slate-50 text-slate-800 border-slate-200 gap-1.5 py-1"
              >
                TRN: <span className="font-mono font-bold">{companyProfile.trnNumber}</span>
              </Badge>
            )}
            {companyProfile.mccLicenseNo && (
              <Badge
                variant="outline"
                className="text-[11px] font-semibold bg-blue-50/70 text-blue-900 border-blue-200 gap-1.5 py-1"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                ADMCC / MCC: <span className="font-mono font-bold">{companyProfile.mccLicenseNo}</span>
              </Badge>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
