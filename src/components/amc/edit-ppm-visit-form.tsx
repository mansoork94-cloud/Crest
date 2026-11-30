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
import { Trash2, UserPlus, Check, ChevronsUpDown, Loader2, Calendar, Users, FileText } from 'lucide-react';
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

  const isStaff = profile?.role === 'project staff';
  const isAdminOrManager = profile?.role === 'admin' || profile?.role === 'manager';

  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const technicalStaff = useMemo(() => {
    if (!allUsers) return [];
    return allUsers.filter(user => user.status === 'active' && user.role === 'project staff');
  }, [allUsers]);

  const potentialNewMembers = useMemo(() => {
    return technicalStaff.filter(user => !members.some(member => member.uid === user.uid));
  }, [technicalStaff, members]);
  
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
    onSave({ ...formData, members });
    setIsSaving(false);
  };
  
  return (
    <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
      <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-4 px-5 sm:px-6">
        <CardTitle className="text-lg font-bold text-gray-900 tracking-tight flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
            <Calendar className="h-4 w-4" />
          </div>
          Edit PPM Visit Schedule
        </CardTitle>
        <CardDescription className="text-xs text-gray-500 mt-0.5">
          Update visit dates, status, and team assignments for {format(new Date(visit.scheduledDate), 'MMM dd, yyyy')}.
        </CardDescription>
      </CardHeader>

      <CardContent className="p-5 sm:p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
                <Label htmlFor="scheduledDate" className="text-xs font-semibold text-gray-700">Scheduled Date</Label>
                <Input
                  id="scheduledDate"
                  type="date"
                  value={formData.scheduledDate}
                  onChange={(e) => setFormData(prev => ({...prev, scheduledDate: e.target.value}))}
                  className="h-9 text-xs rounded-lg border-gray-200"
                />
            </div>

            <div className="space-y-1.5">
                <Label htmlFor="status" className="text-xs font-semibold text-gray-700">Visit Status</Label>
                <Select value={formData.status} onValueChange={(value: PPMVisitStatus) => setFormData(prev => ({...prev, status: value}))}>
                    <SelectTrigger id="status" className="h-9 text-xs rounded-lg border-gray-200">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                        {visitStatuses.map(s => <SelectItem key={s} value={s} className="text-xs rounded-lg">{s}</SelectItem>)}
                    </SelectContent>
                </Select>
            </div>

            <div className="space-y-1.5">
                <Label htmlFor="completionDate" className="text-xs font-semibold text-gray-700">Completion Date</Label>
                <Input 
                  id="completionDate"
                  type="date"
                  disabled={formData.status !== 'Completed'}
                  className={cn("h-9 text-xs rounded-lg border-gray-200", formData.status !== 'Completed' && "bg-gray-100 opacity-50 cursor-not-allowed")}
                  value={formData.completionDate || ''}
                  onChange={(e) => setFormData(prev => ({...prev, completionDate: e.target.value}))}
                />
            </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-gray-100">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#52ab76]" />
                  <Label className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">Team Assignment</Label>
                </div>
                {formData.reportId ? (
                    <Button asChild variant="outline" size="sm" className="h-7 text-xs font-bold rounded-lg border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50">
                        <Link href={`/amc/${amcId}/ppm/${visit.id}/report/${formData.reportId}`}>View Final Report</Link>
                    </Button>
                ) : (
                    <Button asChild variant="outline" size="sm" className="h-7 text-xs font-bold rounded-lg border-gray-200 hover:bg-emerald-50 hover:text-[#52ab76]">
                        <Link href={`/amc/${amcId}/ppm/${visit.id}/report/new`}>Create New Report</Link>
                    </Button>
                )}
            </div>
            
            <div className="flex flex-col sm:flex-row gap-2 p-3 border rounded-xl bg-gray-50/70 border-gray-200/60">
              <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                <PopoverTrigger asChild>
                    <Button
                        variant="outline"
                        role="combobox"
                        className={cn("flex-1 justify-between h-8.5 text-xs rounded-lg border-gray-200 font-normal bg-white", !newMemberId && "text-gray-400")}
                        disabled={isUsersLoading}
                    >
                        {newMemberId
                            ? allUsers?.find((user) => user.uid === newMemberId)?.displayName || allUsers?.find((user) => user.uid === newMemberId)?.email
                            : "Select a technician to assign..."}
                        <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-gray-400" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                    <Command>
                        <CommandInput placeholder="Search technicians..." className="h-9 text-xs" />
                        <CommandList>
                            <CommandEmpty className="py-2.5 text-center text-xs text-gray-500">No technician found.</CommandEmpty>
                            <CommandGroup>
                                {potentialNewMembers.map((user) => (
                                    <CommandItem
                                        key={user.uid}
                                        value={user.displayName || user.email || ''}
                                        className="text-xs rounded-lg cursor-pointer"
                                        onSelect={() => {
                                            setNewMemberId(user.uid);
                                            setOpenUserPopover(false);
                                        }}
                                    >
                                        <Check
                                            className={cn(
                                                "mr-2 h-3.5 w-3.5 text-[#52ab76]",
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
                    <SelectTrigger className="w-full sm:w-[120px] h-8.5 text-xs rounded-lg border-gray-200 bg-white">
                    <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                    {ppmVisitRoles.map(role => (
                        <SelectItem key={role} value={role} className="capitalize text-xs rounded-lg">{role}</SelectItem>
                    ))}
                    </SelectContent>
                </Select>
              )}
              <Button onClick={handleAddMember} disabled={!newMemberId} size="sm" className="h-8.5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shrink-0">
                <UserPlus className="h-3.5 w-3.5 mr-1.5" /> Assign
              </Button>
            </div>

            <div className="overflow-x-auto rounded-lg border border-gray-100">
                <Table>
                    <TableHeader className="bg-gray-50">
                        <TableRow className="hover:bg-transparent border-b border-gray-100">
                            <TableHead className="py-2.5 text-xs font-bold text-gray-700">Technician</TableHead>
                            <TableHead className="py-2.5 text-xs font-bold text-gray-700">Visit Role</TableHead>
                            <TableHead className="py-2.5 text-xs font-bold text-gray-700 text-right pr-4">Action</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {members.map(member => (
                            <TableRow key={member.uid} className="border-b border-gray-100/80">
                                <TableCell className="py-2.5">
                                    <div className="flex items-center gap-2">
                                        <Avatar className="h-6 w-6">
                                            <AvatarFallback className="text-[10px] font-bold bg-emerald-50 text-[#2e5b3e]">{member.displayName.charAt(0)}</AvatarFallback>
                                        </Avatar>
                                        <span className="font-semibold text-xs text-gray-900">{member.displayName}</span>
                                    </div>
                                </TableCell>
                                <TableCell className="py-2.5">
                                    {isStaff ? (
                                        <Badge variant="outline" className="capitalize text-[10px] font-bold bg-gray-50 text-gray-700 rounded-md">
                                            {member.role}
                                        </Badge>
                                    ) : (
                                        <Select value={member.role} onValueChange={(val: PPMVisitRole) => handleRoleChange(member.uid, val)}>
                                            <SelectTrigger className="h-7 w-28 text-xs capitalize rounded-lg border-gray-200">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent className="rounded-xl">
                                                {ppmVisitRoles.map(role => (
                                                    <SelectItem key={role} value={role} className="capitalize text-xs rounded-lg">{role}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    )}
                                </TableCell>
                                <TableCell className="py-2.5 text-right pr-4">
                                    <Button variant="ghost" size="icon" className="h-7 w-7 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg" onClick={() => handleRemoveMember(member.uid)}>
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                        {members.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={3} className="text-center py-4 text-gray-400 text-xs italic">No technicians assigned yet.</TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
        </div>

        <div className="space-y-1.5 pt-2 border-t border-gray-100">
            <Label htmlFor="notes" className="text-xs font-semibold text-gray-700">Visit Instructions / Notes</Label>
            <Textarea
                id="notes"
                placeholder="Enter instructions for the team or notes for this visit..."
                value={formData.notes || ''}
                onChange={(e) => setFormData(prev => ({...prev, notes: e.target.value}))}
                className="text-xs rounded-lg border-gray-200 min-h-[80px]"
            />
        </div>
      </CardContent>

      <CardFooter className="flex justify-end items-center border-t border-gray-100 py-3.5 px-5 bg-[#fafcfb] gap-2">
        <Button variant="outline" size="sm" onClick={onCancel} disabled={isSaving} className="h-8.5 text-xs font-semibold rounded-lg border-gray-200">
            Cancel
        </Button>
        <Button size="sm" onClick={handleSave} disabled={isSaving} className="h-8.5 px-4 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs">
          {isSaving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
          {isSaving ? 'Saving Progress...' : 'Save Visit Details'}
        </Button>
      </CardFooter>
    </Card>
  );
}

