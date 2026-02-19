'use client';

import { useSearchParams } from 'next/navigation';
import React, { Suspense } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Printer } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useScheduleReportData } from '@/hooks/use-schedule-report-data';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

function ScheduleReportContent() {
    const searchParams = useSearchParams();
    const date = searchParams.get('date');

    const {
        isLoading,
        companyProfile,
        activitiesByMember,
    } = useScheduleReportData(date, true);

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
                <Button variant="ghost" asChild>
                    <Link href={`/schedule/new?date=${date}`}>
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to Schedule Editor
                    </Link>
                </Button>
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
                            </div>
                        </div>
                    </CardHeader>
                </Card>

                <Card className="print:shadow-none print:border-none">
                     <CardContent className={cn("p-6 print:p-0", !hasContent && "text-center py-12")}>
                        {hasContent ? (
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
                                                <p className="font-bold text-xs text-primary uppercase tracking-widest mb-1">{type}</p>
                                                <ul className="space-y-1">
                                                    {items.map((title, index) => (
                                                        <li key={index} className="text-sm flex gap-2">
                                                            <span className="text-muted-foreground">•</span>
                                                            <span>{title}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        ))}
                                    </div>
                                </section>
                            ))
                        ) : (
                            <p className="text-muted-foreground">No activities scheduled for {reportDate}.</p>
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
