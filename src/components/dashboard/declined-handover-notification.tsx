'use client';

import type { ProjectHandover } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useFirestore, updateDocumentNonBlocking } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { AlertCircle } from 'lucide-react';
import Link from 'next/link';

interface DeclinedHandoverNotificationProps {
    handovers: ProjectHandover[];
}

export default function DeclinedHandoverNotification({ handovers }: DeclinedHandoverNotificationProps) {
    const firestore = useFirestore();
    const { toast } = useToast();

    if (!handovers || handovers.length === 0) {
        return null;
    }

    const handleAcknowledge = (handoverId: string) => {
        if (!firestore) return;
        const handoverRef = doc(firestore, 'handovers', handoverId);
        updateDocumentNonBlocking(handoverRef, { status: 'acknowledged' });
        toast({
            title: `Declined Handover Acknowledged`,
            description: `You have acknowledged the declined project handover.`
        });
    };

    return (
        <Card className="mb-6 border-destructive/50">
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><AlertCircle className="text-destructive"/> Declined Project Handovers</CardTitle>
                <CardDescription>The following project handovers were declined by the client representative.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    {handovers.map(handover => (
                        <div key={handover.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                            <div>
                                <p className="font-semibold">{handover.projectName}</p>
                                <p className="text-sm text-muted-foreground">Declined by {handover.representativeName}</p>
                            </div>
                             <div className="flex items-center gap-2">
                                <Button variant="secondary" size="sm" asChild>
                                    <Link href={`/projects/${handover.projectId}`}>View Project</Link>
                                </Button>
                                <Button size="sm" onClick={() => handleAcknowledge(handover.id)}>Acknowledge</Button>
                            </div>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    )
}
