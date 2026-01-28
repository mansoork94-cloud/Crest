'use client';

import type { ProjectHandover } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useFirestore, updateDocumentNonBlocking } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { Bell } from 'lucide-react';

interface HandoverNotificationProps {
    handovers: ProjectHandover[];
}

export default function HandoverNotification({ handovers }: HandoverNotificationProps) {
    const firestore = useFirestore();
    const { toast } = useToast();

    if (!handovers || handovers.length === 0) {
        return null;
    }

    const handleHandoverResponse = (handoverId: string, status: 'accepted' | 'declined') => {
        if (!firestore) return;
        const handoverRef = doc(firestore, 'handovers', handoverId);
        updateDocumentNonBlocking(handoverRef, { status });
        toast({
            title: `Handover ${status}`,
            description: `The project handover has been marked as ${status}.`
        });
    };

    return (
        <Card className="mb-6 border-primary/50">
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><Bell className="text-primary"/> Pending Project Handovers</CardTitle>
                <CardDescription>You have pending project handovers that require your attention.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    {handovers.map(handover => (
                        <div key={handover.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                            <div>
                                <p className="font-semibold">{handover.projectName}</p>
                                <p className="text-sm text-muted-foreground">From {handover.clientName}</p>
                            </div>
                            <div className="flex gap-2">
                                <Button size="sm" onClick={() => handleHandoverResponse(handover.id, 'accepted')}>Accept</Button>
                                <Button size="sm" variant="secondary" onClick={() => handleHandoverResponse(handover.id, 'declined')}>Decline</Button>
                            </div>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    )
}
