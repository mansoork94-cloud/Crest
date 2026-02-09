'use client';
import { useParams } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import type { SiteDetail } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ArrowLeft, Edit, MapPin } from 'lucide-react';

export default function SiteDetailPage() {
    const firestore = useFirestore();
    const params = useParams<{ siteDetailId: string }>();
    const siteDetailId = params.siteDetailId;

    const siteDetailRef = useMemoFirebase(() => {
        if (!firestore || !siteDetailId) return null;
        return doc(firestore, 'siteDetails', siteDetailId);
    }, [firestore, siteDetailId]);
    const { data: siteDetail, isLoading: isSiteDetailLoading } = useDoc<SiteDetail>(siteDetailRef);

    if (isSiteDetailLoading) {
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
                        <Skeleton className="h-48 w-full" />
                    </CardContent>
                </Card>
            </div>
        );
    }
    
    if (!siteDetail) {
        return <div>Site Detail not found.</div>;
    }

    return (
        <div>
            <Button variant="ghost" asChild className="mb-6">
                <Link href="/site-details">
                    <ArrowLeft />
                    Back to Site Details
                </Link>
            </Button>
            <Card className="mb-6">
                <CardHeader>
                    <div className="flex justify-between items-start">
                        <div>
                            <CardTitle className="font-headline text-2xl">{siteDetail.name}</CardTitle>
                            <CardDescription>
                                Details for the site with {siteDetail.clientName}.
                            </CardDescription>
                        </div>
                        <Button asChild>
                            <Link href={`/site-details/${siteDetail.id}/edit`}>
                                <Edit className="mr-2 h-4 w-4" /> Edit
                            </Link>
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm pt-4">
                        <div><span className="font-semibold">Client: </span>{siteDetail.clientName}</div>
                        <div><span className="font-semibold">Project: </span>{siteDetail.projectName || 'N/A'}</div>
                        <div><span className="font-semibold">Site Type: </span>{siteDetail.siteType || 'N/A'}</div>
                        {siteDetail.siteType === 'CCTV' && siteDetail.amcType && (
                            <div><span className="font-semibold">ADMCC Type: </span>{siteDetail.amcType}</div>
                        )}
                        <div><span className="font-semibold">Address: </span>{siteDetail.address || 'N/A'}</div>
                        <div><span className="font-semibold">MCC ID: </span>{siteDetail.mccId || 'N/A'}</div>
                        <div><span className="font-semibold">Total Cameras: </span>{siteDetail.totalCameras ?? 'N/A'}</div>
                        <div><span className="font-semibold">Total NVRs: </span>{siteDetail.totalNvrs ?? 'N/A'}</div>
                        <div><span className="font-semibold">Contact Person: </span>{siteDetail.contactPerson || 'N/A'}</div>
                        <div><span className="font-semibold">Contact Phone: </span>{siteDetail.contactPhone || 'N/A'}</div>
                        {siteDetail.latitude && siteDetail.longitude && (
                             <div>
                                <span className="font-semibold">Location: </span>
                                <a
                                    href={`https://www.google.com/maps/search/?api=1&query=${siteDetail.latitude},${siteDetail.longitude}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-primary hover:underline"
                                >
                                    <MapPin className="h-4 w-4" />
                                    View Map
                                </a>
                            </div>
                        )}
                    </div>
                    {siteDetail.notes && <div className="mt-4"><p className="font-semibold">Notes:</p><p className="text-muted-foreground">{siteDetail.notes}</p></div>}
                </CardContent>
            </Card>
        </div>
    )
}
