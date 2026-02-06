
'use client';
import { useState, useEffect, useMemo } from 'react';
import type { PPMVisit, PPMVisitStatus, UserProfile, WorkLogUser } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { MultiSelect, type OptionType } from '@/components/ui/multi-select';
import { Card, CardContent, CardHeader, CardTitle, CardFooter, CardDescription } from '@/components/ui/card';
import { format } from 'date-fns';
import Link from 'next/link';

interface EditPpmVisitFormProps {
  amcId: string;
  visit: PPMVisit;
  onSave: (updatedVisit: PPMVisit) => void;
  onCancel: () => void;
}

const visitStatuses: PPMVisitStatus[] = ['Scheduled', 'Completed', 'Missed'];

export default function EditPpmVisitForm({ amcId, visit, onSave, onCancel }: EditPpmVisitFormProps) {
  const [formData, setFormData] = useState<Omit<PPMVisit, 'members'>>(visit);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const firestore = useFirestore();

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const staffUsers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => user.role === 'staff' || user.role === 'manager');
  }, [allUsers]);

  const staffOptions: OptionType[] = useMemo(() => {
    return staffUsers.map(user => ({
        value: user.uid,
        label: user.displayName || user.email,
    }));
  }, [staffUsers]);
  
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { members, ...rest } = visit;
    setFormData(rest);
    setSelectedMemberIds(visit.members?.map(t => t.uid) || []);
  }, [visit]);

  const handleSave = () => {
    const members: WorkLogUser[] = selectedMemberIds.map(id => {
        const user = staffUsers.find(u => u.uid === id);
        return {
            uid: id,
            displayName: user?.displayName || user?.email || '',
        };
    }).filter(t => t.displayName);

    onSave({ ...formData, members });
  };
  
  return (
    <Card>
      <CardHeader>
        <CardTitle>Edit PPM Visit</CardTitle>
        <CardDescription>Update details for the visit scheduled on {format(new Date(visit.scheduledDate), 'MMM dd, yyyy')}.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 py-4">
        <div className="grid grid-cols-2 gap-4">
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="grid gap-2">
                <Label htmlFor="members">Members</Label>
                <MultiSelect
                    options={staffOptions}
                    selected={selectedMemberIds}
                    onChange={setSelectedMemberIds}
                    placeholder={isUsersLoading ? "Loading..." : "Select members..."}
                    className="w-full"
                    disabled={isUsersLoading}
                />
            </div>
            <div className="grid gap-2">
                <Label>Report</Label>
                {formData.reportId ? (
                    <div className="flex gap-2">
                        <Button asChild variant="outline" type="button" className="flex-1">
                            <Link href={`/amc/${amcId}/ppm/${visit.id}/report/${formData.reportId}`}>Open Report</Link>
                        </Button>
                        <Button asChild variant="secondary" type="button">
                            <Link href={`/amc/${amcId}/ppm/${visit.id}/report/${formData.reportId}/edit`}>Edit</Link>
                        </Button>
                    </div>
                ) : (
                    <Button asChild type="button">
                        <Link href={`/amc/${amcId}/ppm/${visit.id}/report/new`}>Create PPM Report</Link>
                    </Button>
                )}
            </div>
        </div>
        <div className="grid gap-2">
        <Label htmlFor="notes">Notes</Label>
        <Textarea
            id="notes"
            value={formData.notes || ''}
            onChange={(e) => setFormData(prev => ({...prev, notes: e.target.value}))}
        />
        </div>
      </CardContent>
      <CardFooter className="justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>Cancel</Button>
        <Button onClick={handleSave}>Save Changes</Button>
      </CardFooter>
    </Card>
  );
}
