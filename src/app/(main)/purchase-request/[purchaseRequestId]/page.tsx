'use client';
import { useParams } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, useAuth, updateDocumentNonBlocking } from '@/firebase';
import { doc } from 'firebase/firestore';
import type { PurchaseRequest, PurchaseRequestStatus } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { useMemo } from 'react';

const statusColors: Record<PurchaseRequestStatus, string> = {
    Pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300',
    Approved: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
    Rejected: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
    Ordered: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
    Completed: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
};

const staffTicketStatuses: PurchaseRequestStatus[] = ['Pending', 'Approved', 'Rejected', 'Ordered', 'Completed'];

export default function PurchaseRequestDetailsPage() {
    const firestore = useFirestore();
    const params = useParams<{ purchaseRequestId: string }>();
    const purchaseRequestId = params.purchaseRequestId;
    const { profile, isLoading: isAuthLoading } = useAuth();
    const { toast } = useToast();

    const requestRef = useMemoFirebase(() => {
        if (!firestore || !purchaseRequestId) return null;
        return doc(firestore, 'purchase-requests', purchaseRequestId);
    }, [firestore, purchaseRequestId]);
    const { data: request, isLoading: isRequestLoading } = useDoc<PurchaseRequest>(requestRef);

    const canManageRequest = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);

    const handleRequestUpdate = (field: keyof PurchaseRequest, value: string) => {
        if (!requestRef || !canManageRequest) return;
        
        const updateData = { [field]: value, updatedAt: new Date().toISOString() };

        updateDocumentNonBlocking(requestRef, updateData);
        toast({ title: 'Request Updated' });
    };

    const isLoading = isRequestLoading || isAuthLoading;

    if (isLoading) {
        return (
            <div>
                <Skeleton className="h-8 w-48 mb-6" />
                <div className="grid md:grid-cols-3 gap-6">
                    <div className="md:col-span-2 space-y-6">
                         <Skeleton className="h-64 w-full" />
                    </div>
                    <div className="space-y-6">
                        <Skeleton className="h-64 w-full" />
                    </div>
                </div>
            </div>
        );
    }
    
    if (!request) {
        return <div>Request not found.</div>;
    }

    if (!canManageRequest && profile?.uid !== request.requestedByUid) {
        return <div>You do not have permission to view this request.</div>
    }

    return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/purchase-request">
                    <ArrowLeft />
                    Back to Purchase Requests
                </Link>
            </Button>
            <div className="grid md:grid-cols-3 gap-8">
                <div className="md:col-span-2 space-y-6">
                    <Card>
                        <CardHeader>
                            <div className="flex justify-between items-start">
                                <div>
                                    <Badge className={statusColors[request.status]}>{request.status}</Badge>
                                    <CardTitle className="font-headline text-2xl mt-2">{request.title}</CardTitle>
                                    <CardDescription>
                                        Requested by {request.requestedByName} about {formatDistanceToNow(new Date(request.createdAt), { addSuffix: true })}
                                    </CardDescription>
                                </div>
                            </div>
                        </CardHeader>
                        <CardContent>
                            <p className="whitespace-pre-wrap">{request.description}</p>
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-6">
                     <Card>
                        <CardHeader><CardTitle>Details</CardTitle></CardHeader>
                        <CardContent className="space-y-4 text-sm">
                             <div><span className="font-semibold">Project: </span>{request.projectName || 'N/A'}</div>
                             <div><span className="font-semibold">Created: </span>{format(new Date(request.createdAt), 'MMM dd, yyyy p')}</div>
                             <div><span className="font-semibold">Last Update: </span>{format(new Date(request.updatedAt), 'MMM dd, yyyy p')}</div>
                        </CardContent>
                    </Card>
                     {canManageRequest && (
                         <Card>
                            <CardHeader><CardTitle>Manage Request</CardTitle></CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid gap-2">
                                    <Label>Status</Label>
                                    <Select 
                                        value={request.status} 
                                        onValueChange={(value: PurchaseRequestStatus) => handleRequestUpdate('status', value)}
                                    >
                                        <SelectTrigger><SelectValue/></SelectTrigger>
                                        <SelectContent>
                                            {staffTicketStatuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </CardContent>
                         </Card>
                     )}
                </div>
            </div>
        </div>
    )
}
