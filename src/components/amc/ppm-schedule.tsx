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

    return (
        <Card>
            <CardHeader>
                <CardTitle>PPM Schedule</CardTitle>
            </CardHeader>
            <CardContent>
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
                        {sortedVisits.map((visit) => {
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
            </CardContent>
        </Card>
    )
}
