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
import { useState } from 'react';
import type { Project } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';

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

  const handleHandover = () => {
    // Placeholder logic for handover actions
    let description = `The following actions for "${project.name}" will be processed: ${archiveProject ? 'Archive Project, ' : ''}${notifyClient ? 'Notify Client, ' : ''}${generateReport ? 'Generate Final Report' : ''}`;
    if (projectRepresentative) {
      description += ` Project Representative: ${projectRepresentative}.`;
    }
    toast({
      title: 'Project Handover Initiated',
      description,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Project Handover: {project.name}</DialogTitle>
          <DialogDescription>
            Select the options for handing over this project.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="flex items-center space-x-2">
            <Checkbox
              id="archiveProject"
              checked={archiveProject}
              onCheckedChange={(checked) => setArchiveProject(!!checked)}
            />
            <Label htmlFor="archiveProject">Archive Project</Label>
          </div>
          <div className="flex items-center space-x-2">
            <Checkbox
              id="notifyClient"
              checked={notifyClient}
              onCheckedChange={(checked) => setNotifyClient(!!checked)}
            />
            <Label htmlFor="notifyClient">Notify Client ({project.clientName})</Label>
          </div>
          <div className="flex items-center space-x-2">
            <Checkbox
              id="generateReport"
              checked={generateReport}
              onCheckedChange={(checked) => setGenerateReport(!!checked)}
            />
            <Label htmlFor="generateReport">Generate Final Report</Label>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="projectRepresentative">Project Representative</Label>
            <Input
              id="projectRepresentative"
              value={projectRepresentative}
              onChange={(e) => setProjectRepresentative(e.target.value)}
              placeholder="Enter name of representative"
            />
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={handleHandover}>Confirm Handover</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
