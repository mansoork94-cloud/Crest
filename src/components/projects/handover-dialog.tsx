'use client';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useState, useMemo } from 'react';
import type { Project, UserProfile } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { useCollection, useFirestore, useMemoFirebase, addDocumentNonBlocking } from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/firebase/auth/auth-provider';
import Link from 'next/link';
import { Separator } from '@/components/ui/separator';

interface HandoverDialogProps {
  project: Project;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function HandoverDialog({ project, open, onOpenChange }: HandoverDialogProps) {
  const [archiveProject, setArchiveProject] = useState(true);
  const [notifyClient, setNotifyClient] = useState(false);
  const [generateReport, setGenerateReport] = useState(false);
  const [projectRepresentative, setProjectRepresentative] = useState('');
  const { toast } = useToast();
  const firestore = useFirestore();
  const { profile } = useAuth();

  // Fetch all client users for the client organization
  const clientUsersQuery = useMemoFirebase(() => {
    if (!firestore || !project.clientId) return null;
    return query(
      collection(firestore, 'users'),
      where('role', '==', 'client'),
      where('clientId', '==', project.clientId)
    );
  }, [firestore, project.clientId]);

  const { data: clientUsers, isLoading: isLoadingClientUsers } = useCollection<UserProfile>(clientUsersQuery);

  // Filter client users to only those who are members of this specific project
  const eligibleRepresentatives = useMemo(() => {
    if (!clientUsers || !project.memberUids) return [];
    const memberUidsSet = new Set(project.memberUids);
    return clientUsers.filter(u => memberUidsSet.has(u.uid));
  }, [clientUsers, project.memberUids]);

  const handleHandover = () => {
    if (!firestore || !profile || !project.clientId) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Could not process handover request.",
      });
      return;
    }
    const handoversCollectionRef = collection(firestore, 'handovers');
    const representative = eligibleRepresentatives.find(u => u.uid === projectRepresentative);

    if (!projectRepresentative || !representative) {
        toast({
          variant: "destructive",
          title: "Representative required",
          description: "Please select an authorized client member assigned to this project.",
        });
        return;
    }
    
    const newHandoverData = {
      projectId: project.id,
      projectName: project.name,
      clientId: project.clientId,
      clientName: project.clientName,
      status: 'pending',
      representativeUid: representative.uid,
      representativeName: representative.displayName || representative.email,
      requestedAt: new Date().toISOString(),
    };
    
    addDocumentNonBlocking(handoversCollectionRef, newHandoverData);

    toast({
      title: 'Project Handover Initiated',
      description: `A notification has been sent to ${representative.displayName || representative.email}.`,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-headline text-2xl">Project Handover</DialogTitle>
          <DialogDescription>
            Certify completion and transfer project control to {project.clientName}.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-6 py-4">
          <div className="space-y-4">
            <div className="flex items-center space-x-2">
              <Checkbox
                id="archiveProject"
                checked={archiveProject}
                onCheckedChange={(checked) => setArchiveProject(!!checked)}
              />
              <Label htmlFor="archiveProject" className="text-sm font-medium">Archive Project (Recommended)</Label>
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="notifyClient"
                checked={notifyClient}
                onCheckedChange={(checked) => setNotifyClient(!!checked)}
              />
              <Label htmlFor="notifyClient" className="text-sm font-medium">Trigger In-App Alert to Client Team</Label>
            </div>
          </div>

          <Separator />

          <div className="grid gap-3">
            <Label htmlFor="projectRepresentative" className="text-xs font-black uppercase tracking-widest text-muted-foreground">Authorized Client Representative</Label>
            {eligibleRepresentatives.length > 0 ? (
              <Select
                onValueChange={setProjectRepresentative}
                value={projectRepresentative}
              >
                <SelectTrigger id="projectRepresentative" className="h-10">
                  <SelectValue placeholder="Select member from project team..." />
                </SelectTrigger>
                <SelectContent>
                  {eligibleRepresentatives.map(user => (
                      <SelectItem key={user.uid} value={user.uid}>
                          {user.displayName || user.email}
                      </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <div className="p-4 border border-dashed rounded-lg bg-muted/50 text-center">
                  <p className="text-sm text-destructive font-bold">No client users assigned.</p>
                  <p className="text-[10px] text-muted-foreground uppercase mt-1">Handover requires at least one client-role member in the project team.</p>
                  <Button variant="link" asChild className="mt-2 text-[10px] font-black">
                      <Link href={`/projects/${project.id}`}>Manage Project Team</Link>
                  </Button>
              </div>
            )}
            <p className="text-[10px] text-muted-foreground italic">Note: Only client-role users currently assigned to this project can sign off on technical completion.</p>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={handleHandover} disabled={eligibleRepresentatives.length === 0}>
            Initiate Verification
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
