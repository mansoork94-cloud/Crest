'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import React, { Suspense, useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import {
  ArrowLeft,
  Printer,
  Wrench,
  Video,
  MapPin,
  FolderKanban,
  LifeBuoy,
  ShieldQuestion,
  ClipboardList,
  ClipboardCheck,
  Moon,
  Clock,
  FileJson,
  Users,
  Briefcase,
  Layers,
  CalendarDays,
  CheckSquare,
  Building2,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useScheduleReportData } from '@/hooks/use-schedule-report-data';
import { format } from 'date-fns';
import { cn, formatTime12h } from '@/lib/utils';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';

function getCategoryStyle(type: string): { bg: string; text: string; border: string } {
  const lower = type.toLowerCase();
  if (lower.includes('project')) return { bg: '#ecfdf5', text: '#166534', border: '#bbf7d0' };
  if (lower.includes('ppm')) return { bg: '#eff6ff', text: '#1d4ed8', border: '#bfdbfe' };
  if (lower.includes('trouble')) return { bg: '#fef2f2', text: '#b91c1c', border: '#fecaca' };
  if (lower.includes('meeting') || lower.includes('appointment'))
    return { bg: '#f5f3ff', text: '#6d28d9', border: '#ddd6fe' };
  if (lower.includes('site visit')) return { bg: '#f0fdfa', text: '#0f766e', border: '#99f6e4' };
  if (lower.includes('inspection')) return { bg: '#fffbeb', text: '#b45309', border: '#fde68a' };
  if (lower.includes('ticket')) return { bg: '#fff1f2', text: '#be123c', border: '#fecdd3' };
  if (lower.includes('office')) return { bg: '#ecfdf5', text: '#047857', border: '#a7f3d0' };
  return { bg: '#f8fafc', text: '#334155', border: '#e2e8f0' };
}

function ScheduleReportContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const date = searchParams.get('date');
  const [viewMode, setViewMode] = useState<'members' | 'category'>('members');
  const sheetRef = useRef<HTMLElement | null>(null);

  // Dynamically compute print zoom so the entire schedule ALWAYS fits on 1 single A4 page
  const applySinglePagePrintScale = useCallback(() => {
    const el = sheetRef.current;
    if (!el) return;
    el.style.setProperty('--print-zoom', '1');
    // A4 portrait printable height with 6mm top/bottom margins: (297 - 12)mm ≈ 1077px at 96dpi
    const maxPrintHeightPx = 1030;
    const contentHeight = el.scrollHeight;
    if (contentHeight > maxPrintHeightPx) {
      const scale = Math.max(0.45, Number((maxPrintHeightPx / contentHeight).toFixed(3)));
      el.style.setProperty('--print-zoom', String(scale));
    } else {
      el.style.setProperty('--print-zoom', '1');
    }
  }, []);

  useEffect(() => {
    const onBeforePrint = () => applySinglePagePrintScale();
    const onAfterPrint = () => {
      sheetRef.current?.style.setProperty('--print-zoom', '1');
    };
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, [applySinglePagePrintScale]);

  const handlePrint = () => {
    applySinglePagePrintScale();
    window.print();
  };

  const {
    isLoading,
    companyProfile,
    activitiesByMember,
    scheduledVisitsForDate,
    scheduledMeetingsForDate,
    scheduledAppointmentsForDate,
    scheduledSiteVisitsForDate,
    scheduledTasksByProject,
    scheduledTicketsForDate,
    scheduledTroubleshootingsForDate,
    scheduledGeneralTasksForDate,
    scheduledInspectionsForDate,
    scheduledOfficeDuty,
    scheduleForDate,
    allUsers,
    approvedLeaveUids,
  } = useScheduleReportData(date, true, true);

  const effectiveOffDayUids = useMemo(() => {
    return Array.from(new Set([...(scheduleForDate?.offDayUids || []), ...(approvedLeaveUids || [])]));
  }, [scheduleForDate, approvedLeaveUids]);

  const dayInLieuUids = useMemo(() => scheduleForDate?.dayInLieuUids || [], [scheduleForDate]);
  const restDaySwapUids = useMemo(() => scheduleForDate?.restDaySwapUids || [], [scheduleForDate]);

  const allOffDutyUids = useMemo(
    () => Array.from(new Set([...effectiveOffDayUids, ...dayInLieuUids, ...restDaySwapUids])),
    [effectiveOffDayUids, dayInLieuUids, restDaySwapUids]
  );

  const resolveUserName = (uid: string) => {
    const u = allUsers?.find((user) => user.uid === uid);
    return u?.displayName || u?.email || uid;
  };

  // Group members who share the exact same schedule itinerary
  const memberGroups = useMemo(() => {
    if (!activitiesByMember || activitiesByMember.length === 0) return [];

    const activeMembers = activitiesByMember.filter((m) => !effectiveOffDayUids.includes(m.userId));
    const groups: Record<
      string,
      {
        members: { userId: string; userName: string; photoURL: string | null }[];
        activities: { type: string; title: string; timeAtSite?: string; note?: string }[];
      }
    > = {};

    activeMembers.forEach((member) => {
      const signature = JSON.stringify(member.activities);
      if (!groups[signature]) {
        groups[signature] = {
          members: [],
          activities: member.activities,
        };
      }
      groups[signature].members.push({
        userId: member.userId,
        userName: member.userName,
        photoURL: member.photoURL,
      });
    });

    return Object.values(groups);
  }, [activitiesByMember, effectiveOffDayUids]);

  const activitiesByCategory = useMemo(() => {
    if (!date) return [];
    const cats: Array<{
      type: string;
      icon: React.ReactElement;
      items: Array<{ title: string; staff: string[]; timeAtSite?: string; note?: string }>;
    }> = [];

    const projectItems = Object.values(scheduledTasksByProject);
    if (projectItems.length > 0) {
      cats.push({
        type: 'Project Work',
        icon: <FolderKanban className="h-4 w-4" />,
        items: projectItems.map((p) => ({
          title: `${p.clientName}: ${p.projectName}${p.siteName ? ` (${p.siteName})` : ''}`,
          staff: p.projectMembers.map((m) => m.displayName) || [],
          timeAtSite: p.timeAtSite,
          note: p.note,
        })),
      });
    }

    if (scheduledVisitsForDate.length > 0) {
      cats.push({
        type: 'PPM Visits',
        icon: <Wrench className="h-4 w-4" />,
        items: scheduledVisitsForDate.map((v) => ({
          title: `${v.clientName}: ${v.title}`,
          staff: v.members?.map((m) => m.displayName) || [],
          timeAtSite: v.timeAtSite,
          note: v.note,
        })),
      });
    }

    if (scheduledTroubleshootingsForDate.length > 0) {
      cats.push({
        type: 'Troubleshooting',
        icon: <ShieldQuestion className="h-4 w-4" />,
        items: scheduledTroubleshootingsForDate.map((s) => {
          const staff = s.members?.map((m) => m.displayName) || [];
          if (s.assistanceName) staff.push(`Assistance: ${s.assistanceName}`);
          return {
            title: `${s.clientName || 'Internal'}: ${s.title}`,
            staff,
            timeAtSite: s.timeAtSite,
            note: s.note,
          };
        }),
      });
    }

    const combinedMeetings = [...scheduledMeetingsForDate, ...(scheduledAppointmentsForDate || [])];
    if (combinedMeetings.length > 0) {
      cats.push({
        type: 'Meetings & Appointments',
        icon: <Video className="h-4 w-4" />,
        items: combinedMeetings.map((m) => ({
          title: `${m.clientName || 'Internal'}: ${m.title}`,
          staff: m.members?.map((mem: any) => mem.displayName) || [],
          timeAtSite: m.timeAtSite,
          note: m.note,
        })),
      });
    }

    if (scheduledSiteVisitsForDate.length > 0) {
      cats.push({
        type: 'Site Visits',
        icon: <MapPin className="h-4 w-4" />,
        items: scheduledSiteVisitsForDate.map((v) => ({
          title: `${v.clientName || 'Internal'}: ${v.title}`,
          staff: v.members?.map((m) => m.displayName) || [],
          timeAtSite: v.timeAtSite,
          note: v.note,
        })),
      });
    }

    if (scheduledGeneralTasksForDate.length > 0) {
      cats.push({
        type: 'General Tasks',
        icon: <ClipboardList className="h-4 w-4" />,
        items: scheduledGeneralTasksForDate.map((t) => ({
          title: t.title,
          staff: t.assignedTo?.map((a) => a.displayName) || [],
          timeAtSite: t.timeAtSite,
          note: t.note,
        })),
      });
    }

    if (scheduledInspectionsForDate.length > 0) {
      cats.push({
        type: 'Inspections',
        icon: <ClipboardCheck className="h-4 w-4" />,
        items: scheduledInspectionsForDate.map((i) => ({
          title: `${i.siteName}: ${i.title}`,
          staff: i.inspectors?.map((ins) => ins.displayName) || [],
          timeAtSite: i.timeAtSite,
          note: i.note,
        })),
      });
    }

    if (scheduledTicketsForDate.length > 0) {
      cats.push({
        type: 'Tickets',
        icon: <LifeBuoy className="h-4 w-4" />,
        items: scheduledTicketsForDate.map((t) => ({
          title: `${t.clientName}: ${t.title}`,
          staff: t.assignedTo?.map((a) => a.displayName) || [],
          timeAtSite: t.timeAtSite,
          note: t.note,
        })),
      });
    }

    if (scheduledOfficeDuty?.members?.length > 0) {
      cats.push({
        type: 'Office Duty',
        icon: <Building2 className="h-4 w-4" />,
        items: [
          {
            title: 'Duty at Office (Head Office)',
            staff: scheduledOfficeDuty.members.map((m) => m.displayName),
            timeAtSite: scheduledOfficeDuty.timeAtSite,
            note: scheduledOfficeDuty.note,
          },
        ],
      });
    }

    return cats;
  }, [
    date,
    scheduledVisitsForDate,
    scheduledMeetingsForDate,
    scheduledAppointmentsForDate,
    scheduledSiteVisitsForDate,
    scheduledTasksByProject,
    scheduledTicketsForDate,
    scheduledTroubleshootingsForDate,
    scheduledGeneralTasksForDate,
    scheduledInspectionsForDate,
    scheduledOfficeDuty,
  ]);

  const deployedStaffCount = useMemo(() => {
    const uids = new Set<string>();
    memberGroups.forEach((g) => g.members.forEach((m) => uids.add(m.userId)));
    return uids.size;
  }, [memberGroups]);

  const totalJobCount = useMemo(
    () => activitiesByCategory.reduce((acc, cat) => acc + cat.items.length, 0),
    [activitiesByCategory]
  );

  const handleExportJSON = () => {
    if (!date) return;
    const data = {
      date,
      memberSchedules: activitiesByMember,
      categorySummary: activitiesByCategory,
      offDuty: {
        offDayOrLeave: effectiveOffDayUids.map(resolveUserName),
        dayInLieu: dayInLieuUids.map(resolveUserName),
        restDaySwap: restDaySwapUids.map(resolveUserName),
        note: scheduleForDate?.offDayNote || '',
      },
      auditTimestamp: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `schedule-export-${date}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading) {
    return (
      <div className="max-w-[210mm] mx-auto p-6 space-y-4">
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-[600px] w-full rounded-xl" />
      </div>
    );
  }

  if (!date) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
          title="Daily Operations Dispatch Sheet"
          subtitle="Select a schedule date to view or print the daily dispatch sheet."
          icon={<Printer className="h-5 w-5" />}
          actions={
            <Button type="button" variant="outline" onClick={() => router.back()} className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border-white/20">
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Back
            </Button>
          }
        />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white max-w-xl mx-auto">
          <CardContent className="p-8 text-center space-y-3">
            <CalendarDays className="h-10 w-10 text-muted-foreground mx-auto" />
            <p className="font-semibold text-gray-800">No schedule date selected.</p>
            <Button variant="outline" onClick={() => router.back()}>
              Go Back
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const parsedDate = new Date(`${date}T00:00:00`);
  const reportDateLong = format(parsedDate, 'EEEE, MMMM dd, yyyy');
  const generatedTimestamp = format(new Date(), 'dd MMM yyyy, hh:mm a');
  const plannerName =
    (scheduleForDate as any)?.createdBy?.displayName ||
    (scheduleForDate as any)?.createdByName ||
    'Operations Planner';
  const hasContent =
    memberGroups.length > 0 ||
    activitiesByCategory.length > 0 ||
    allOffDutyUids.length > 0 ||
    Boolean(scheduleForDate?.offDayNote);

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5 print:max-w-none print:p-0 print:pb-0 print:space-y-0">
      <style type="text/css" media="print">
        {`
          @page {
            size: A4 portrait;
            margin: 6mm;
          }
          html, body {
            background: #ffffff !important;
            color: #0f172a !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          main {
            overflow: visible !important;
            padding: 0 !important;
            background: #ffffff !important;
          }
          .print-sheet {
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            max-width: 100% !important;
            margin: 0 !important;
            zoom: var(--print-zoom, 1);
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          .print-avoid-break {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          thead {
            display: table-header-group;
          }
          tr {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
        `}
      </style>

      {/* Screen-only Action Toolbar */}
      <PageHeroBanner
        title="Daily Operations Dispatch Sheet"
        subtitle={reportDateLong}
        badge={`SCH-${date}`}
        icon={<Printer className="h-5 w-5" />}
        className="max-w-[210mm] mx-auto print:hidden"
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => router.back()}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border-white/20"
            >
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Back
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleExportJSON}
              className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border-white/20 gap-1.5"
            >
              <FileJson className="h-3.5 w-3.5" />
              Export JSON
            </Button>
            <Button
              type="button"
              onClick={handlePrint}
              className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all gap-1.5"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </Button>
          </>
        }
      />

      <div className="max-w-[210mm] mx-auto flex items-center justify-between print:hidden">
        <Tabs value={viewMode} onValueChange={(v: any) => setViewMode(v)}>
          <TabsList className="bg-gray-100/70 p-1 rounded-xl border border-gray-200/50 h-9.5">
            <TabsTrigger value="members" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 transition-all">
              Staff Dispatch Sheet
            </TabsTrigger>
            <TabsTrigger value="category" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3.5 transition-all">
              By Category
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Professional A4 Print Document Sheet */}
      <article ref={sheetRef} className="print-sheet max-w-[210mm] mx-auto bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
        {/* Top Corporate Brand Bar */}
        <div className="h-2 bg-gradient-to-r from-[#173824] via-[#2e5b3e] to-[#52ab76]" />

        {/* Document Letterhead */}
        <header className="px-7 pt-6 pb-5 print:px-2 print:pt-3 print:pb-3 border-b-2 border-[#2e5b3e]/20">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              {companyProfile?.logoUrl ? (
                <div className="h-14 w-20 print:h-12 print:w-16 rounded-lg border border-slate-100 bg-white flex items-center justify-center p-1 shrink-0">
                  <img
                    src={companyProfile.logoUrl}
                    alt={companyProfile.name || 'Company Logo'}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
              ) : (
                <div className="h-12 w-12 rounded-xl bg-[#2e5b3e] text-white flex items-center justify-center font-black text-lg shrink-0">
                  {(companyProfile?.name || 'C').charAt(0)}
                </div>
              )}
              <div className="space-y-0.5">
                <h1 className="text-lg print:text-base font-black tracking-tight text-[#173824] uppercase">
                  {companyProfile?.name || 'CREST SOLUTIONS'}
                </h1>
                {companyProfile?.address && (
                  <p className="text-[11px] print:text-[8.5pt] text-slate-500 leading-snug max-w-sm">
                    {companyProfile.address}
                  </p>
                )}
                <p className="text-[11px] print:text-[8.5pt] text-slate-500">
                  {companyProfile?.phone && <span>Tel: {companyProfile.phone}</span>}
                  {companyProfile?.phone && companyProfile?.email && <span className="mx-1.5 text-slate-300">|</span>}
                  {companyProfile?.email && <span>{companyProfile.email}</span>}
                </p>
              </div>
            </div>

            <div className="text-right shrink-0 space-y-1">
              <div className="inline-block px-2.5 py-0.5 rounded bg-[#2e5b3e] text-white text-[9px] print:text-[7.5pt] font-extrabold tracking-widest uppercase">
                Daily Operations Dispatch
              </div>
              <p className="text-base print:text-sm font-black text-slate-900 leading-tight">
                {reportDateLong}
              </p>
              <div className="text-[10px] print:text-[8pt] text-slate-500 font-medium space-x-2">
                <span className="font-mono font-bold text-slate-700">REF: SCH-{date}</span>
                <span>•</span>
                <span>Planner: {plannerName}</span>
              </div>
            </div>
          </div>

          {/* Compact Executive KPI Strip */}
          <div className="grid grid-cols-4 gap-2.5 mt-4 print:mt-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 print:py-1.5 flex items-center justify-between">
              <div>
                <p className="text-[9px] uppercase font-bold tracking-wider text-slate-500">Staff Deployed</p>
                <p className="text-base print:text-sm font-black text-[#173824]">{deployedStaffCount}</p>
              </div>
              <Users className="h-4 w-4 text-[#2e5b3e]/70" />
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 print:py-1.5 flex items-center justify-between">
              <div>
                <p className="text-[9px] uppercase font-bold tracking-wider text-slate-500">Total Jobs</p>
                <p className="text-base print:text-sm font-black text-slate-900">{totalJobCount}</p>
              </div>
              <Briefcase className="h-4 w-4 text-slate-400" />
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 print:py-1.5 flex items-center justify-between">
              <div>
                <p className="text-[9px] uppercase font-bold tracking-wider text-slate-500">Active Modules</p>
                <p className="text-base print:text-sm font-black text-slate-900">{activitiesByCategory.length}</p>
              </div>
              <Layers className="h-4 w-4 text-slate-400" />
            </div>
            <div className="rounded-lg border border-amber-200/80 bg-amber-50/60 px-3 py-2 print:py-1.5 flex items-center justify-between">
              <div>
                <p className="text-[9px] uppercase font-bold tracking-wider text-amber-800/80">Off / Leave</p>
                <p className="text-base print:text-sm font-black text-amber-900">{allOffDutyUids.length}</p>
              </div>
              <Moon className="h-4 w-4 text-amber-600/70" />
            </div>
          </div>
        </header>

        {/* Main Body */}
        <div className="px-7 py-5 print:px-2 print:py-3 space-y-5 print:space-y-3">
          {!hasContent ? (
            <div className="py-16 text-center border border-dashed border-slate-200 rounded-xl">
              <p className="text-sm font-semibold text-slate-500">
                No field assignments or off-duty entries recorded for {reportDateLong}.
              </p>
            </div>
          ) : (
            <>
              {/* Off-Day / Leave / Lieu / Swap Callout */}
              {(allOffDutyUids.length > 0 || scheduleForDate?.offDayNote) && (
                <section className="print-avoid-break rounded-xl border border-amber-200 bg-amber-50/50 overflow-hidden">
                  <div className="px-3.5 py-2 bg-amber-100/70 border-b border-amber-200 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Moon className="h-3.5 w-3.5 text-amber-800" />
                      <span className="text-[10px] font-black uppercase tracking-wider text-amber-900">
                        Staff Off-Duty / Leave Summary
                      </span>
                    </div>
                    <span className="text-[10px] font-bold text-amber-800">{allOffDutyUids.length} Staff</span>
                  </div>
                  <div className="px-3.5 py-2.5 text-xs print:text-[8.5pt] space-y-1.5">
                    {effectiveOffDayUids.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 items-baseline">
                        <span className="font-bold text-slate-700 min-w-[110px]">Off Day / Leave:</span>
                        <span className="font-semibold text-slate-900">
                          {effectiveOffDayUids.map(resolveUserName).join(', ')}
                        </span>
                      </div>
                    )}
                    {dayInLieuUids.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 items-baseline">
                        <span className="font-bold text-slate-700 min-w-[110px]">Day in Lieu:</span>
                        <span className="font-semibold text-slate-900">
                          {dayInLieuUids.map(resolveUserName).join(', ')}
                        </span>
                      </div>
                    )}
                    {restDaySwapUids.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 items-baseline">
                        <span className="font-bold text-slate-700 min-w-[110px]">Rest Day Swap:</span>
                        <span className="font-semibold text-slate-900">
                          {restDaySwapUids.map(resolveUserName).join(', ')}
                        </span>
                      </div>
                    )}
                    {scheduleForDate?.offDayNote && (
                      <p className="text-[11px] print:text-[8pt] text-amber-900 italic pt-1 border-t border-amber-200/70">
                        <strong className="not-italic">Note:</strong> {scheduleForDate.offDayNote}
                      </p>
                    )}
                  </div>
                </section>
              )}

              {/* VIEW 1: STAFF DISPATCH SHEET */}
              {viewMode === 'members' ? (
                <div className="space-y-4 print:space-y-3">
                  {memberGroups.map((group, groupIdx) => (
                    <section
                      key={groupIdx}
                      className="print-avoid-break rounded-xl border border-slate-200 overflow-hidden bg-white"
                    >
                      {/* Team Header */}
                      <div className="px-4 py-2.5 print:py-2 bg-[#f3f7f4] border-b border-[#d8e6dc] flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="px-2 py-0.5 rounded bg-[#2e5b3e] text-white text-[9px] font-extrabold tracking-wider shrink-0">
                            TEAM {String(groupIdx + 1).padStart(2, '0')}
                          </span>
                          <div className="flex -space-x-2 shrink-0 print:hidden">
                            {group.members.slice(0, 4).map((m, i) => (
                              <Avatar key={i} className="h-7 w-7 border-2 border-white">
                                <AvatarImage src={m.photoURL || undefined} alt={m.userName} className="object-cover" />
                                <AvatarFallback className="text-[9px] font-bold bg-emerald-100 text-[#173824]">
                                  {m.userName.charAt(0)}
                                </AvatarFallback>
                              </Avatar>
                            ))}
                          </div>
                          <h3 className="text-sm print:text-[10pt] font-extrabold text-[#173824] leading-snug">
                            {group.members.map((m) => m.userName).join(' • ')}
                          </h3>
                        </div>
                        <span className="text-[10px] font-bold text-[#2e5b3e] bg-white border border-[#cfe0d4] px-2 py-0.5 rounded-full shrink-0">
                          {group.activities.length} {group.activities.length === 1 ? 'Job' : 'Jobs'}
                        </span>
                      </div>

                      {/* Structured Itinerary Table */}
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[9px] print:text-[7.5pt] font-extrabold uppercase tracking-wider text-slate-500">
                            <th className="py-1.5 pl-4 pr-2 w-8">#</th>
                            <th className="py-1.5 px-2 w-32">Category</th>
                            <th className="py-1.5 px-2">Site / Job &amp; Instructions</th>
                            <th className="py-1.5 pl-2 pr-4 w-28 text-right">Time</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs print:text-[8.5pt]">
                          {group.activities.map((act, idx) => {
                            const cs = getCategoryStyle(act.type);
                            return (
                              <tr key={idx} className="align-top">
                                <td className="py-2 pl-4 pr-2 font-mono text-[10px] text-slate-400 font-bold">
                                  {idx + 1}
                                </td>
                                <td className="py-2 px-2">
                                  <span
                                    style={{
                                      backgroundColor: cs.bg,
                                      color: cs.text,
                                      borderColor: cs.border,
                                    }}
                                    className="inline-block px-2 py-0.5 rounded border text-[9px] print:text-[7pt] font-extrabold uppercase tracking-wide whitespace-nowrap"
                                  >
                                    {act.type}
                                  </span>
                                </td>
                                <td className="py-2 px-2">
                                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                                    <p className="font-bold text-slate-900 leading-snug">{act.title}</p>
                                    {(act as any).leadName && (
                                      <span className="inline-flex items-center gap-1.5 text-[11px] print:text-[8pt] text-[#2e5b3e] font-semibold">
                                        <Avatar className="h-5 w-5 border border-emerald-300 shrink-0">
                                          <AvatarImage src={(act as any).leadPhotoURL || undefined} className="object-cover" />
                                          <AvatarFallback className="text-[9px] font-bold bg-emerald-100 text-[#2e5b3e]">
                                            {String((act as any).leadName).charAt(0).toUpperCase()}
                                          </AvatarFallback>
                                        </Avatar>
                                        <span>Lead: {(act as any).leadName}</span>
                                      </span>
                                    )}
                                  </div>
                                  {act.note && (
                                    <p className="text-[11px] print:text-[8pt] text-rose-700 italic mt-0.5 leading-snug">
                                      Note: {act.note}
                                    </p>
                                  )}
                                </td>
                                <td className="py-2 pl-2 pr-4 text-right whitespace-nowrap">
                                  {act.timeAtSite ? (
                                    <span className="inline-flex items-center gap-1 font-bold text-[#173824] text-[11px] print:text-[8pt]">
                                      <Clock className="h-3 w-3 text-[#2e5b3e]" />
                                      {formatTime12h(act.timeAtSite)}
                                    </span>
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </section>
                  ))}
                </div>
              ) : (
                /* VIEW 2: BY CATEGORY MATRIX */
                <div className="space-y-4 print:space-y-3">
                  {activitiesByCategory.map((catData) => {
                    const cs = getCategoryStyle(catData.type);
                    return (
                      <section
                        key={catData.type}
                        className="print-avoid-break rounded-xl border border-slate-200 overflow-hidden bg-white"
                      >
                        <div
                          style={{ backgroundColor: cs.bg, borderBottomColor: cs.border }}
                          className="px-4 py-2 border-b flex items-center justify-between"
                        >
                          <div className="flex items-center gap-2" style={{ color: cs.text }}>
                            {catData.icon}
                            <h2 className="text-xs print:text-[9pt] font-black uppercase tracking-wider">
                              {catData.type}
                            </h2>
                          </div>
                          <span
                            style={{ color: cs.text, borderColor: cs.border }}
                            className="text-[10px] font-bold bg-white/80 border px-2 py-0.5 rounded-full"
                          >
                            {catData.items.length} {catData.items.length === 1 ? 'Item' : 'Items'}
                          </span>
                        </div>

                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-[9px] print:text-[7.5pt] font-extrabold uppercase tracking-wider text-slate-500">
                              <th className="py-1.5 pl-4 pr-2 w-8">#</th>
                              <th className="py-1.5 px-2">Site / Job Description</th>
                              <th className="py-1.5 px-2 w-56">Assigned Staff</th>
                              <th className="py-1.5 pl-2 pr-4 w-24 text-right">Time</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs print:text-[8.5pt]">
                            {catData.items.map((item, idx) => (
                              <tr key={idx} className="align-top">
                                <td className="py-2 pl-4 pr-2 font-mono text-[10px] text-slate-400 font-bold">
                                  {idx + 1}
                                </td>
                                <td className="py-2 px-2">
                                  <p className="font-bold text-slate-900 leading-snug">{item.title}</p>
                                  {item.note && (
                                    <p className="text-[11px] print:text-[8pt] text-rose-700 italic mt-0.5 leading-snug">
                                      Note: {item.note}
                                    </p>
                                  )}
                                </td>
                                <td className="py-2 px-2 font-semibold text-[#173824]">
                                  {item.staff.length > 0 ? item.staff.join(', ') : <span className="text-slate-400 italic">Unassigned</span>}
                                </td>
                                <td className="py-2 pl-2 pr-4 text-right whitespace-nowrap">
                                  {item.timeAtSite ? (
                                    <span className="font-bold text-[#173824] text-[11px] print:text-[8pt]">
                                      {formatTime12h(item.timeAtSite)}
                                    </span>
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </section>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Clean Document Footer */}
        <footer className="print-avoid-break px-7 py-3 print:px-2 print:py-2 border-t border-slate-200 bg-slate-50/50 print:bg-white">
          <div className="flex items-center justify-between text-[9px] text-slate-400">
            <span className="flex items-center gap-1 font-semibold">
              <CheckSquare className="h-3 w-3 text-[#2e5b3e]" />
              {companyProfile?.name || 'CREST Solutions'} • Official Daily Operations Dispatch
            </span>
            <span>Generated: {generatedTimestamp}</span>
          </div>
        </footer>
      </article>
    </div>
  );
}

export default function ScheduleReportPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[500px] w-full max-w-[210mm] mx-auto" />}>
      <ScheduleReportContent />
    </Suspense>
  );
}
