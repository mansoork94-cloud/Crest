'use client';
import { useState, useEffect, useMemo } from 'react';
import type { PPMVisit, PPMVisitStatus, UserProfile, PPMVisitMember, PPMVisitRole } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardFooter, CardDescription } from '@/components/ui/card';
import { format } from 'date-fns';
import Link from 'next/link';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Trash2, UserPlus, Check, ChevronsUpDown, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';

interface EditPpmVisitFormProps {
  amcId: string;
  visit: PPMVisit;
  onSave: (updatedVisit: PPMVisit) => void;
  onCancel: () => void;
}

const visitStatuses: PPMVisitStatus[] = ['Scheduled', 'Completed', 'Missed'];
const ppmVisitRoles: PPMVisitRole[] = ['owner', 'editor', 'viewer'];

export default function EditPpmVisitForm({ amcId, visit, onSave, onCancel }: EditPpmVisitFormProps) {
  const { profile } = useAuth();
  const [formData, setFormData] = useState<Omit<PPMVisit, 'members'>>(visit);
  const [members, setMembers] = useState<PPMVisitMember[]>(visit.members || []);
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<PPMVisitRole>('viewer');
  const [openUserPopover, setOpenUserPopover] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  const firestore = useFirestore();
  const { toast } = useToast();

  const isStaff = profile?.role === 'staff' || profile?.role === 'sales';
  const isAdminOrManager = profile?.role === 'admin' || profile?.role === 'manager';

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const staffUsers = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => user.status === 'active' && ['manager', 'staff'].includes(user.role));
  }, [allUsers]);

  const potentialNewMembers = useMemo(() => {
    return staffUsers.filter(user => !members.some(member => member.uid === user.uid));
  }, [staffUsers, members]);
  
  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { members: visitMembers, ...rest } = visit;
    setFormData(rest);
    setMembers(visit.members || []);
  }, [visit]);

  const handleAddMember = () => {
    if (!newMemberId) return;
    const userToAdd = allUsers?.find(u => u.uid === newMemberId);
    if (!userToAdd) return;

    const newMember: PPMVisitMember = {
      uid: userToAdd.uid,
      displayName: userToAdd.displayName || userToAdd.email,
      role: isStaff ? 'viewer' : newMemberRole,
    };
    
    setMembers([...members, newMember]);
    setNewMemberId('');
    setNewMemberRole('viewer');
  };

  const handleRemoveMember = (uid: string) => {
    setMembers(members.filter(m => m.uid !== uid));
  };

  const handleRoleChange = (uid: string, role: PPMVisitRole) => {
    setMembers(members.map(m => m.uid === uid ? { ...m, role } : m));
  };

  const handleSave = async () => {
    setIsSaving(true);
    // Artificial delay for Saving Progress visibility
    await new Promise(resolve => setTimeout(resolve, 800));
    onSave({ ...formData, members });
    setIsSaving(false);
  };
  
  return (
    <Card>
      <CardHeader>
        <CardTitle>Edit PPM Visit</CardTitle>
        <CardDescription>Update details for the visit scheduled on {format(new Date(visit.scheduledDate), 'MMM dd, yyyy')}.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6 py-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
            <div className="grid gap-2">
                <Label htmlFor="completionDate">Completion Date</Label>
                <Input 
                id="completionDate"
                type="date"
                disabled={formData.status !== 'Completed'}
                className={cn(formData.status !== 'Completed' && "bg-muted opacity-50 cursor-not-allowed")}
                value={formData.completionDate || ''}
                onChange={(e) => setFormData(prev => ({...prev, completionDate: e.target.value}))}
                />
            </div>
        </div>

        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <Label>Team Assignment</Label>
                {formData.reportId ? (
                    <Button asChild variant="outline" size="sm">
                        <Link href={`/amc/${amcId}/ppm/${visit.id}/report/${formData.reportId}`}>View Final Report</Link>
                    </Button>
                ) : (
                    <Button asChild variant="outline" size="sm">
                        <Link href={`/amc/${amcId}/ppm/${visit.id}/report/new`}>Create New Report</Link>
                    </Button>
                )}
            </div>
            
            <div className="flex gap-2 p-4 border rounded-lg bg-muted/50">
              <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                <PopoverTrigger asChild>
                    <Button
                        variant="outline"
                        role="combobox"
                        className={cn("flex-1 justify-between h-9", !newMemberId && "text-muted-foreground")}
                        disabled={isUsersLoading}
                    >
                        {newMemberId
                            ? allUsers?.find((user) => user.uid === newMemberId)?.displayName || allUsers?.find((user) => user.uid === newMemberId)?.email
                            : "Select a technician"}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                    <Command>
                        <CommandInput placeholder="Search technicians..." />
                        <CommandList>
                            <CommandEmpty>No one found.</CommandEmpty>
                            <CommandGroup>
                                {potentialNewMembers.map((user) => (
                                    <CommandItem
                                        key={user.uid}
                                        value={user.displayName || user.email || ''}
                                        onSelect={() => {
                                            setNewMemberId(user.uid);
                                            setOpenUserPopover(false);
                                        }}
                                    >
                                        <Check
                                            className={cn(
                                                "mr-2 h-4 w-4",
                                                newMemberId === user.uid ? "opacity-100" : "opacity-0"
                                            )}
                                        />
                                        {user.displayName || user.email}
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        </CommandList>
                    </Command>
                </PopoverContent>
              </Popover>
              {!isStaff && (
                <Select value={newMemberRole} onValueChange={(value: PPMVisitRole) => setNewMemberRole(value)}>
                    <SelectTrigger className="w-[120px] h-9">
                    <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                    {ppmVisitRoles.map(role => (
                        <SelectItem key={role} value={role} className="capitalize">{role}</SelectItem>
                    ))}
                    </SelectContent>
                </Select>
              )}
              <Button onClick={handleAddMember} disabled={!newMemberId} size="sm">
                <UserPlus className="h-4 w-4 mr-2" /> Add
              </Button>
            </div>

            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Technician</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {members.map(member => (
                        <TableRow key={member.uid}>
                            <TableCell>
                                <div className="flex items-center gap-2">
                                    <Avatar className="h-7 w-7">
                                        <AvatarFallback className="text-[10px]">{member.displayName.charAt(0)}</AvatarFallback>
                                    </Avatar>
                                    <span className="font-medium text-sm">{member.displayName}</span>
                                </div>
                            </TableCell>
                            <TableCell>
                                {isStaff ? (
                                    <Badge variant="outline" className="capitalize text-[10px] h-5">
                                        {member.role}
                                    </Badge>
                                ) : (
                                    <Select value={member.role} onValueChange={(val: PPMVisitRole) => handleRoleChange(member.uid, val)}>
                                        <SelectTrigger className="h-8 w-28 text-xs capitalize">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {ppmVisitRoles.map(role => (
                                                <SelectItem key={role} value={role} className="capitalize text-xs">{role}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            </TableCell>
                            <TableCell className="text-right">
                                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleRemoveMember(member.uid)}>
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </TableCell>
                        </TableRow>
                    ))}
                    {members.length === 0 && (
                        <TableRow>
                            <TableCell colSpan={3} className="text-center py-4 text-muted-foreground text-xs">No technicians assigned.</TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </Table>
        </div>

        <div className="grid gap-2">
        <Label htmlFor="notes">Visit Instructions / Notes</Label>
        <Textarea
            id="notes"
            placeholder="Enter instructions for the team or notes for this visit..."
            value={formData.notes || ''}
            onChange={(e) => setFormData(prev => ({...prev, notes: e.target.value}))}
        />
        </div>
      </CardContent>
      <CardFooter className="flex justify-end items-center border-t pt-6">
        <div className="flex gap-2">
          <Button variant="outline" onClick={onCancel} disabled={isSaving}>Cancel</Button>
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isSaving ? 'Saving Progress...' : 'Save Visit Details'}
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}
