'use client';

import type { ProjectHandover } from '@/lib/types';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useFirestore, updateDocumentNonBlocking } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { CheckCheck } from 'lucide-react';

interface AdminHandoverNotificationProps {
    handovers: ProjectHandover[];
}

export default function AdminHandoverNotification({ handovers }: AdminHandoverNotificationProps) {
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
            title: `Handover Acknowledged`,
            description: `You have acknowledged the project handover.`
        });
    };

    return (
        <Card className="mb-6 border-green-500/50">
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><CheckCheck className="text-green-500"/> Accepted Project Handovers</CardTitle>
                <CardDescription>The following projects have been accepted by the client representative.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    {handovers.map(handover => (
                        <div key={handover.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                            <div>
                                <p className="font-semibold">{handover.projectName}</p>
                                <p className="text-sm text-muted-foreground">Accepted by {handover.representativeName}</p>
                            </div>
                            <Button size="sm" onClick={() => handleAcknowledge(handover.id)}>Acknowledge</Button>
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    )
}
