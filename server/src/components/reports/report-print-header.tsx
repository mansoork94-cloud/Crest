'use client';

import { doc } from 'firebase/firestore';
import { useDoc, useFirestore, useMemoFirebase } from '@/firebase';
import type { CompanyProfile } from '@/lib/types';

export function ReportPrintHeader({
  title,
  subtitle,
  dateRangeLabel,
  generatedBy,
}: {
  title: string;
  subtitle?: string;
  dateRangeLabel: string;
  generatedBy?: string;
}) {
  const firestore = useFirestore();
  const profileRef = useMemoFirebase(
    () => (firestore ? doc(firestore, 'companyProfile', 'main') : null),
    [firestore]
  );
  const { data: company } = useDoc<CompanyProfile>(profileRef);

  const generatedAt = new Date().toLocaleString();

  return (
    <div className="hidden print:block border-b-2 border-[#2e5b3e] pb-4 mb-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          {company?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={company.logoUrl}
              alt={company.name || 'CREST'}
              className="h-14 w-14 object-contain rounded-lg border border-gray-200 p-1"
            />
          ) : (
            <div className="h-12 w-12 rounded-lg bg-[#2e5b3e] text-white flex items-center justify-center font-black text-xl">
              C
            </div>
          )}
          <div>
            <h1 className="text-xl font-black text-[#1e3f2a] leading-tight">
              {company?.name || 'CREST Solutions'}
            </h1>
            {company?.tagline && (
              <p className="text-[11px] text-gray-600">{company.tagline}</p>
            )}
            <p className="text-[10px] text-gray-500 mt-0.5">
              {[company?.address, company?.city, company?.country].filter(Boolean).join(', ')}
              {company?.phone ? ` • Tel: ${company.phone}` : ''}
              {company?.email ? ` • ${company.email}` : ''}
            </p>
          </div>
        </div>

        <div className="text-right">
          <p className="text-sm font-extrabold uppercase tracking-wide text-[#2e5b3e]">
            {title}
          </p>
          {subtitle && <p className="text-[11px] text-gray-600">{subtitle}</p>}
          <p className="text-[10px] text-gray-500 mt-1">
            Period: <span className="font-semibold text-gray-800">{dateRangeLabel}</span>
          </p>
          <p className="text-[10px] text-gray-500">
            Generated: {generatedAt}
            {generatedBy ? ` by ${generatedBy}` : ''}
          </p>
        </div>
      </div>
    </div>
  );
}
