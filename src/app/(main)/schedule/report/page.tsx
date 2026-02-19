
'use client';

import { useSearchParams } from 'next/navigation';
import React, { Suspense, useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Printer, Wrench, Video, MapPin, FolderKanban, LifeBuoy, ShieldQuestion, ClipboardList, ClipboardCheck, Users, Moon } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useScheduleReportData } from '@/hooks/use-schedule-report-data';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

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

        // Off Days
        if (scheduleForDate?.offDayUids && scheduleForDate.offDayUids.length > 0) {
            const offStaff = scheduleForDate.offDayUids.map(uid => {
                const u = allUsers?.find(user => user.uid === uid);
                return u?.displayName || u?.email || 'Unknown';
            });
            cats.push({
                type: 'Off Days',
                icon: <Moon className="h-5 w-5" />,
                items: [{
                    title: 'Staff on Leave',
                    staff: offStaff,
                    timeAtSite: ''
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
                    timeAtSite: v.timeAtSite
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
                    timeAtSite: m.timeAtSite
                }))
            });
        }

        if (scheduledSiteVisitsForDate.length > 0) {
            cats.push({
                type: 'Site Visits',
                icon: <MapPin className="h-5 w-5" />,
                items: scheduledSiteVisitsForDate.map(v => ({
                    title: `${v.clientName || 'Internal'}: ${v.title}`,
                    staff: v.members?.map((m: any) => m.displayName) || [],
                    timeAtSite: v.timeAtSite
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
                    timeAtSite: p.timeAtSite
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
                    timeAtSite: t.timeAtSite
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
                        timeAtSite: s.timeAtSite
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
                    timeAtSite: t.timeAtSite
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
                    timeAtSite: i.timeAtSite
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
    const hasContent = activitiesByMember.length > 0;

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
                    @page { size: auto;  margin: 20mm; }
                    body { -webkit-print-color-adjust: exact; }
                    main { overflow: visible !important; }
                    section { break-inside: avoid; }
                `}
                </style>

                <Card className="print:shadow-none print:border-none mb-6">
                    <CardHeader className="p-6 print:p-0">
                         <div className="flex justify-between items-start">
                            <div className="flex items-center gap-4">
                                {companyProfile?.logoUrl && (
                                     <Avatar className="h-20 w-20">
                                        <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name} />
                                        <AvatarFallback>{companyProfile.name.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                )}
                                <div>
                                    <h1 className="font-headline text-lg font-bold">{companyProfile?.name || 'Company Name'}</h1>
                                    <p className="text-sm text-muted-foreground">{companyProfile?.address}</p>
                                    <p className="text-sm text-muted-foreground">
                                        {companyProfile?.phone && <span>Phone: {companyProfile.phone} | </span>}
                                        {companyProfile?.email && <span>Email: {companyProfile.email}</span>}
                                    </p>
                                </div>
                            </div>
                            <div className="text-right">
                                <h2 className="text-md font-bold font-headline">Daily Schedule Report</h2>
                                <p className="text-muted-foreground">Report Date: {reportDate}</p>
                                <p className="text-xs font-medium uppercase tracking-tighter text-primary mt-1">
                                    {viewMode === 'members' ? 'Grouped by Staff' : 'Grouped by Category'}
                                </p>
                            </div>
                        </div>
                    </CardHeader>
                </Card>

                <Card className="print:shadow-none print:border-none">
                     <CardContent className={cn("p-6 print:p-0", !hasContent && "text-center py-12")}>
                        {!hasContent ? (
                            <p className="text-muted-foreground">No activities scheduled for {reportDate}.</p>
                        ) : viewMode === 'members' ? (
                             activitiesByMember.map(memberData => (
                                <section key={memberData.userId} className="mb-8 break-inside-avoid">
                                    <h2 className="text-xl font-bold mb-4 border-b pb-2 flex items-center gap-3">
                                        <Avatar className="h-10 w-10">
                                            <AvatarImage src={memberData.photoURL || undefined} alt={memberData.userName} />
                                            <AvatarFallback>{memberData.userName.charAt(0)}</AvatarFallback>
                                        </Avatar>
                                        {memberData.userName}
                                    </h2>
                                    <div className="space-y-4 pl-4">
                                        {Object.entries(memberData.groupedActivities).map(([type, items]) => (
                                            <div key={type}>
                                                <p className={cn(
                                                    "font-bold text-xs uppercase tracking-widest mb-1",
                                                    type === 'Status' ? "text-destructive" : "text-primary"
                                                )}>{type}</p>
                                                <ul className="space-y-1">
                                                    {items.map((title, index) => (
                                                        <li key={index} className="text-sm flex gap-2">
                                                            <span className="text-muted-foreground">•</span>
                                                            <span className={cn(title === 'OFF DAY' && "font-bold text-destructive")}>{title}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            ))
                        ) : (
                            activitiesByCategory.map(catData => (
                                <section key={catData.type} className="mb-8 break-inside-avoid">
                                    <h2 className="text-xl font-bold mb-4 border-b pb-2 flex items-center gap-3 uppercase tracking-wider text-primary">
                                        {catData.icon}
                                        {catData.type}
                                    </h2>
                                    <div className="space-y-4 pl-4">
                                        {catData.items.map((item: any, idx: number) => (
                                            <div key={idx} className="text-sm">
                                                <p className="font-bold">{item.title} {item.timeAtSite && <span className="text-primary">({item.timeAtSite})</span>}</p>
                                                <p className="text-muted-foreground flex gap-2">
                                                    <span className="font-medium">Staff:</span>
                                                    <span>{item.staff.join(', ') || 'Unassigned'}</span>
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            ))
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
