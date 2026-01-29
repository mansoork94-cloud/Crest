'use client';
import { useState } from 'react';
import type { AMC, PPMVisit } from '@/lib/types';
import { useFirestore, updateDocumentNonBlocking } from '@/firebase';
import { doc } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Edit } from 'lucide-react';
import EditPpmVisitDialog from './edit-ppm-visit-dialog';

interface PpmScheduleProps {
    amc: AMC;
}

export default function PpmSchedule({ amc }: PpmScheduleProps) {
    const firestore = useFirestore();
    const [editingVisit, setEditingVisit] = useState<PPMVisit | null>(null);

    const handleUpdateVisit = (updatedVisit: PPMVisit) => {
        if (!firestore) return;
        
        const updatedVisits = (amc.ppmVisits || []).map(v => v.id === updatedVisit.id ? updatedVisit : v);
        const amcDocRef = doc(firestore, 'amcs', amc.id);
        updateDocumentNonBlocking(amcDocRef, { ppmVisits: updatedVisits });
    }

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
        <>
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
                                        <Button variant="ghost" size="icon" onClick={() => setEditingVisit(visit)}>
                                            <Edit className="h-4 w-4" />
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            {editingVisit && (
                <EditPpmVisitDialog
                    open={!!editingVisit}
                    onOpenChange={(isOpen) => !isOpen && setEditingVisit(null)}
                    visit={editingVisit}
                    onSave={handleUpdateVisit}
                />
            )}
        </>
    )
}
