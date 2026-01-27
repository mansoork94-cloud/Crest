'use client';

import { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useProjects } from '@/context/projects-context';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogClose, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';

interface CreateScheduleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function CreateScheduleDialog({ open, onOpenChange }: CreateScheduleDialogProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { projects, isLoading } = useProjects();
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);

  useEffect(() => {
    if (open) {
      setSelectedProjectId('');
      setDate(new Date().toISOString().split('T')[0]);
    }
  }, [open]);

  const selectableProjects = useMemo(() => {
    return projects.filter(project =>
        project.workScopes.some(ws =>
            ws.tasks.some(t => t.status !== 'Done')
        )
    );
  }, [projects]);

  const handleContinue = () => {
    if (!selectedProjectId) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select a project.' });
      return;
    }
    if (!date) {
      toast({ variant: 'destructive', title: 'Error', description: 'Please select a date.' });
      return;
    }
    router.push(`/projects/${selectedProjectId}/group-tasks?date=${date}`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Schedule Entry</DialogTitle>
          <DialogDescription>Select a project and date to log daily work.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="date">Date</Label>
            <Input id="date" type="date" value={date} onChange={e => setDate(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="project">Project</Label>
            <Select onValueChange={setSelectedProjectId} value={selectedProjectId} disabled={isLoading || selectableProjects.length === 0}>
                <SelectTrigger id="project">
                    <SelectValue placeholder="Select a project..." />
                </SelectTrigger>
                <SelectContent>
                    {isLoading ? (
                        <div className="p-2 text-sm text-center text-muted-foreground">Loading projects...</div>
                    ) : selectableProjects.length > 0 ? (
                        selectableProjects.map(project => (
                            <SelectItem key={project.id} value={project.id}>
                                {project.name}
                            </SelectItem>
                        ))
                    ) : (
                        <div className="p-2 text-sm text-center text-muted-foreground">
                            No projects with remaining work found.
                        </div>
                    )}
                </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={handleContinue} disabled={!selectedProjectId || !date}>Continue</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
