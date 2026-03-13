'use client';
import type { AMC, PPMVisit } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Edit } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/firebase';
import { useMemo } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface PpmScheduleProps {
    amc: AMC;
    onEditVisit: (visit: PPMVisit) => void;
}

function getOrdinalSuffix(i: number) {
    const j = i % 10,
        k = i % 100;
    if (j === 1 && k !== 11) {
        return "st";
    }
    if (j === 2 && k !== 12) {
        return "nd";
    }
    if (j === 3 && k !== 13) {
        return "rd";
    }
    return "th";
}


export default function PpmSchedule({ amc, onEditVisit }: PpmScheduleProps) {
    const { profile } = useAuth();
    
    const isSystemManager = useMemo(() => {
        if (!profile) return false;
        return profile.role === 'admin' || profile.role === 'manager';
    }, [profile]);

    const visibleVisits = useMemo(() => {
        const visits = amc.ppmVisits || [];
        if (!profile) return [];
        
        // Admins and Managers see everything
        if (profile.role === 'admin' || profile.role === 'manager') {
            return visits;
        }
        
        // Others (Staff, Sales) only see visits where they are explicitly assigned
        return visits.filter(visit => 
            visit.members?.some(m => m.uid === profile.uid)
        );
    }, [amc.ppmVisits, profile]);

    const sortedVisits = useMemo(() => 
        [...visibleVisits].sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime())
    , [visibleVisits]);

    const { upcomingVisits, completedVisits } = useMemo(() => {
        const upcoming: PPMVisit[] = [];
        const completed: PPMVisit[] = [];
        sortedVisits.forEach(v => {
            if (v.status === 'Completed') {
                completed.push(v);
            } else {
                upcoming.push(v);
            }
        });
        return { upcomingVisits: upcoming, completedVisits: completed };
    }, [sortedVisits]);

    // Helper to keep visit titles consistent with the full contract schedule (e.g. "1st PPM")
    const getVisitTitle = (visitId: string) => {
        const fullList = (amc.ppmVisits || []).sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
        const originalIndex = fullList.findIndex(v => v.id === visitId);
        return originalIndex !== -1 ? `${originalIndex + 1}${getOrdinalSuffix(originalIndex + 1)} PPM` : 'PPM Visit';
    };

    if (sortedVisits.length === 0) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>PPM Schedule</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-muted-foreground text-center py-4">No PPM visits assigned to you for this contract.</p>
                </CardContent>
            </Card>
        )
    }

    const renderVisitsTable = (visits: PPMVisit[]) => (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Scheduled Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Completion Date</TableHead>
                    <TableHead>Technicians</TableHead>
                    <TableHead>Report</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {visits.map((visit) => {
                    const currentUserVisitRole = visit.members?.find(m => m.uid === profile?.uid)?.role;
                    const canEditThisVisit = isSystemManager || (currentUserVisitRole && currentUserVisitRole !== 'viewer');
                    
                    // Permission to issue report: System Admin/Manager OR Visit Owner/Editor
                    const canIssueReport = isSystemManager || (currentUserVisitRole === 'owner' || currentUserVisitRole === 'editor');

                    return (
                        <TableRow key={visit.id}>
                            <TableCell className="font-medium">{getVisitTitle(visit.id)}</TableCell>
                            <TableCell>{format(new Date(visit.scheduledDate), 'MMM dd, yyyy')}</TableCell>
                            <TableCell><Badge variant={visit.status === 'Completed' ? 'default' : 'secondary'} className="capitalize">{visit.status}</Badge></TableCell>
                            <TableCell>{visit.completionDate ? format(new Date(visit.completionDate), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                            <TableCell>
                                {visit.members && visit.members.length > 0 ? (
                                    <div className="flex flex-col gap-1">
                                        {visit.members.map(m => (
                                            <div key={m.uid} className="flex items-center gap-1.5">
                                                <span className="text-xs font-medium">{m.displayName}</span>
                                                <Badge variant="outline" className="text-[8px] h-3.5 px-1 uppercase leading-none opacity-70">{m.role}</Badge>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <span className="text-xs text-muted-foreground italic">Unassigned</span>
                                )}
                            </TableCell>
                            <TableCell>
                                {visit.reportId ? (
                                    <Button asChild variant="outline" size="sm">
                                        <Link href={`/amc/${amc.id}/ppm/${visit.id}/report/${visit.reportId}`}>Open Report</Link>
                                    </Button>
                                ) : (
                                    canIssueReport && (
                                        <Button asChild variant="outline" size="sm">
                                            <Link href={`/amc/${amc.id}/ppm/${visit.id}/report/new`}>Create Report</Link>
                                        </Button>
                                    )
                                )}
                            </TableCell>
                            <TableCell className="text-right">
                                {canEditThisVisit && (
                                    <Button variant="ghost" size="icon" onClick={() => onEditVisit(visit)}>
                                        <Edit className="h-4 w-4" />
                                    </Button>
                                )}
                            </TableCell>
                        </TableRow>
                    );
                })}
            </TableBody>
        </Table>
    );

    return (
        <Card>
            <Tabs defaultValue="upcoming">
                <CardHeader>
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <CardTitle>PPM Schedule</CardTitle>
                        <TabsList className="bg-muted p-1">
                            <TabsTrigger value="upcoming" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                                Scheduled & Ongoing
                                <Badge variant="secondary" className="ml-1 h-5 px-1.5 bg-background/20 text-inherit border-none">{upcomingVisits.length}</Badge>
                            </TabsTrigger>
                            <TabsTrigger value="completed" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                                Completed History
                                <Badge variant="secondary" className="ml-1 h-5 px-1.5 bg-background/20 text-inherit border-none">{completedVisits.length}</Badge>
                            </TabsTrigger>
                        </TabsList>
                    </div>
                </CardHeader>
                <CardContent>
                    <TabsContent value="upcoming" className="mt-0">
                        {upcomingVisits.length > 0 ? renderVisitsTable(upcomingVisits) : (
                            <div className="text-center py-12 border border-dashed rounded-md bg-muted/5">
                                <p className="text-muted-foreground">No upcoming visits found.</p>
                            </div>
                        )}
                    </TabsContent>
                    <TabsContent value="completed" className="mt-0">
                        {completedVisits.length > 0 ? renderVisitsTable(completedVisits) : (
                            <div className="text-center py-12 border border-dashed rounded-md bg-muted/5">
                                <p className="text-muted-foreground">No completed visits found.</p>
                            </div>
                        )}
                    </TabsContent>
                </CardContent>
            </Tabs>
        </Card>
    )
}
