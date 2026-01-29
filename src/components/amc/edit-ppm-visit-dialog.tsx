'use client';
import { useState, useEffect, useMemo } from 'react';
import type { PPMVisit, PPMVisitStatus, UserProfile } from '@/lib/types';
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
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';


interface EditPpmVisitDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visit: PPMVisit;
  onSave: (updatedVisit: PPMVisit) => void;
}

const visitStatuses: PPMVisitStatus[] = ['Scheduled', 'Completed', 'Missed'];

export default function EditPpmVisitDialog({ open, onOpenChange, visit, onSave }: EditPpmVisitDialogProps) {
  const [formData, setFormData] = useState<PPMVisit>(visit);
  const firestore = useFirestore();

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const staffUsers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => user.role === 'staff' || user.role === 'manager' || user.role === 'admin');
  }, [allUsers]);
  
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
            <Label htmlFor="technicianName">Technician</Label>
             <Select
                value={formData.technicianName || ''}
                onValueChange={(value) => setFormData(prev => ({...prev, technicianName: value}))}
                disabled={isUsersLoading}
            >
                <SelectTrigger id="technicianName">
                    <SelectValue placeholder={isUsersLoading ? "Loading..." : "Select a technician"} />
                </SelectTrigger>
                <SelectContent>
                    {staffUsers.map(user => (
                        <SelectItem key={user.uid} value={user.displayName || user.email}>
                            {user.displayName || user.email}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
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
