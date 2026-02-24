'use client';

import { useSearchParams } from 'next/navigation';
import React, { Suspense, useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Printer, Wrench, Video, MapPin, FolderKanban, LifeBuoy, ShieldQuestion, ClipboardList, ClipboardCheck, Moon } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useScheduleReportData } from '@/hooks/use-schedule-report-data';
import { format } from 'date-fns';
import { cn, formatTime12h } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';

function ScheduleReportContent() {
    const searchParams = useSearchParams();
    const date = searchParams.get('date');
    const [viewMode, setViewMode] = useState<'members' | 'category'>('members');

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
        scheduleForDate,
        allUsers
    } = useScheduleReportData(date, true);

    const activitiesByCategory = useMemo(() => {
        if (!date) return [];
        const cats: any[] = [];

        // Off Day
        if ((scheduleForDate?.offDayUids && scheduleForDate.offDayUids.length > 0) || scheduleForDate?.offDayNote) {
            const offStaff = (scheduleForDate?.offDayUids || []).map(uid => {
                const u = allUsers?.find(user => user.uid === uid);
                return u?.displayName || u?.email || 'Unknown';
            });
            cats.push({
                type: 'Off Day',
                icon: <Moon className="h-5 w-5" />,
                items: [{
                    title: 'Staff on Leave',
                    staff: offStaff,
                    timeAtSite: '',
                    note: scheduleForDate?.offDayNote
                }]
            });
        }

        if (scheduledVisitsForDate.length > 0) {
            cats.push({
                type: 'PPM Visits',
                icon: <Wrench className="h-5 w-5" />,
                items: scheduledVisitsForDate.map(v => ({
                    title: `${v.clientName}: ${v.title}`,
                    staff: v.members?.map(m => m.displayName) || [],
                    timeAtSite: v.timeAtSite,
                    note: v.note
                }))
            });
        }

        const combinedMeetings = [...scheduledMeetingsForDate, ...(scheduledAppointmentsForDate || [])];
        if (combinedMeetings.length > 0) {
            cats.push({
                type: 'Meetings & Appointments',
                icon: <Video className="h-5 w-5" />,
                items: combinedMeetings.map(m => ({
                    title: `${m.clientName || 'Internal'}: ${m.title}`,
                    staff: m.members?.map((mem: any) => mem.displayName) || [],
                    timeAtSite: m.timeAtSite,
                    note: m.note
                }))
            });
        }

        if (scheduledSiteVisitsForDate.length > 0) {
            cats.push({
                type: 'Site Visits',
                icon: <MapPin className="h-5 w-5" />,
                items: scheduledSiteVisitsForDate.map(v => ({
                    title: `${v.clientName || 'Internal'}: ${v.title}`,
                    staff: v.members?.map(m => m.displayName) || [],
                    timeAtSite: v.timeAtSite,
                    note: v.note
                }))
            });
        }

        const projectItems = Object.values(scheduledTasksByProject);
        if (projectItems.length > 0) {
            cats.push({
                type: 'Project Work',
                icon: <FolderKanban className="h-5 w-5" />,
                items: projectItems.map(p => ({
                    title: `${p.clientName}: ${p.projectName}`,
                    staff: p.projectMembers.map(m => m.displayName) || [],
                    timeAtSite: p.timeAtSite,
                    note: p.note
                }))
            });
        }

        if (scheduledTicketsForDate.length > 0) {
            cats.push({
                type: 'Tickets',
                icon: <LifeBuoy className="h-5 w-5" />,
                items: scheduledTicketsForDate.map(t => ({
                    title: `${t.clientName}: ${t.title}`,
                    staff: t.assignedTo?.map(a => a.displayName) || [],
                    timeAtSite: t.timeAtSite,
                    note: t.note
                }))
            });
        }

        if (scheduledTroubleshootingsForDate.length > 0) {
            cats.push({
                type: 'Troubleshooting',
                icon: <ShieldQuestion className="h-5 w-5" />,
                items: scheduledTroubleshootingsForDate.map(s => {
                    const staff = s.members?.map(m => m.displayName) || [];
                    if (s.assistanceName) staff.push(`Assistance: ${s.assistanceName}`);
                    return {
                        title: `${s.clientName || 'Internal'}: ${s.title}`,
                        staff,
                        timeAtSite: s.timeAtSite,
                        note: s.note
                    };
                })
            });
        }

        if (scheduledGeneralTasksForDate.length > 0) {
            cats.push({
                type: 'General Tasks',
                icon: <ClipboardList className="h-5 w-5" />,
                items: scheduledGeneralTasksForDate.map(t => ({
                    title: t.title,
                    staff: t.assignedTo?.map(a => a.displayName) || [],
                    timeAtSite: t.timeAtSite,
                    note: t.note
                }))
            });
        }

        if (scheduledInspectionsForDate.length > 0) {
            cats.push({
                type: 'Inspections',
                icon: <ClipboardCheck className="h-5 w-5" />,
                items: scheduledInspectionsForDate.map(i => ({
                    title: `${i.siteName}: ${i.title}`,
                    staff: i.inspectors?.map(ins => ins.displayName) || [],
                    timeAtSite: i.timeAtSite,
                    note: i.note
                }))
            });
        }

        return cats;
    }, [date, scheduleForDate, allUsers, scheduledVisitsForDate, scheduledMeetingsForDate, scheduledAppointmentsForDate, scheduledSiteVisitsForDate, scheduledTasksByProject, scheduledTicketsForDate, scheduledTroubleshootingsForDate, scheduledGeneralTasksForDate, scheduledInspectionsForDate]);

    if (isLoading) {
        return <Skeleton className="h-[500px] w-full" />;
    }

    if (!date) {
        return (
            <Card>
                <CardContent className="p-6">
                    <p>No date selected. Please go back and select a date to generate a report.</p>
                </CardContent>
            </Card>
        );
    }
    
    const reportDate = format(new Date(date), 'PPP');
    const hasContent = activitiesByMember.length > 0 || (scheduleForDate?.offDayUids && scheduleForDate.offDayUids.length > 0) || scheduleForDate?.offDayNote;

    return (
        <>
            <div className="flex justify-between items-center mb-6 print:hidden">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" asChild>
                        <Link href={`/schedule/new?date=${date}`}>
                            <ArrowLeft className="mr-2 h-4 w-4" />
                            Back to Editor
                        </Link>
                    </Button>
                    <Tabs value={viewMode} onValueChange={(v: any) => setViewMode(v)}>
                        <TabsList>
                            <TabsTrigger value="members">By Members</TabsTrigger>
                            <TabsTrigger value="category">By Category</TabsTrigger>
                        </TabsList>
                    </Tabs>
                </div>
                <Button onClick={() => window.print()}>
                    <Printer className="mr-2 h-4 w-4" />
                    Print Report
                </Button>
            </div>
            <div className="bg-background text-foreground max-w-4xl mx-auto print:p-0">
                <style type="text/css" media="print">
                {`
                    @page { size: auto; margin: 10mm; }
                    body { -webkit-print-color-adjust: exact; font-size: 9pt; line-height: 1.2; }
                    main { overflow: visible !important; padding: 0 !important; }
                    .print\:p-0 { padding: 0 !important; }
                    .print\:p-2 { padding: 8px !important; }
                    .print\:p-4 { padding: 16px !important; }
                    .print\:m-0 { margin: 0 !important; }
                    .print\:mb-2 { margin-bottom: 8px !important; }
                    .print\:mb-4 { margin-bottom: 16px !important; }
                    .print\:text-sm { font-size: 8pt !important; }
                    .print\:text-base { font-size: 9pt !important; }
                    .print\:text-lg { font-size: 10pt !important; }
                    .print\:text-xl { font-size: 12pt !important; }
                    .print\:shadow-none { box-shadow: none !important; }
                    .print\:border-none { border: none !important; }
                    .print\:border { border: 1px solid #eee !important; }
                    section { break-inside: auto; margin-bottom: 15px !important; }
                    .card { border: 1px solid #eee !important; margin-bottom: 10px !important; }
                    .avatar { width: 32px !important; height: 32px !important; }
                    .space-y-8 > * + * { margin-top: 15px !important; }
                    .space-y-10 > * + * { margin-top: 15px !important; }
                `}
                </style>

                <Card className="print:shadow-none print:border-none mb-6 print:mb-2">
                    <CardHeader className="p-6 print:p-2">
                         <div className="flex justify-between items-start">
                            <div className="flex items-center gap-4">
                                {companyProfile?.logoUrl && (
                                     <Avatar className="h-24 w-24 print:h-12 print:w-12">
                                        <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name} />
                                        <AvatarFallback>{companyProfile.name.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                )}
                                <div>
                                    <h1 className="font-headline text-xl print:text-lg font-bold">{companyProfile?.name || 'Company Name'}</h1>
                                    <p className="text-sm print:text-xs text-muted-foreground">{companyProfile?.address}</p>
                                    <p className="text-sm print:text-xs text-muted-foreground">
                                        {companyProfile?.phone && <span>Phone: {companyProfile.phone} | </span>}
                                        {companyProfile?.email && <span>Email: {companyProfile.email}</span>}
                                    </p>
                                </div>
                            </div>
                            <div className="text-right">
                                <h2 className="text-lg print:text-base font-bold font-headline">Daily Schedule Report</h2>
                                <p className="text-base print:text-sm text-muted-foreground">{reportDate}</p>
                                <p className="text-xs font-medium uppercase tracking-tighter text-primary mt-1 print:hidden">
                                    {viewMode === 'members' ? 'Grouped by Staff' : 'Grouped by Category'}
                                </p>
                            </div>
                        </div>
                    </CardHeader>
                </Card>

                <Card className="print:shadow-none print:border-none">
                     <CardContent className={cn("p-6 print:p-0", !hasContent && "text-center py-12")}>
                        {!hasContent ? (
                            <p className="text-muted-foreground text-base">No activities scheduled for {reportDate}.</p>
                        ) : viewMode === 'members' ? (
                            <div className="space-y-8 print:space-y-4">
                                {/* Off Day Section */}
                                {((scheduleForDate?.offDayUids && scheduleForDate.offDayUids.length > 0) || scheduleForDate?.offDayNote) && (
                                    <div className="mb-8 print:mb-4 p-6 print:p-3 border rounded-md bg-primary/5 border-primary/20 break-inside-avoid">
                                        <div className="flex items-center gap-2 mb-2 print:mb-1">
                                            <Moon className="h-5 w-5 print:h-4 print:w-4 text-primary" />
                                            <span className="text-sm print:text-[8pt] font-black uppercase tracking-[0.2em] text-primary">Staff on Off Day</span>
                                        </div>
                                        <p className="text-lg print:text-base font-medium text-primary">
                                            {scheduleForDate?.offDayUids && scheduleForDate.offDayUids.length > 0 ? scheduleForDate.offDayUids.map((uid, index) => {
                                                const user = allUsers?.find(u => u.uid === uid);
                                                if (!user) return null;
                                                return (
                                                    <span key={uid}>
                                                        {user.displayName || user.email}
                                                        {index < (scheduleForDate.offDayUids?.length || 0) - 1 ? ', ' : ''}
                                                    </span>
                                                );
                                            }) : <span className="italic">N/A</span>}
                                        </p>
                                        {scheduleForDate?.offDayNote && (
                                            <p className="text-sm print:text-xs text-destructive italic mt-3 print:mt-1 font-medium border-t border-primary/10 pt-2 print:pt-1">
                                                Note: {scheduleForDate.offDayNote}
                                            </p>
                                        )}
                                    </div>
                                )}

                                {/* Working Members with assignments */}
                                {activitiesByMember
                                    .filter(m => !scheduleForDate?.offDayUids?.includes(m.userId))
                                    .map(memberData => (
                                    <section key={memberData.userId} className="break-inside-avoid p-8 print:p-3 border rounded-lg bg-card shadow-sm print:shadow-none print:mb-2">
                                        <h2 className="text-2xl print:text-base font-bold mb-8 print:mb-3 border-b pb-4 print:pb-1 flex items-center gap-5 print:gap-3">
                                            <Avatar className="h-16 w-16 print:h-8 print:w-8 border-2 border-primary/20 shadow-sm print:shadow-none">
                                                <AvatarImage src={memberData.photoURL || undefined} alt={memberData.userName} />
                                                <AvatarFallback className="bg-primary/10 text-primary text-xl print:text-xs">{memberData.userName.charAt(0)}</AvatarFallback>
                                            </Avatar>
                                            <div>
                                                <span className="text-primary">{memberData.userName}</span>
                                                <p className="text-sm print:text-[7pt] text-muted-foreground font-normal mt-1 print:mt-0 uppercase tracking-tighter">Daily Assignments</p>
                                            </div>
                                        </h2>
                                        <div className="grid gap-8 print:gap-3">
                                            {Object.entries(memberData.groupedActivities).map(([type, items]) => (
                                                <div key={type} className="space-y-3 print:space-y-1">
                                                    <p className="font-black text-xs print:text-[7pt] uppercase tracking-[0.2em] text-primary/70">{type}</p>
                                                    <ul className="space-y-3 print:space-y-1">
                                                        {items.map((item, index) => (
                                                            <li key={index} className="text-base print:text-sm flex gap-4 print:gap-2 leading-relaxed">
                                                                <span className="text-primary mt-1.5 print:mt-1 font-bold">•</span>
                                                                <div className="flex flex-col">
                                                                    <span className="text-foreground/90 font-medium">{item.title}</span>
                                                                    {item.timeAtSite && <span className="text-primary text-sm print:text-xs font-bold">Time at Site: {formatTime12h(item.timeAtSite)}</span>}
                                                                    {item.note && <span className="text-destructive text-sm print:text-xs italic font-medium">Note: {item.note}</span>}
                                                                </div>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            ))}
                                        </div>
                                    </section>
                                ))}
                            </div>
                        ) : (
                            <div className="space-y-10 print:space-y-4">
                                {activitiesByCategory.map(catData => (
                                    <section key={catData.type} className={cn("break-inside-avoid print:mb-2", catData.type === 'Off Day' ? "p-6 print:p-3 border rounded-md bg-primary/5 border-primary/20 shadow-sm print:shadow-none" : "mb-10")}>
                                        <h2 className={cn(
                                            "flex items-center gap-4 uppercase tracking-wider",
                                            catData.type === 'Off Day' 
                                                ? "text-sm print:text-[8pt] font-black text-primary mb-3 print:mb-1" 
                                                : "text-2xl print:text-base font-bold text-primary mb-6 print:mb-2 border-b pb-3 print:pb-1"
                                        )}>
                                            {React.cloneElement(catData.icon as React.ReactElement, { className: "h-5 w-5 print:h-4 print:w-4" })}
                                            {catData.type}
                                        </h2>
                                        <div className={cn("space-y-6 print:space-y-2", catData.type !== 'Off Day' && "pl-6 print:pl-2")}>
                                            {catData.items.map((item: any, idx: number) => (
                                                <div key={idx} className="text-base print:text-sm">
                                                    {catData.type === 'Off Day' ? (
                                                        <div className="space-y-3 print:space-y-1">
                                                            <p className="font-medium text-primary text-lg print:text-base">{item.staff.length > 0 ? item.staff.join(', ') : <span className="italic">N/A</span>}</p>
                                                            {item.note && <p className="text-sm print:text-xs text-destructive italic font-medium border-t border-primary/10 pt-2 print:pt-1">Note: {item.note}</p>}
                                                        </div>
                                                    ) : (
                                                        <>
                                                            <p className="font-bold text-lg print:text-base">{item.title}</p>
                                                            {item.timeAtSite && <p className="text-primary text-sm print:text-xs font-bold mt-1">Time at Site: {formatTime12h(item.timeAtSite)}</p>}
                                                            {item.note && <p className="text-sm print:text-xs text-destructive italic mt-1 bg-destructive/5 p-2 print:p-1 rounded font-medium border border-destructive/10">Note: {item.note}</p>}
                                                            <div className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-2 mt-2 print:mt-1">
                                                                <span className="font-medium text-foreground/70 print:text-xs">Staff:</span>
                                                                {item.staff.length > 0 ? (
                                                                    item.staff.map((s: string, i: number) => (
                                                                        <span key={i} className="bg-primary/10 text-primary px-3 py-1 print:px-2 print:py-0.5 rounded text-sm print:text-[8pt] font-bold">
                                                                            {s}{i < item.staff.length - 1 ? ',' : ''}
                                                                        </span>
                                                                    ))
                                                                ) : <span className="italic text-sm print:text-xs">Unassigned</span>}
                                                            </div>
                                                        </>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </section>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </>
    );
}

export default function ScheduleReportPage() {
    return (
        <Suspense fallback={<Skeleton className="h-screen w-full" />}>
            <ScheduleReportContent />
        </Suspense>
    );
}
