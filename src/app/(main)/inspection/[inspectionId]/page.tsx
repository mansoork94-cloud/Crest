'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

export default function InspectionRedirectPage() {
    const params = useParams<{ inspectionId: string }>();
    const router = useRouter();
    const inspectionId = params.inspectionId;

    useEffect(() => {
        if (inspectionId) {
            router.replace(`/inspection/${inspectionId}/edit`);
        }
    }, [inspectionId, router]);

    return <Skeleton className="h-screen w-full" />;
}
