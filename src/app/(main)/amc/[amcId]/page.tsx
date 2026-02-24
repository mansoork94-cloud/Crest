
'use client';
import { useParams } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, updateDocumentNonBlocking } from '@/firebase';
import { doc } from 'firebase/firestore';
import type { AMC, PPMVisit } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Edit } from 'lucide-react';
import { format } from 'date-fns';
import PpmSchedule from '@/components/amc/ppm-schedule';
import { useState } from 'react';
import EditPpmVisitForm from '@/components/amc/edit-ppm-visit-form';

export default function AmcDetailsPage() {
    const firestore = useFirestore();
    const params = useParams<{ amcId: string }>();
    const amcId = params.amcId;
    const [editingVisit, setEditingVisit] = useState<PPMVisit | null>(null);

    const amcRef = useMemoFirebase(() => {
        if (!firestore || !amcId) return null;
        return doc(firestore, 'amcs', amcId);
    }, [firestore, amcId]);
    const { data: amc, isLoading: isAmcLoading } = useDoc<AMC>(amcRef);

    const handleUpdateVisit = (updatedVisit: PPMVisit) => {
        if (!firestore || !amc) return;
        
        // Find the original visit state to compare
        const originalVisit = amc.ppmVisits?.find(v => v.id === updatedVisit.id);

        // If status changed back to 'Scheduled', clear the reportId to allow creating a new report.
        if (originalVisit && originalVisit.status !== 'Scheduled' && updatedVisit.status === 'Scheduled') {
            delete updatedVisit.reportId;
        }

        const updatedVisits = (amc.ppmVisits || []).map(v => v.id === updatedVisit.id ? updatedVisit : v);
        const amcDocRef = doc(firestore, 'amcs', amc.id);

        const allMemberUids = updatedVisits.flatMap(v => v.members?.map(m => m.uid) || []);
        const memberUids = [...new Set(allMemberUids)];

        updateDocumentNonBlocking(amcDocRef, { ppmVisits: updatedVisits, memberUids });
        setEditingVisit(null);
    }

    if (isAmcLoading) {
        return (
            <div>
                <Skeleton className="h-8 w-36 mb-6" />
                <Card>
                    <CardHeader>
                        <Skeleton className="h-7 w-48" />
                        <Skeleton className="h-4 w-64 mt-2" />
                    </CardHeader>
                    <CardContent className="space-y-6 pt-6">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-96 w-full" />
                    </CardContent>
                </Card>
            </div>
        );
    }
    
    if (!amc) {
        return <div>AMC not found.</div>;
    }

    return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/amc">
                    <ArrowLeft />
                    Back to AMC List
                </Link>
            </Button>
            <Card className="mb-6">
                <CardHeader>
                    <div className="flex justify-between items-start">
                        <div>
                            <CardTitle className="font-headline text-2xl">{amc.name}</CardTitle>
                            <CardDescription>
                                Details for the contract with {amc.clientName}.
                            </CardDescription>
                        </div>
                        <Button asChild>
                            <Link href={`/amc/${amc.id}/edit`}>
                                <Edit className="mr-2 h-4 w-4" /> Edit
                            </Link>
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm pt-4">
                        <div><span className="font-semibold">Client: </span>{amc.clientName}</div>
                        <div><span className="font-semibold">AMC Type: </span>{amc.amcType}</div>
                        <div><span className="font-semibold">Site Type: </span>{amc.siteType || 'N/A'}</div>
                        {amc.amcType === 'ADMCC' && <div><span className="font-semibold">Entity ID: </span>{amc.mccId}</div>}
                        {amc.amcType === 'ADMCC' && <div><span className="font-semibold">Total Cameras: </span>{amc.totalCamera ?? 'N/A'}</div>}
                        {amc.amcType === 'ADMCC' && <div><span className="font-semibold">Total NVRs: </span>{amc.totalNVR ?? 'N/A'}</div>}
                        <div><span className="font-semibold">Start Date: </span>{amc.startDate ? format(new Date(amc.startDate), 'MMM dd, yyyy') : 'N/A'}</div>
                        <div><span className="font-semibold">End Date: </span>{amc.endDate ? format(new Date(amc.endDate), 'MMM dd, yyyy') : 'N/A'}</div>
                        <div><span className="font-semibold">Contract Value: </span>{(amc.contractValue || 0).toLocaleString()}</div>
                        <div><span className="font-semibold">PPM Frequency: </span>{amc.ppmFrequency} per year</div>
                        <div><span className="font-semibold">Status: </span><span className="capitalize">{amc.status}</span></div>
                        <div><span className="font-semibold">Entity Status: </span><span className="capitalize">{amc.entityStatus || 'N/A'}</span></div>
                    </div>
                    {amc.details && <div className="mt-4"><p className="font-semibold">Details:</p><p className="text-muted-foreground">{amc.details}</p></div>}
                </CardContent>
            </Card>

            <PpmSchedule amc={amc} onEditVisit={setEditingVisit} />

            {editingVisit && (
                <div className="mt-6">
                    <EditPpmVisitForm
                        amcId={amcId}
                        visit={editingVisit}
                        onSave={handleUpdateVisit}
                        onCancel={() => setEditingVisit(null)}
                    />
                </div>
            )}
        </div>
    )
}
