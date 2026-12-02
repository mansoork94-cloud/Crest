'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import React, { Suspense, useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Printer, Wrench, Video, MapPin, FolderKanban, LifeBuoy, ShieldQuestion, ClipboardList, ClipboardCheck, Moon, Clock, FileJson } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useScheduleReportData } from '@/hooks/use-schedule-report-data';
import { format } from 'date-fns';
import { cn, formatTime12h } from '@/lib/utils';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';

function ScheduleReportContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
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
        allUsers,
        approvedLeaveUids,
    } = useScheduleReportData(date, true, true);

    const effectiveOffDayUids = useMemo(() => {
        return Array.from(new Set([...(scheduleForDate?.offDayUids || []), ...(approvedLeaveUids || [])]));
    }, [scheduleForDate, approvedLeaveUids]);

    // Logic to group members by identical schedules
    const memberGroups = useMemo(() => {
        if (!activitiesByMember || activitiesByMember.length === 0) return [];

        const activeMembers = activitiesByMember.filter(m => !effectiveOffDayUids.includes(m.userId));
        
        const groups: Record<string, { 
            members: {userName: string, photoURL: string | null}[], 
            activities: { type: string, title: string, timeAtSite?: string, note?: string }[] 
        }> = {};

        activeMembers.forEach(member => {
            // Create a stable signature for the member's schedule
            const signature = JSON.stringify(member.activities);
            
            if (!groups[signature]) {
                groups[signature] = {
                    members: [],
                    activities: member.activities
                };
            }
            groups[signature].members.push({ userName: member.userName, photoURL: member.photoURL });
        });

        return Object.values(groups);
    }, [activitiesByMember, effectiveOffDayUids]);

    const activitiesByCategory = useMemo(() => {
        if (!date) return [];
        const cats: any[] = [];

        // Off Day / Approved Leave
        if (effectiveOffDayUids.length > 0 || scheduleForDate?.offDayNote) {
            const offStaff = effectiveOffDayUids.map(uid => {
                const u = allUsers?.find(user => user.uid === uid);
                return u?.displayName || u?.email || 'Unknown';
            });
            cats.push({
                type: 'Off Day / Leave',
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
    }, [date, scheduleForDate, effectiveOffDayUids, allUsers, scheduledVisitsForDate, scheduledMeetingsForDate, scheduledAppointmentsForDate, scheduledSiteVisitsForDate, scheduledTasksByProject, scheduledTicketsForDate, scheduledTroubleshootingsForDate, scheduledGeneralTasksForDate, scheduledInspectionsForDate]);

    // Calculate total activity count to decide scaling
    const totalActivities = useMemo(() => {
        if (viewMode === 'members') {
            return memberGroups.reduce((acc, group) => {
                return acc + group.activities.length;
            }, 0);
        } else {
            return activitiesByCategory.reduce((acc, cat) => acc + cat.items.length, 0);
        }
    }, [viewMode, memberGroups, activitiesByCategory]);

    const scaleClass = useMemo(() => {
        if (totalActivities > 20) return 'print-scale-tight';
        if (totalActivities > 10) return 'print-scale-compact';
        return 'print-scale-normal';
    }, [totalActivities]);

    const handleExportJSON = () => {
        if (!date) return;
        const data = {
            date,
            memberSchedules: activitiesByMember,
            categorySummary: activitiesByCategory,
            auditTimestamp: new Date().toISOString()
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
    const hasContent = memberGroups.length > 0 || effectiveOffDayUids.length > 0 || scheduleForDate?.offDayNote;

    return (
        <div className={cn("report-wrapper", scaleClass)}>
            <div className="flex justify-between items-center mb-6 print:hidden">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" onClick={() => router.back()}>
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back
                    </Button>
                    <Tabs value={viewMode} onValueChange={(v: any) => setViewMode(v)}>
                        <TabsList>
                            <TabsTrigger value="members">Staff Timeline</TabsTrigger>
                            <TabsTrigger value="category">By Category</TabsTrigger>
                        </TabsList>
                    </Tabs>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" onClick={handleExportJSON} className="gap-2">
                        <FileJson className="h-4 w-4" /> Export JSON
                    </Button>
                    <Button onClick={() => window.print()} className="gap-2">
                        <Printer className="mr-2 h-4 w-4" />
                        Print Report
                    </Button>
                </div>
            </div>
            <div className="bg-background text-foreground max-w-4xl mx-auto print:p-0">
                <style type="text/css" media="print">
                {`
                    @page { size: portrait; margin: 5mm; }
                    body { -webkit-print-color-adjust: exact; background: #fff !important; font-family: sans-serif; }
                    .no-print { display: none !important; }
                    main { overflow: visible !important; padding: 0 !important; }
                    section { break-inside: avoid; margin-bottom: 2px !important; }
                    
                    /* Dynamic Scaling Variables */
                    .print-scale-normal { --base-pt: 9.5pt; --header-pt: 11pt; --p-gap: 6px; --m-gap: 8px; }
                    .print-scale-compact { --base-pt: 8.5pt; --header-pt: 10pt; --p-gap: 4px; --m-gap: 4px; }
                    .print-scale-tight { --base-pt: 7.5pt; --header-pt: 9pt; --p-gap: 2px; --m-gap: 2px; }

                    .report-wrapper { font-size: var(--base-pt) !important; }
                    .font-headline { font-size: var(--header-pt) !important; color: #000 !important; }
                    .card { border: 1px solid #eee !important; border-radius: 4px !important; padding: var(--p-gap) !important; margin-bottom: var(--m-gap) !important; }
                    .print-group-header { border-bottom: 1px solid #eee !important; padding-bottom: 2px !important; margin-bottom: var(--p-gap) !important; }
                    
                    .print-compact-p { padding: var(--p-gap) !important; }
                    .print\:shadow-none { box-shadow: none !important; }
                    .print\:border-none { border: none !important; }
                    .text-primary { color: hsl(var(--primary)) !important; }
                    .text-destructive { color: hsl(var(--destructive)) !important; }
                `}
                </style>

                <Card className="print:shadow-none print:border-none mb-6 print:mb-2">
                    <CardHeader className="p-6 print:p-2">
                         <div className="flex justify-between items-start">
                            <div className="flex items-center gap-4">
                                {companyProfile?.logoUrl && (
                                     <Avatar className="h-20 w-24 print:h-10 print:w-12">
                                        <AvatarImage src={companyProfile.logoUrl} alt={companyProfile.name} className="object-contain" />
                                        <AvatarFallback>{companyProfile.name.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                )}
                                <div>
                                    <h1 className="font-headline text-xl font-bold">{companyProfile?.name || 'Company Name'}</h1>
                                    <p className="text-sm print:text-[7pt] text-muted-foreground">{companyProfile?.address}</p>
                                    <p className="text-sm print:text-[7pt] text-muted-foreground">
                                        {companyProfile?.phone && <span>Phone: {companyProfile.phone} | </span>}
                                        {companyProfile?.email && <span>Email: {companyProfile.email}</span>}
                                    </p>
                                </div>
                            </div>
                            <div className="text-right">
                                <h2 className="text-lg font-bold font-headline">Operational Schedule</h2>
                                <p className="text-base print:text-[9pt] text-muted-foreground">{reportDate}</p>
                            </div>
                        </div>
                    </CardHeader>
                </Card>

                <Card className="print:shadow-none print:border-none">
                     <CardContent className={cn("p-6 print:p-0", !hasContent && "text-center py-12")}>
                        {!hasContent ? (
                            <p className="text-muted-foreground text-base">No activities scheduled for {reportDate}.</p>
                        ) : viewMode === 'members' ? (
                            <div className="space-y-6 print:space-y-1">
                                {/* Off Day / Leave Section */}
                                {(effectiveOffDayUids.length > 0 || scheduleForDate?.offDayNote) && (
                                    <div className="mb-6 print:mb-1 p-4 print:p-2 border rounded-md bg-muted/30 border-muted-foreground/10 break-inside-avoid">
                                        <div className="flex items-center gap-2 mb-1">
                                            <Moon className="h-4 w-4 text-foreground print:h-3 print:w-3" />
                                            <span className="text-xs print:text-[7pt] font-black uppercase tracking-wider">Off-Day / Leave Staff</span>
                                        </div>
                                        <p className="text-base print:text-[8pt] font-medium text-primary">
                                            {effectiveOffDayUids.length > 0 ? effectiveOffDayUids.map((uid, index) => {
                                                const user = allUsers?.find(u => u.uid === uid);
                                                if (!user) return null;
                                                return (
                                                    <span key={uid} className="mx-0.5">
                                                        {user.displayName || user.email}
                                                        {index < effectiveOffDayUids.length - 1 ? ', ' : ''}
                                                    </span>
                                                );
                                            }) : <span className="italic text-muted-foreground">N/A</span>}
                                        </p>
                                        {scheduleForDate?.offDayNote && (
                                            <p className="text-sm print:text-[7pt] text-destructive italic mt-1 font-medium border-t border-muted-foreground/10 pt-1">
                                                Note: {scheduleForDate.offDayNote}
                                            </p>
                                        )}
                                    </div>
                                )}

                                {/* Grouped Members Timeline */}
                                <div className="grid gap-6 print:gap-1">
                                    {memberGroups.map((group, groupIdx) => (
                                        <section key={groupIdx} className="p-6 print:p-2 border rounded-lg bg-card shadow-sm print:shadow-none print:border print:mb-0">
                                            <div className="flex items-center gap-4 mb-4 print:mb-1 print-group-header">
                                                <div className="flex -space-x-3 print:-space-x-2">
                                                    {group.members.slice(0, 5).map((m, i) => (
                                                        <Avatar key={i} className="h-12 w-12 print:h-6 print:w-6 border-2 border-background shadow-sm">
                                                            <AvatarImage src={m.photoURL || undefined} alt={m.userName} className="object-cover" />
                                                            <AvatarFallback className="text-[10px]">{m.userName.charAt(0)}</AvatarFallback>
                                                        </Avatar>
                                                    ))}
                                                </div>
                                                <div className="flex-1">
                                                    <h3 className="text-lg print:text-[9pt] font-bold leading-tight text-primary">
                                                        {group.members.map((m, idx) => (
                                                            <span key={idx} className="mx-0.5 text-primary">{m.userName}{idx < group.members.length - 1 ? ', ' : ''}</span>
                                                        ))}
                                                    </h3>
                                                    <p className="text-xs print:text-[6pt] text-muted-foreground uppercase tracking-tight">Timeline Itinerary</p>
                                                </div>
                                            </div>
                                            <div className="relative pl-6 print:pl-4 border-l-2 border-primary/20 space-y-6 print:space-y-1 mt-2">
                                                {group.activities.map((activity, index) => (
                                                    <div key={index} className="relative">
                                                        <div className="absolute -left-[31px] print:-left-[21px] top-1 h-4 w-4 print:h-2 print:w-2 rounded-full border-2 border-primary bg-background shadow-sm" />
                                                        <div className="flex flex-col">
                                                            <div className="flex items-center justify-between mb-1 print:mb-0">
                                                                <Badge variant="outline" className="text-[9px] print:text-[6pt] h-4 print:h-3 uppercase font-black bg-primary/5 text-primary border-primary/10">
                                                                    {activity.type}
                                                                </Badge>
                                                                {activity.timeAtSite && (
                                                                    <span className="text-xs print:text-[7pt] font-bold text-destructive flex items-center gap-1">
                                                                        <Clock className="h-3 w-3 print:h-2 print:w-2" />
                                                                        {formatTime12h(activity.timeAtSite)}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="font-bold text-base print:text-[8pt] text-foreground/90">{activity.title}</p>
                                                            {activity.note && (
                                                                <p className="text-xs print:text-[7pt] text-destructive italic font-medium mt-0.5 leading-tight">
                                                                    Note: {activity.note}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </section>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-8 print:space-y-1">
                                {activitiesByCategory.map(catData => (
                                    <section key={catData.type} className={cn("break-inside-avoid print:mb-1", catData.type === 'Off Day' ? "p-4 print:p-2 border rounded-md bg-muted/30 border-muted-foreground/10 shadow-sm print:shadow-none" : "mb-6")}>
                                        <h2 className={cn(
                                            "flex items-center gap-3 uppercase tracking-wider text-foreground",
                                            catData.type === 'Off Day' 
                                                ? "text-xs print:text-[7pt] font-black mb-2 print:mb-1" 
                                                : "text-xl print:text-[10pt] font-black mb-4 print:mb-1 border-b pb-2 print:pb-0.5"
                                        )}>
                                            {React.cloneElement(catData.icon as React.ReactElement, { className: "h-4 w-4 print:h-3 print:w-3" })}
                                            {catData.type}
                                        </h2>
                                        <div className={cn("space-y-4 print:space-y-1", catData.type !== 'Off Day' && "pl-4 print:pl-2")}>
                                            {catData.items.map((item: any, idx: number) => (
                                                <div key={idx} className="text-base print:text-[8pt]">
                                                    {catData.type === 'Off Day' ? (
                                                        <div className="space-y-1">
                                                            <p className="font-medium text-base print:text-[8pt] text-primary">
                                                                {item.staff.length > 0 ? item.staff.map((s: string, i: number) => (
                                                                    <span key={i} className="mx-0.5 text-primary">{s}{i < item.staff.length - 1 ? ',' : ''}</span>
                                                                )) : <span className="italic text-muted-foreground">N/A</span>}
                                                            </p>
                                                            {item.note && <p className="text-sm print:text-[7pt] text-destructive italic border-t border-muted-foreground/10 pt-1">Note: {item.note}</p>}
                                                        </div>
                                                    ) : (
                                                        <>
                                                            <div className="flex justify-between items-center">
                                                                <p className="font-bold text-lg print:text-[9pt]">{item.title}</p>
                                                                {item.timeAtSite && <p className="text-destructive text-xs print:text-[7pt] font-bold">Time: {formatTime12h(item.timeAtSite)}</p>}
                                                            </div>
                                                            {item.note && <p className="text-sm print:text-[7pt] text-destructive italic bg-destructive/5 p-1 rounded font-medium border border-destructive/10 mt-1">Note: {item.note}</p>}
                                                            <div className="text-muted-foreground flex flex-wrap gap-x-2 gap-y-1 mt-1">
                                                                <span className="font-medium text-foreground/70 print:text-[7pt]">Staff:</span>
                                                                {item.staff.length > 0 ? (
                                                                    item.staff.map((s: string, i: number) => (
                                                                        <span key={i} className="text-[8px] print:text-[6.5pt] text-primary font-bold">
                                                                            {s}{i < item.staff.length - 1 ? ',' : ''}
                                                                        </span>
                                                                    ))
                                                                ) : <span className="italic text-xs print:text-[7pt]">Unassigned</span>}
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
        </div>
    );
}

export default function ScheduleReportPage() {
    return (
        <Suspense fallback={<Skeleton className="h-screen w-full" />}>
            <ScheduleReportContent />
        </Suspense>
    );
}
