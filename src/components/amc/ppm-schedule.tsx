'use client';
import type { AMC, PPMVisit } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Edit } from 'lucide-react';

interface PpmScheduleProps {
    amc: AMC;
    onEditVisit: (visit: PPMVisit) => void;
}

export default function PpmSchedule({ amc, onEditVisit }: PpmScheduleProps) {
    const sortedVisits = (amc.ppmVisits || []).sort((a, b) => new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime());

    if (!sortedVisits || sortedVisits.length === 0) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>PPM Schedule</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-muted-foreground text-center py-4">No PPM visits scheduled for this contract.</p>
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
                            <TableHead>Scheduled Date</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Completion Date</TableHead>
                            <TableHead>Technician</TableHead>
                            <TableHead>Report</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {sortedVisits.map(visit => (
                            <TableRow key={visit.id}>
                                <TableCell>{format(new Date(visit.scheduledDate), 'MMM dd, yyyy')}</TableCell>
                                <TableCell><Badge variant={visit.status === 'Completed' ? 'default' : 'secondary'} className="capitalize">{visit.status}</Badge></TableCell>
                                <TableCell>{visit.completionDate ? format(new Date(visit.completionDate), 'MMM dd, yyyy') : 'N/A'}</TableCell>
                                <TableCell>{visit.technicians?.map(t => t.displayName).join(', ') || 'N/A'}</TableCell>
                                <TableCell>
                                    {visit.reportUrl ? <a href={visit.reportUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">View Report</a> : 'N/A'}
                                </TableCell>
                                <TableCell className="text-right">
                                    <Button variant="ghost" size="icon" onClick={() => onEditVisit(visit)}>
                                        <Edit className="h-4 w-4" />
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
    )
}
