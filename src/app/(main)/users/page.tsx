'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc, updateDoc, writeBatch, deleteDoc } from 'firebase/firestore';
import type { UserProfile } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { MoreHorizontal, Edit, UserCog, Shield, Briefcase, User as UserIcon, Check, X, Trash2, PlusCircle, Search } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { Checkbox } from '@/components/ui/checkbox';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';


const roleIcons = {
  admin: <Shield className="h-4 w-4 text-red-500" />,
  manager: <UserCog className="h-4 w-4 text-blue-500" />,
  staff: <Briefcase className="h-4 w-4 text-green-500" />,
  user: <UserIcon className="h-4 w-4 text-gray-500" />,
  unassigned: <UserIcon className="h-4 w-4 text-gray-500" />,
};

export default function UsersPage() {
  const { profile: userProfile, isLoading: isAuthLoading } = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [userToToggle, setUserToToggle] = useState<(UserProfile & { id: string }) | null>(null);
  const [userToDelete, setUserToDelete] = useState<(UserProfile & { id: string }) | null>(null);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: users, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const filteredUsers = useMemo(() => {
    if (!users) return [];
    if (!searchTerm) return users;
    
    const lowercasedFilter = searchTerm.toLowerCase();
    
    return users.filter(user => {
      const name = user.displayName || '';
      const email = user.email || '';
      const phone = user.phoneNumber || '';
      return (
        name.toLowerCase().includes(lowercasedFilter) ||
        email.toLowerCase().includes(lowercasedFilter) ||
        phone.includes(lowercasedFilter)
      );
    });
  }, [users, searchTerm]);

  const isLoading = isAuthLoading || isUsersLoading;

  useEffect(() => {
    if (!isAuthLoading && userProfile?.role !== 'admin') {
      router.push('/dashboard');
    }
  }, [userProfile, isAuthLoading, router]);

  const handleStatusToggle = async () => {
    if (!firestore || !userToToggle) return;
    if (userToToggle.id === userProfile?.uid) {
        toast({
            variant: 'destructive',
            title: 'Action Forbidden',
            description: "You cannot change your own status.",
        });
        setUserToToggle(null);
        return;
    }

    const newStatus = userToToggle.status === 'active' ? 'disabled' : 'active';
    const userDocRef = doc(firestore, 'users', userToToggle.id);
    try {
      await updateDoc(userDocRef, { status: newStatus });
      toast({
        title: 'User Updated',
        description: `${userToToggle.displayName || userToToggle.email} has been ${newStatus}.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: `Failed to update user status: ${error.message}`,
      });
    }
    setUserToToggle(null);
  };
  
  const handleDeleteUser = async () => {
    if (!firestore || !userToDelete) return;
    if (userToDelete.id === userProfile?.uid) {
        toast({
            variant: 'destructive',
            title: 'Action Forbidden',
            description: "You cannot delete your own account.",
        });
        setUserToDelete(null);
        return;
    }

    const userDocRef = doc(firestore, 'users', userToDelete.id);
    try {
        await deleteDoc(userDocRef);
        toast({
            title: 'User Profile Deleted',
            description: `The user profile for ${userToDelete.displayName || userToDelete.email} has been deleted.`,
        });
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Delete Failed',
            description: error.message,
        });
    }
    setUserToDelete(null);
  };

  const handleBatchStatusUpdate = async (status: 'active' | 'disabled') => {
      if (!firestore || !userProfile) return;
      
      const batch = writeBatch(firestore);
      const usersToUpdate = selectedUserIds.filter(id => id !== userProfile.uid);
      const selfUpdateAttempt = selectedUserIds.some(id => id === userProfile.uid);

      if (selfUpdateAttempt && usersToUpdate.length < selectedUserIds.length) {
          toast({
              variant: 'destructive',
              title: 'Action Partially Forbidden',
              description: 'You cannot change your own status. Other selected users will be updated.',
          });
      }

      if (usersToUpdate.length === 0) {
        setSelectedUserIds([]);
        if (!selfUpdateAttempt) {
            toast({
              variant: 'destructive',
              title: 'No users to update',
              description: 'No users were selected for the batch update.',
            });
        }
        return;
      }

      usersToUpdate.forEach(userId => {
          const userDocRef = doc(firestore, 'users', userId);
          batch.update(userDocRef, { status: status });
      });

      try {
          await batch.commit();
          toast({
              title: 'Batch Update Successful',
              description: `${usersToUpdate.length} user(s) have been set to ${status}.`
          });
          setSelectedUserIds([]);
      } catch (error: any) {
          toast({
              variant: 'destructive',
              title: 'Batch Update Failed',
              description: error.message,
          });
      }
  }

  const handleBatchDelete = async () => {
      if (!firestore || !userProfile) return;
      
      const batch = writeBatch(firestore);
      const usersToDelete = selectedUserIds.filter(id => id !== userProfile.uid);
      const selfDeleteAttempt = selectedUserIds.some(id => id === userProfile.uid);

      if (selfDeleteAttempt && usersToDelete.length < selectedUserIds.length) {
          toast({
              variant: 'destructive',
              title: 'Action Partially Forbidden',
              description: 'You cannot delete your own account. Other selected users will be deleted.',
          });
      }

      if (usersToDelete.length === 0) {
        setSelectedUserIds([]);
        setShowBatchDeleteConfirm(false);
        if (!selfDeleteAttempt) {
            toast({
              variant: 'destructive',
              title: 'No users to delete',
              description: 'No users were selected for deletion.',
            });
        }
        return;
      }

      usersToDelete.forEach(userId => {
          const userDocRef = doc(firestore, 'users', userId);
          batch.delete(userDocRef);
      });

      try {
          await batch.commit();
          toast({
              title: 'Batch Delete Successful',
              description: `${usersToDelete.length} user profile(s) have been deleted.`
          });
          setSelectedUserIds([]);
      } catch (error: any) {
          toast({
              variant: 'destructive',
              title: 'Batch Delete Failed',
              description: error.message,
          });
      }
      setShowBatchDeleteConfirm(false);
  }

  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedUserIds(filteredUsers?.map(u => u.id) || []);
    } else {
      setSelectedUserIds([]);
    }
  };

  const handleSelect = (userId: string, checked: boolean) => {
    setSelectedUserIds(prev =>
      checked ? [...prev, userId] : prev.filter(id => id !== userId)
    );
  };

  const numSelected = selectedUserIds.length;
  const allSelected = filteredUsers && filteredUsers.length > 0 && numSelected === filteredUsers.length;
  const isIndeterminate = numSelected > 0 && numSelected < (filteredUsers?.length || 0);

  if (isLoading || (userProfile && userProfile.role !== 'admin')) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Card>
          <CardHeader>
            <Skeleton className="h-7 w-36" />
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">User Management</h1>
        <Button asChild>
          <Link href="/signup">
            <PlusCircle />
            Add User
          </Link>
        </Button>
      </div>
      
      {numSelected > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <span className="text-sm font-medium pl-2">{numSelected} user{numSelected > 1 ? 's' : ''} selected</span>
            <div className="space-x-2">
                <Button variant="outline" size="sm" onClick={() => handleBatchStatusUpdate('active')}>
                    <Check className="mr-2 h-4 w-4" />
                    Enable Selected
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleBatchStatusUpdate('disabled')}>
                    <X className="mr-2 h-4 w-4" />
                    Disable Selected
                </Button>
                 <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete Selected
                </Button>
            </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>All Users</CardTitle>
          <CardDescription>View and manage all users in the system.</CardDescription>
        </CardHeader>
        <CardContent>
            <div className="flex items-center py-4">
                <div className="relative w-full max-w-sm">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Search by name, email, or phone..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-8"
                    />
                </div>
            </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[50px] px-4">
                  <Checkbox
                    checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                    onCheckedChange={handleSelectAll}
                    aria-label="Select all users"
                  />
                </TableHead>
                <TableHead>User</TableHead>
                <TableHead>Phone Number</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredUsers && filteredUsers.length > 0 ? (
                filteredUsers.map(user => (
                  <TableRow key={user.id} data-state={selectedUserIds.includes(user.id) ? "selected" : ""}>
                    <TableCell className="px-4">
                      <Checkbox
                        checked={selectedUserIds.includes(user.id)}
                        onCheckedChange={(checked) => handleSelect(user.id, !!checked)}
                        aria-label={`Select user ${user.displayName || user.email}`}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar>
                          <AvatarImage src={user.photoURL || undefined} />
                          <AvatarFallback>
                            {user.displayName?.charAt(0) || user.email.charAt(0)}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-medium">{user.displayName || 'No Name'}</p>
                          <p className="text-sm text-muted-foreground">{user.email}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{user.phoneNumber || 'N/A'}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2 capitalize">
                        {roleIcons[user.role || 'unassigned']}
                        {user.role || 'Unassigned'}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={user.status === 'active' ? 'default' : 'destructive'} className="capitalize">
                        {user.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" disabled={numSelected > 0}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem asChild>
                            <Link href={`/users/${user.id}/edit`}>
                              <Edit className="mr-2 h-4 w-4" />
                              Edit User
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => setUserToToggle(user)} className={user.status === 'active' ? 'text-destructive focus:text-destructive' : ''}>
                             {user.status === 'active' ? (
                                <>
                                    <X className="mr-2 h-4 w-4" />
                                    <span>Disable</span>
                                </>
                             ) : (
                                 <>
                                    <Check className="mr-2 h-4 w-4" />
                                    <span>Enable</span>
                                </>
                             )}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onSelect={() => setUserToDelete(user)} className="text-destructive focus:text-destructive">
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={6} className="text-center">
                    No users found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      <AlertDialog open={!!userToToggle} onOpenChange={() => setUserToToggle(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will {userToToggle?.status === 'active' ? 'disable' : 'enable'} the user "{userToToggle?.displayName || userToToggle?.email}".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleStatusToggle}>
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!userToDelete} onOpenChange={() => setUserToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the user profile for "{userToDelete?.displayName || userToDelete?.email}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteUser} className={buttonVariants({ variant: "destructive" })}>
              Delete Profile
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
                This will permanently delete the {numSelected} selected user profiles. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className={buttonVariants({ variant: "destructive" })}>
              Delete Profiles
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
