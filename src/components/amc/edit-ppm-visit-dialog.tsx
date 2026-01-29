'use client';
import { useState, useEffect, useMemo } from 'react';
import type { PPMVisit, PPMVisitStatus, UserProfile, WorkLogUser } from '@/lib/types';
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
import { MultiSelect, type OptionType } from '@/components/ui/multi-select';


interface EditPpmVisitDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visit: PPMVisit;
  onSave: (updatedVisit: PPMVisit) => void;
}

const visitStatuses: PPMVisitStatus[] = ['Scheduled', 'Completed', 'Missed'];

export default function EditPpmVisitDialog({ open, onOpenChange, visit, onSave }: EditPpmVisitDialogProps) {
  const [formData, setFormData] = useState<Omit<PPMVisit, 'technicians'>>(visit);
  const [selectedTechnicianIds, setSelectedTechnicianIds] = useState<string[]>([]);
  const firestore = useFirestore();

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const staffUsers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => user.role === 'staff');
  }, [allUsers]);

  const staffOptions: OptionType[] = useMemo(() => {
    return staffUsers.map(user => ({
        value: user.uid,
        label: user.displayName || user.email,
    }));
  }, [staffUsers]);
  
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { technicians, ...rest } = visit;
    setFormData(rest);
    setSelectedTechnicianIds(visit.technicians?.map(t => t.uid) || []);
  }, [visit]);

  const handleSave = () => {
    const technicians: WorkLogUser[] = selectedTechnicianIds.map(id => {
        const user = staffUsers.find(u => u.uid === id);
        return {
            uid: id,
            displayName: user?.displayName || user?.email || '',
        };
    }).filter(t => t.displayName);

    onSave({ ...formData, technicians });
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
            <Label htmlFor="technicians">Technicians</Label>
             <MultiSelect
                options={staffOptions}
                selected={selectedTechnicianIds}
                onChange={setSelectedTechnicianIds}
                placeholder={isUsersLoading ? "Loading..." : "Select technicians..."}
                className="w-full"
                disabled={isUsersLoading}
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
