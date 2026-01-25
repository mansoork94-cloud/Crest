'use client';

import { useState } from 'react';
import { useFirestore, useUser, useDoc, useCollection, useMemoFirebase, updateDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { UserProfile } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { MoreHorizontal, Edit, Trash2, UserCheck, UserX, PlusCircle } from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import AddUserDialog from '@/components/users/add-user-dialog';
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

function getInitials(name: string = '') {
    const nameParts = name.split(' ');
    const first = nameParts[0] ? nameParts[0][0] : '';
    const last = nameParts.length > 1 && nameParts[nameParts.length - 1] ? nameParts[nameParts.length - 1][0] : '';
    return `${first}${last}`.toUpperCase();
}


export default function UsersPage() {
  const firestore = useFirestore();
  const { user } = useUser();
  const [userToDelete, setUserToDelete] = useState<UserProfile | null>(null);
  const [showAddUserDialog, setShowAddUserDialog] = useState(false);

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile, isLoading: isUserLoading } = useDoc<UserProfile>(userProfileRef);
  const isAdmin = userProfile?.role === 'admin';

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: users, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const isLoading = isUserLoading || isUsersLoading;

  const handleRoleChange = (userId: string, newRole: 'admin' | 'member') => {
    if (!firestore || !user || userId === user.uid) return;
    const userDocRef = doc(firestore, 'users', userId);
    updateDocumentNonBlocking(userDocRef, { role: newRole });
    window.location.reload();
  };

  const handleStatusChange = (userId: string, newStatus: 'active' | 'disabled') => {
    if (!firestore || !user || userId === user.uid) return;
    const userDocRef = doc(firestore, 'users', userId);
    updateDocumentNonBlocking(userDocRef, { status: newStatus });
    window.location.reload();
  };

  const handleDeleteUser = () => {
    if (!firestore || !user || !userToDelete || userToDelete.id === user.uid) return;
    const userDocRef = doc(firestore, 'users', userToDelete.id);
    deleteDocumentNonBlocking(userDocRef);
    setUserToDelete(null);
    window.location.reload();
  };

  const getFullName = (user: UserProfile) => {
    if (!user) return 'N/A';
    return [user.firstName, user.lastName].filter(Boolean).join(' ') || 'N/A';
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Manage Users</h1>
        {isAdmin && (
          <Button onClick={() => setShowAddUserDialog(true)}>
            <PlusCircle />
            Add User
          </Button>
        )}
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle>User List</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Job Title</TableHead>
                  <TableHead>Mobile</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users && users.length > 0 ? (
                  users.map(u => (
                    <TableRow key={u.id} className={u.status === 'disabled' ? 'text-muted-foreground opacity-60' : ''}>
                      <TableCell className="font-medium">
                        <Link href={`/users/${u.id}/edit`} className="flex items-center gap-3 hover:underline">
                            <Avatar>
                              <AvatarImage src={u.photoUrl} />
                              <AvatarFallback>{getInitials(getFullName(u))}</AvatarFallback>
                            </Avatar>
                            <span>{getFullName(u)}</span>
                          </Link>
                      </TableCell>
                      <TableCell>{u.email}</TableCell>
                      <TableCell>{u.jobTitle}</TableCell>
                      <TableCell>{u.mobileNumber}</TableCell>
                      <TableCell>
                        {isAdmin && u.id !== user?.uid ? (
                          <Select 
                            value={u.role || 'member'} 
                            onValueChange={(newRole: 'admin' | 'member') => handleRoleChange(u.id, newRole)}
                          >
                            <SelectTrigger className="w-[120px]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="admin">Admin</SelectItem>
                              <SelectItem value="member">Member</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          u.role
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.status === 'disabled' ? 'destructive' : 'outline'}>{u.status || 'active'}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {isAdmin && u.id !== user?.uid ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon">
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem asChild>
                                <Link href={`/users/${u.id}/edit`}>
                                  <Edit /> Edit User
                                </Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleStatusChange(u.id, u.status === 'active' || u.status === undefined ? 'disabled' : 'active')}>
                                {u.status === 'active' || u.status === undefined ? <UserX /> : <UserCheck />}
                                {u.status === 'active' || u.status === undefined ? 'Disable' : 'Enable'}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onSelect={() => setUserToDelete(u)} className="text-destructive focus:text-destructive">
                                <Trash2 /> Delete User
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center">No users found.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
      {isAdmin && (
        <AddUserDialog
          open={showAddUserDialog}
          onOpenChange={setShowAddUserDialog}
        />
      )}

      <AlertDialog open={!!userToDelete} onOpenChange={() => setUserToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently delete the user and their data. This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteUser}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
