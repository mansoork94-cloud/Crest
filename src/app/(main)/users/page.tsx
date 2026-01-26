'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { useFirestore, useCollection, useMemoFirebase, updateDocumentNonBlocking, useUser, useDoc } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { UserProfile, UserSystemRole } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { PlusCircle, MoreHorizontal, Edit, UserCog, ShieldCheck, UserCheck, User as UserIcon, Trash2 } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import Link from 'next/link';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { useRouter } from 'next/navigation';

function getInitials(firstName?: string, lastName?: string) {
    const first = firstName?.[0] || '';
    const last = lastName?.[0] || '';
    return `${first}${last}`.toUpperCase();
}

const roleIcons: Record<UserSystemRole, React.ReactNode> = {
    admin: <ShieldCheck className="h-4 w-4 text-red-500" />,
    manager: <UserCog className="h-4 w-4 text-blue-500" />,
    staff: <UserCheck className="h-4 w-4 text-green-500" />,
    user: <UserIcon className="h-4 w-4 text-gray-500" />,
};

const roleNames: Record<UserSystemRole, string> = {
  admin: 'Admin',
  manager: 'Manager',
  staff: 'Staff',
  user: 'User',
};

export default function UsersPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { user: currentUser } = useUser();

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !currentUser) return null;
    return doc(firestore, 'users', currentUser.uid);
  }, [firestore, currentUser]);
  const { data: userProfile, isLoading: isUserProfileLoading } = useDoc<UserProfile>(userProfileRef);

  const usersCollection = useMemoFirebase(() => {
    if (!firestore || userProfile?.role !== 'admin') return null;
    return collection(firestore, 'users');
  }, [firestore, userProfile]);
  
  const { data: users, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const [userToToggle, setUserToToggle] = useState<UserProfile | null>(null);

  useEffect(() => {
    if (!isUserProfileLoading && userProfile && userProfile.role !== 'admin') {
      router.push('/dashboard');
    }
  }, [isUserProfileLoading, userProfile, router]);


  const handleToggleStatus = () => {
    if (!firestore || !userToToggle) return;
    const userDocRef = doc(firestore, 'users', userToToggle.id);
    const newStatus = userToToggle.status === 'active' ? 'disabled' : 'active';
    updateDocumentNonBlocking(userDocRef, { status: newStatus });
    setUserToToggle(null);
  };
  
  const isLoading = isUserProfileLoading || isUsersLoading;

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (userProfile?.role !== 'admin') {
      return (
          <div className="flex h-full w-full items-center justify-center">
              <p>You do not have permission to view this page. Redirecting...</p>
          </div>
      );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Manage Users</h1>
        <Button asChild>
            <Link href="/users/add">
                <PlusCircle />
                Add New User
            </Link>
        </Button>
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle>User Accounts</CardTitle>
           <CardDescription>
            View and manage all user accounts with system access.
          </CardDescription>
        </CardHeader>
        <CardContent>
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
                  users.map(user => {
                    return (
                      <TableRow 
                        key={user.id} 
                      >
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-3">
                            <Avatar>
                              <AvatarImage src={user.photoUrl} />
                              <AvatarFallback>{getInitials(user.firstName, user.lastName)}</AvatarFallback>
                            </Avatar>
                            <span>{user.firstName} {user.lastName}</span>
                          </div>
                        </TableCell>
                        <TableCell>{user.email}</TableCell>
                        <TableCell>
                           <div className="flex items-center gap-2">
                            {user.role ? roleIcons[user.role] : <UserIcon className="h-4 w-4 text-gray-500" />}
                            <span>{user.role ? roleNames[user.role] : 'Unassigned'}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={user.status === 'active' ? 'default' : 'destructive'} className={user.status === 'active' ? 'bg-green-500/20 text-green-700 border-green-500/20' : 'bg-red-500/20 text-red-700 border-red-500/20'}>
                              {user.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon">
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem asChild>
                                <Link href={`/users/${user.id}/edit`}>
                                  <Edit className="mr-2 h-4 w-4" />
                                  Edit
                                </Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setUserToToggle(user)} className={user.status === 'active' ? 'text-destructive focus:text-destructive' : ''}>
                                <Trash2 className="mr-2 h-4 w-4" />
                                {user.status === 'active' ? 'Disable' : 'Enable'}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center">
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
              This will {userToToggle?.status === 'active' ? 'disable' : 'enable'} the account for "{userToToggle?.email}".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleToggleStatus}>
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
