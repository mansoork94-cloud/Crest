'use client';
import { useState, useEffect } from 'react';
import type { PPMVisit, PPMVisitStatus } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface EditPpmVisitDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visit: PPMVisit;
  onSave: (updatedVisit: PPMVisit) => void;
}

const visitStatuses: PPMVisitStatus[] = ['Scheduled', 'Completed', 'Missed'];

export default function EditPpmVisitDialog({ open, onOpenChange, visit, onSave }: EditPpmVisitDialogProps) {
  const [formData, setFormData] = useState<PPMVisit>(visit);
  
  useEffect(() => {
    setFormData(visit);
  }, [visit]);

  const handleSave = () => {
    onSave(formData);
    onOpenChange(false);
  };
  
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit PPM Visit</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="scheduledDate">Scheduled Date</Label>
            <Input
              id="scheduledDate"
              type="date"
              value={formData.scheduledDate}
              onChange={(e) => setFormData(prev => ({...prev, scheduledDate: e.target.value}))}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="status">Status</Label>
            <Select value={formData.status} onValueChange={(value: PPMVisitStatus) => setFormData(prev => ({...prev, status: value}))}>
                <SelectTrigger id="status">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent>
                    {visitStatuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
            </Select>
          </div>
          {formData.status === 'Completed' && (
            <div className="grid gap-2">
              <Label htmlFor="completionDate">Completion Date</Label>
              <Input 
                id="completionDate"
                type="date"
                value={formData.completionDate || ''}
                onChange={(e) => setFormData(prev => ({...prev, completionDate: e.target.value}))}
              />
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor="technicianName">Technician Name</Label>
            <Input 
              id="technicianName"
              value={formData.technicianName || ''}
              onChange={(e) => setFormData(prev => ({...prev, technicianName: e.target.value}))}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="reportUrl">Report URL</Label>
            <Input 
              id="reportUrl"
              type="url"
              value={formData.reportUrl || ''}
              onChange={(e) => setFormData(prev => ({...prev, reportUrl: e.target.value}))}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="notes">Notes</Label>
            <Textarea
              id="notes"
              value={formData.notes || ''}
              onChange={(e) => setFormData(prev => ({...prev, notes: e.target.value}))}
            />
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={handleSave}>Save Changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
