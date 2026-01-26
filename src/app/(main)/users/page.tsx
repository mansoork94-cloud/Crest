'use client';

import { useState } from 'react';
import { useFirestore, useUser, useCollection, useMemoFirebase, deleteDocumentNonBlocking } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { UserProfile, UserSystemRole } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { MoreHorizontal, Edit, Trash2, PlusCircle, ShieldCheck, User as UserIcon, Briefcase, Cog } from 'lucide-react';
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
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';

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

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: users, isLoading } = useCollection<UserProfile>(usersCollection);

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

  const RoleBadge = ({ role }: { role: UserSystemRole }) => {
    const roleConfig = {
      admin: { icon: ShieldCheck, variant: 'default' as const, label: 'Admin' },
      manager: { icon: Briefcase, variant: 'secondary' as const, label: 'Manager' },
      staff: { icon: Cog, variant: 'secondary' as const, label: 'Staff' },
      user: { icon: UserIcon, variant: 'secondary' as const, label: 'User' },
    };

    const { icon: Icon, variant, label } = roleConfig[role] || roleConfig.user;

    return (
      <Badge variant={variant} className="capitalize">
        <Icon className="mr-1 h-4 w-4" />
        {label}
      </Badge>
    );
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Manage Users</h1>
        <Button asChild>
          <Link href="/users/add">
            <PlusCircle />
            Add User
          </Link>
        </Button>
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
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users && users.length > 0 ? (
                  users.map(u => (
                    <TableRow key={u.id}>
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
                      <TableCell>
                         <RoleBadge role={u.role} />
                      </TableCell>
                       <TableCell>
                         <Badge variant={u.status === 'active' ? 'secondary' : 'destructive'} className="capitalize">
                            {u.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {u.id !== user?.uid ? (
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
                              <DropdownMenuItem onSelect={() => setUserToDelete(u)} className="text-destructive focus:text-destructive">
                                <Trash2 /> Delete User
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : <Badge variant="outline">You</Badge>}
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center">No users found.</TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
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
