'use client';
import type { AMC, PPMVisit } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Edit, Calendar, CheckCircle2, Clock, FileText, Plus, UserCheck } from 'lucide-react';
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

    const rawVisits = useMemo(() => {
        if (Array.isArray(amc?.ppmVisits)) return amc.ppmVisits;
        if (typeof amc?.ppmVisits === 'string') {
            try {
                const parsed = JSON.parse(amc.ppmVisits);
                return Array.isArray(parsed) ? parsed : [];
            } catch {
                return [];
            }
        }
        return [];
    }, [amc?.ppmVisits]);

    const visibleVisits = useMemo(() => {
        if (!profile) return [];
        
        // Admins and Managers see everything
        if (profile.role === 'admin' || profile.role === 'manager') {
            return rawVisits;
        }
        
        // Others (Staff, Sales) only see visits where they are explicitly assigned
        return rawVisits.filter(visit => 
            visit.members?.some(m => m.uid === profile.uid)
        );
    }, [rawVisits, profile]);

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
        const fullList = [...rawVisits].sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());
        const originalIndex = fullList.findIndex(v => v.id === visitId);
        return originalIndex !== -1 ? `${originalIndex + 1}${getOrdinalSuffix(originalIndex + 1)} PPM Visit` : 'PPM Visit';
    };

    if (sortedVisits.length === 0) {
        return (
            <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-[#52ab76]" />
                        PPM Visit Schedule
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-8 text-center">
                    <Calendar className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                    <p className="text-xs text-gray-500 font-medium">No PPM visits assigned to you for this contract.</p>
                </CardContent>
            </Card>
        )
    }

    const renderVisitsTable = (visits: PPMVisit[]) => (
        <div className="overflow-x-auto">
            <Table>
                <TableHeader className="bg-[#edf6f0] border-b border-emerald-100/80">
                    <TableRow className="hover:bg-transparent border-none">
                        <TableHead className="py-2.5 pl-4 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Visit Title</TableHead>
                        <TableHead className="py-2.5 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Scheduled Date</TableHead>
                        <TableHead className="py-2.5 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Status</TableHead>
                        <TableHead className="py-2.5 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Completion Date</TableHead>
                        <TableHead className="py-2.5 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Assigned Technicians</TableHead>
                        <TableHead className="py-2.5 h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Service Report</TableHead>
                        <TableHead className="py-2.5 pr-4 text-right h-9 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider">Actions</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {visits.map((visit) => {
                        const currentUserVisitRole = visit.members?.find(m => m.uid === profile?.uid)?.role;
                        const canEditThisVisit = isSystemManager || (currentUserVisitRole && currentUserVisitRole !== 'viewer');
                        
                        // Permission to issue report: System Admin/Manager OR Visit Owner/Editor
                        const canIssueReport = isSystemManager || (currentUserVisitRole === 'owner' || currentUserVisitRole === 'editor');

                        return (
                            <TableRow key={visit.id} className="border-b border-gray-100/80 hover:bg-[#f8fbf9] transition-colors">
                                <TableCell className="py-3 pl-4 font-bold text-xs text-gray-900">
                                    <div className="flex items-center gap-2">
                                        <div className="h-6 w-6 rounded-md bg-emerald-50 text-[#2e5b3e] font-bold text-[10px] flex items-center justify-center border border-emerald-100 shrink-0">
                                            {getVisitTitle(visit.id).charAt(0)}
                                        </div>
                                        <span>{getVisitTitle(visit.id)}</span>
                                    </div>
                                </TableCell>
                                <TableCell className="py-3 text-xs font-semibold text-gray-700">
                                    {format(new Date(visit.scheduledDate), 'MMM dd, yyyy')}
                                </TableCell>
                                <TableCell className="py-3">
                                    <Badge 
                                        variant="outline" 
                                        className={`text-[10px] font-bold border px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                            visit.status === 'Completed'
                                                ? 'bg-emerald-50 text-[#2e5b3e] border-emerald-200'
                                                : visit.status === 'Missed'
                                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                                : 'bg-amber-50 text-amber-800 border-amber-200'
                                        }`}
                                    >
                                        <span className={`h-1.5 w-1.5 rounded-full ${
                                            visit.status === 'Completed' ? 'bg-[#52ab76]' : visit.status === 'Missed' ? 'bg-rose-500' : 'bg-amber-500'
                                        }`} />
                                        {visit.status}
                                    </Badge>
                                </TableCell>
                                <TableCell className="py-3 text-xs text-gray-600 font-medium">
                                    {visit.completionDate ? format(new Date(visit.completionDate), 'MMM dd, yyyy') : <span className="text-gray-400">—</span>}
                                </TableCell>
                                <TableCell className="py-3">
                                    {visit.members && visit.members.length > 0 ? (
                                        <div className="flex flex-wrap gap-1">
                                            {visit.members.map(m => (
                                                <Badge key={m.uid} variant="secondary" className="text-[10px] font-medium bg-gray-100 text-gray-800 rounded-md px-1.5 py-0.5 gap-1 border border-gray-200/60">
                                                    <UserCheck className="h-2.5 w-2.5 text-[#52ab76]" />
                                                    <span>{m.displayName}</span>
                                                    <span className="text-[9px] text-gray-400 uppercase font-bold">({m.role})</span>
                                                </Badge>
                                            ))}
                                        </div>
                                    ) : (
                                        <span className="text-xs text-gray-400 italic">Unassigned</span>
                                    )}
                                </TableCell>
                                <TableCell className="py-3">
                                    {visit.reportId ? (
                                        <Button asChild variant="outline" size="sm" className="h-7 text-[11px] font-bold rounded-lg border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50 gap-1">
                                            <Link href={`/amc/${amc.id}/ppm/${visit.id}/report/${visit.reportId}`}>
                                                <FileText className="h-3 w-3" /> Open Report
                                            </Link>
                                        </Button>
                                    ) : (
                                        canIssueReport && (
                                            <Button asChild variant="outline" size="sm" className="h-7 text-[11px] font-bold rounded-lg border-gray-200 text-gray-700 hover:bg-emerald-50 hover:text-[#52ab76] gap-1">
                                                <Link href={`/amc/${amc.id}/ppm/${visit.id}/report/new`}>
                                                    <Plus className="h-3 w-3" /> Create Report
                                                </Link>
                                            </Button>
                                        )
                                    )}
                                </TableCell>
                                <TableCell className="py-3 pr-4 text-right">
                                    {canEditThisVisit && (
                                        <Button 
                                            variant="ghost" 
                                            size="icon" 
                                            className="h-7 w-7 rounded-lg text-gray-400 hover:text-[#52ab76] hover:bg-emerald-50 transition-colors"
                                            onClick={() => onEditVisit(visit)}
                                            title="Edit Visit Details"
                                        >
                                            <Edit className="h-3.5 w-3.5" />
                                        </Button>
                                    )}
                                </TableCell>
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </div>
    );

    return (
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <Tabs defaultValue="upcoming">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                        <CardTitle className="text-base font-bold text-gray-900 flex items-center gap-2">
                            <div className="p-1 rounded-md bg-emerald-50 text-[#52ab76]">
                                <Calendar className="h-4 w-4" />
                            </div>
                            PPM Visit Schedule & Compliance
                        </CardTitle>
                        <TabsList className="bg-gray-100/70 p-1 rounded-xl h-9.5 border border-gray-200/50">
                            <TabsTrigger value="upcoming" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3 gap-1.5 transition-all">
                                <Clock className="h-3.5 w-3.5" />
                                Scheduled & Ongoing
                                <Badge variant="secondary" className="ml-1 h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-emerald-50 text-[#2e5b3e]">
                                    {upcomingVisits.length}
                                </Badge>
                            </TabsTrigger>
                            <TabsTrigger value="completed" className="data-[state=active]:bg-white data-[state=active]:text-[#2e5b3e] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3 gap-1.5 transition-all">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Completed History
                                <Badge variant="secondary" className="ml-1 h-4.5 px-1.5 text-[10px] font-extrabold rounded-full bg-blue-50 text-blue-700">
                                    {completedVisits.length}
                                </Badge>
                            </TabsTrigger>
                        </TabsList>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <TabsContent value="upcoming" className="m-0">
                        {upcomingVisits.length > 0 ? renderVisitsTable(upcomingVisits) : (
                            <div className="text-center py-10 px-4">
                                <Clock className="h-7 w-7 text-gray-300 mx-auto mb-2" />
                                <p className="text-xs text-gray-500 font-medium">No scheduled or ongoing visits found.</p>
                            </div>
                        )}
                    </TabsContent>
                    <TabsContent value="completed" className="m-0">
                        {completedVisits.length > 0 ? renderVisitsTable(completedVisits) : (
                            <div className="text-center py-10 px-4">
                                <CheckCircle2 className="h-7 w-7 text-gray-300 mx-auto mb-2" />
                                <p className="text-xs text-gray-500 font-medium">No completed visits recorded yet.</p>
                            </div>
                        )}
                    </TabsContent>
                </CardContent>
            </Tabs>
        </Card>
    )
}

