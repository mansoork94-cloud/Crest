'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/firebase/auth/auth-provider';
import { useFirestore, useCollection, useMemoFirebase, updateDocumentNonBlocking } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { UserProfile, UserDutyStatus, UserStatus } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Button, buttonVariants } from '@/components/ui/button';
import { UserCog, Shield, Briefcase, User as UserIcon, Check, X, Trash2, Search, Building, Columns, Clock, Users, Plane, ChevronDown, UserX, UserMinus, Building2 } from 'lucide-react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu";
import { format } from 'date-fns';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { Separator } from '@/components/ui/separator';

const roleIcons = {
  admin: <Shield className="h-4 w-4 text-red-500" />,
  manager: <UserCog className="h-4 w-4 text-blue-500" />,
  staff: <Briefcase className="h-4 w-4 text-green-500" />,
  sales: <UserIcon className="h-4 w-4 text-gray-500" />,
  client: <Building className="h-4 w-4 text-purple-500" />,
  'office-staff': <Building2 className="h-4 w-4 text-cyan-600" />,
};

export default function UsersPage() {
  const { profile: currentUserProfile, isLoading: isAuthLoading } = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [activeTab, setActiveTab] = useState('company');
  
  const [columnVisibility, setColumnVisibility] = useState({
    phoneNumber: true,
    role: true,
    dutyStatus: true,
    status: true,
    lastLogin: true,
  });

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: users, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const { companyUsers, clientUsers, vacationUsers, inactiveUsers } = useMemo(() => {
    if (!users) {
      return { companyUsers: [], clientUsers: [], vacationUsers: [], inactiveUsers: [] };
    }

    const company: UserProfile[] = [];
    const client: UserProfile[] = [];
    const vacation: UserProfile[] = [];
    const inactive: UserProfile[] = [];

    users.forEach(user => {
      if (user.role === 'client') {
        client.push(user);
      } else {
        const isUserInactive = user.jobType === 'Resigned' || user.jobType === 'Terminated';
        if (isUserInactive) {
            inactive.push(user);
        } else {
            company.push(user);
            if (user.dutyStatus === 'on-vacation') {
                vacation.push(user);
            }
        }
      }
    });

    const filterUsers = (userList: UserProfile[]) => {
      if (!searchTerm) {
        return userList;
      }
      const lowercasedFilter = searchTerm.toLowerCase();
      return userList.filter(user => {
        const name = user.displayName || '';
        const email = user.email || '';
        const phone = user.phoneNumber || '';
        return (
          name.toLowerCase().includes(lowercasedFilter) ||
          email.toLowerCase().includes(lowercasedFilter) ||
          phone.includes(lowercasedFilter)
        );
      });
    };

    return {
      companyUsers: filterUsers(company),
      clientUsers: filterUsers(client),
      vacationUsers: filterUsers(vacation),
      inactiveUsers: filterUsers(inactive),
    };
  }, [users, searchTerm]);

  const isLoading = isAuthLoading || isUsersLoading;

  useEffect(() => {
    if (!isAuthLoading && currentUserProfile?.role !== 'admin') {
      router.push('/dashboard');
    }
  }, [currentUserProfile, isAuthLoading, router]);

  const handleToggleDutyStatus = (uid: string, currentStatus: UserDutyStatus | undefined) => {
    if (!firestore) return;
    const newStatus: UserDutyStatus = currentStatus === 'on-vacation' ? 'on-duty' : 'on-vacation';
    const userRef = doc(firestore, 'users', uid);
    updateDocumentNonBlocking(userRef, { dutyStatus: newStatus });
    toast({
        title: 'Status Updated',
        description: `User is now ${newStatus.replace('-', ' ')}.`,
    });
  };

  const handleBatchDutyUpdate = async (newDutyStatus: UserDutyStatus) => {
      if (!firestore || selectedUserIds.length === 0) return;
      
      const batch = writeBatch(firestore);
      selectedUserIds.forEach(userId => {
          const userDocRef = doc(firestore, 'users', userId);
          batch.update(userDocRef, { dutyStatus: newDutyStatus });
      });

      try {
          await batch.commit();
          toast({
              title: 'Batch Update Successful',
              description: `${selectedUserIds.length} user(s) are now ${newDutyStatus.replace('-', ' ')}.`
          });
          setSelectedUserIds([]);
      } catch (error: any) {
          toast({
              variant: 'destructive',
              title: 'Batch Update Failed',
              description: error.message,
          });
      }
  };

  const handleBatchStatusUpdate = async (status: 'active' | 'disabled') => {
      if (!firestore || !currentUserProfile) return;
      
      const batch = writeBatch(firestore);
      const usersToUpdate = selectedUserIds.filter(id => id !== currentUserProfile.uid);
      const selfUpdateAttempt = selectedUserIds.some(id => id === currentUserProfile.uid);

      if (selfUpdateAttempt && usersToUpdate.length < selectedUserIds.length) {
          toast({
              variant: 'destructive',
              title: 'Action Partially Forbidden',
              description: 'You cannot change your own status. Other selected users will be updated.',
          });
      }

      if (usersToUpdate.length === 0) {
        setSelectedUserIds([]);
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
  };

  const handleBatchResign = async () => {
    if (!firestore || !currentUserProfile || selectedUserIds.length === 0) return;
    
    const batch = writeBatch(firestore);
    const usersToUpdate = selectedUserIds.filter(id => id !== currentUserProfile.uid);
    const selfResignAttempt = selectedUserIds.some(id => id === currentUserProfile.uid);

    if (selfResignAttempt && usersToUpdate.length < selectedUserIds.length) {
        toast({
            variant: 'destructive',
            title: 'Action Partially Forbidden',
            description: 'You cannot mark yourself as resigned from this panel. Please use your profile settings.',
        });
    }

    if (usersToUpdate.length === 0) {
      setSelectedUserIds([]);
      return;
    }

    usersToUpdate.forEach(userId => {
        const userDocRef = doc(firestore, 'users', userId);
        batch.update(userDocRef, { 
            jobType: 'Resigned',
            status: 'disabled',
            updatedAt: new Date().toISOString()
        });
    });

    try {
        await batch.commit();
        toast({
            title: 'Batch Action Successful',
            description: `${usersToUpdate.length} user(s) have been marked as Resigned and their accounts disabled.`
        });
        setSelectedUserIds([]);
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Action Failed',
            description: error.message,
        });
    }
  };

  const handleBatchTerminate = async () => {
    if (!firestore || !currentUserProfile || selectedUserIds.length === 0) return;
    
    const batch = writeBatch(firestore);
    const usersToUpdate = selectedUserIds.filter(id => id !== currentUserProfile.uid);

    if (usersToUpdate.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Action Forbidden',
        description: 'You cannot terminate your own administrative account.',
      });
      setSelectedUserIds([]);
      return;
    }

    usersToUpdate.forEach(userId => {
        const userDocRef = doc(firestore, 'users', userId);
        batch.update(userDocRef, { 
            jobType: 'Terminated',
            status: 'disabled',
            updatedAt: new Date().toISOString()
        });
    });

    try {
        await batch.commit();
        toast({
            title: 'Batch Action Successful',
            description: `${usersToUpdate.length} user(s) have been terminated and access revoked.`
        });
        setSelectedUserIds([]);
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Action Failed',
            description: error.message,
        });
    }
  };

  const handleBatchDelete = async () => {
      if (!firestore || !currentUserProfile) return;
      
      const batch = writeBatch(firestore);
      const usersToDelete = selectedUserIds.filter(id => id !== currentUserProfile.uid);
      const selfDeleteAttempt = selectedUserIds.some(id => id === currentUserProfile.uid);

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

  const usersForCurrentTab = activeTab === 'company' ? companyUsers : activeTab === 'client' ? clientUsers : activeTab === 'vacation' ? vacationUsers : inactiveUsers;

  const numSelected = selectedUserIds.length;
  const allSelected = usersForCurrentTab.length > 0 && usersForCurrentTab.every(u => selectedUserIds.includes(u.uid));
  const isIndeterminate = numSelected > 0 && !allSelected;

  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedUserIds(usersForCurrentTab?.map(u => u.uid) || []);
    } else {
      setSelectedUserIds([]);
    }
  };

  const handleSelect = (userId: string, checked: boolean) => {
    setSelectedUserIds(prev =>
      checked ? [...prev, userId] : prev.filter(id => id !== userId)
    );
  };

  const handleColumnVisibilityChange = (key: keyof typeof columnVisibility, value: boolean) => {
    if (!currentUserProfile || !firestore) return;

    const newVisibility = {
        ...columnVisibility,
        [key]: value,
    };
    setColumnVisibility(newVisibility);

    const userDocRef = doc(firestore, 'users', currentUserProfile.uid);
    updateDocumentNonBlocking(userDocRef, {
        'dashboardSettings.userColumns': newVisibility,
    });
  };

  const renderUserTable = (usersToRender: UserProfile[]) => {
    const colSpan = 2 + (columnVisibility.phoneNumber ? 1 : 0) + (columnVisibility.role ? 1 : 0) + (columnVisibility.dutyStatus ? 1 : 0) + (columnVisibility.status ? 1 : 0) + (columnVisibility.lastLogin ? 1 : 0);
    return (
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
          {columnVisibility.phoneNumber && <TableHead className="hidden md:table-cell">Phone Number</TableHead>}
          {columnVisibility.role && <TableHead className="hidden md:table-cell">Role</TableHead>}
          {columnVisibility.dutyStatus && (activeTab !== 'client' && activeTab !== 'inactive') && <TableHead>Duty Status</TableHead>}
          {columnVisibility.status && <TableHead>Account</TableHead>}
          {columnVisibility.lastLogin && <TableHead className="hidden sm:table-cell">Last Login</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {usersToRender && usersToRender.length > 0 ? (
          usersToRender.map(user => {
            const isInactive = user.jobType === 'Resigned' || user.jobType === 'Terminated';
            return (
            <TableRow 
              key={user.uid} 
              data-state={selectedUserIds.includes(user.uid) ? "selected" : ""}
              onClick={() => router.push(`/users/${user.uid}/edit`)}
              className="cursor-pointer"
            >
              <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                <Checkbox
                  checked={selectedUserIds.includes(user.uid)}
                  onCheckedChange={(checked) => handleSelect(user.uid, !!checked)}
                  aria-label={`Select user ${user.displayName || user.email}`}
                />
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-3">
                  <Avatar>
                    <AvatarImage src={user.photoURL || undefined} className="object-cover" />
                    <AvatarFallback>
                      {user.displayName?.charAt(0) || user.email.charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <div className="flex items-center gap-2">
                        <p className="font-medium">{user.displayName || 'No Name'}</p>
                        {isInactive && (
                          <Badge 
                            variant="outline" 
                            className={cn(
                              "text-[8px] h-3.5 uppercase px-1",
                              user.jobType === 'Terminated' ? "bg-red-50 text-red-600 border-red-200" : "bg-muted"
                            )}
                          >
                            {user.jobType}
                          </Badge>
                        )}
                    </div>
                    <p className="text-sm text-muted-foreground">{user.email}</p>
                  </div>
                </div>
              </TableCell>
              {columnVisibility.phoneNumber && <TableCell className="hidden md:table-cell">{user.phoneNumber || 'N/A'}</TableCell>}
              {columnVisibility.role && 
                <TableCell className="hidden md:table-cell">
                  <div className="flex items-center gap-2 capitalize">
                    {roleIcons[user.role as keyof typeof roleIcons] || <UserIcon className="h-4 w-4 text-gray-500" />}
                    {user.role === 'office-staff' ? 'Office staff' : (user.role || 'Unassigned')}
                  </div>
                </TableCell>
              }
              {columnVisibility.dutyStatus && (activeTab !== 'client' && activeTab !== 'inactive') && (
                <TableCell onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-2">
                        <Switch 
                            checked={user.dutyStatus !== 'on-vacation'} 
                            onCheckedChange={() => handleToggleDutyStatus(user.uid, user.dutyStatus)}
                            disabled={isInactive}
                        />
                        <Badge variant="outline" className={cn(
                            "text-[10px] h-5 uppercase font-bold px-1.5",
                            isInactive ? "bg-muted text-muted-foreground border-muted" :
                            user.dutyStatus === 'on-vacation' ? "bg-amber-100 text-amber-800 border-amber-200" : "bg-green-100 text-green-800 border-green-200"
                        )}>
                            {isInactive ? 'N/A' : (user.dutyStatus === 'on-vacation' ? 'Vacation' : 'Duty')}
                        </Badge>
                    </div>
                </TableCell>
              )}
              {columnVisibility.status &&
                <TableCell>
                  <Badge variant={user.status === 'active' ? 'default' : 'destructive'} className="capitalize text-[10px] h-5">
                    {user.status}
                  </Badge>
                </TableCell>
              }
              {columnVisibility.lastLogin && (
                <TableCell className="hidden sm:table-cell">
                    {user.lastLoginAt ? (
                        <div className="flex items-center gap-2 text-xs">
                            <Clock className="h-3 w-3 text-muted-foreground" />
                            <span>{format(new Date(user.lastLoginAt), 'MMM dd, p')}</span>
                        </div>
                    ) : (
                        <span className="text-xs text-muted-foreground italic">Never</span>
                    )}
                </TableCell>
              )}
            </TableRow>
          )})
        ) : (
          <TableRow>
            <TableCell colSpan={colSpan} className="text-center h-24">
              {searchTerm ? 'No users match your search.' : 'No users found.'}
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  )};

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">User Management</h1>
      </div>
      
      {numSelected > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <span className="text-sm font-medium pl-2">{numSelected} user{numSelected > 1 ? 's' : ''} selected</span>
            <div className="flex items-center gap-2">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="outline" size="sm" className="gap-2">
                            Update Account <ChevronDown className="h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Employment Status</DropdownMenuLabel>
                        <DropdownMenuItem onClick={handleBatchResign}>
                            <UserX className="mr-2 h-4 w-4 text-amber-600" /> Mark as Resigned
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={handleBatchTerminate} className="text-destructive">
                            <UserMinus className="mr-2 h-4 w-4 text-destructive" /> Terminate Account
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuLabel>Duty Status</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => handleBatchDutyUpdate('on-duty')}>
                            <Briefcase className="mr-2 h-4 w-4 text-green-600" /> Set On Duty
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleBatchDutyUpdate('on-vacation')}>
                            <Plane className="mr-2 h-4 w-4 text-amber-600" /> Set On Vacation
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuLabel>Access Status</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => handleBatchStatusUpdate('active')}>
                            <Check className="mr-2 h-4 w-4 text-green-600" /> Enable Account
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleBatchStatusUpdate('disabled')}>
                            <X className="mr-2 h-4 w-4 text-amber-600" /> Disable Account
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
                <Separator orientation="vertical" className="h-6 mx-1" />
                 <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete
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
            <Tabs value={activeTab} onValueChange={(value) => { setActiveTab(value); setSelectedUserIds([]); }}>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
                    <TabsList className="grid w-full grid-cols-2 md:flex bg-muted p-1">
                        <TabsTrigger value="company" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Users className="h-4 w-4" /> Staff <Badge variant="secondary" className="ml-1 h-5 px-1 bg-background/20 text-inherit border-none">{companyUsers.length}</Badge></TabsTrigger>
                        <TabsTrigger value="vacation" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Plane className="h-4 w-4" /> Vacation <Badge variant="secondary" className="ml-1 h-5 px-1 bg-background/20 text-inherit border-none">{vacationUsers.length}</Badge></TabsTrigger>
                        <TabsTrigger value="client" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><Building className="h-4 w-4" /> Clients <Badge variant="secondary" className="ml-1 h-5 px-1 bg-background/20 text-inherit border-none">{clientUsers.length}</Badge></TabsTrigger>
                        <TabsTrigger value="inactive" className="flex items-center gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"><UserX className="h-4 w-4" /> Inactive <Badge variant="secondary" className="ml-1 h-5 px-1 bg-background/20 text-inherit border-none">{inactiveUsers.length}</Badge></TabsTrigger>
                    </TabsList>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline">
                                <Columns className="mr-2 h-4 w-4" /> Columns
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {Object.keys(columnVisibility).map((key) => (
                                <DropdownMenuCheckboxItem
                                    key={key}
                                    className="capitalize"
                                    checked={columnVisibility[key as keyof typeof columnVisibility]}
                                    onCheckedChange={(value) => handleColumnVisibilityChange(key as keyof typeof columnVisibility, !!value)}
                                >
                                    {key.replace(/([A-Z])/g, ' $1')}
                                </DropdownMenuCheckboxItem>
                            ))}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
                <TabsContent value="company" className="mt-0">
                    <div className="rounded-md border overflow-hidden">
                        {renderUserTable(companyUsers)}
                    </div>
                </TabsContent>
                <TabsContent value="vacation" className="mt-0">
                    <div className="rounded-md border overflow-hidden">
                        {renderUserTable(vacationUsers)}
                    </div>
                </TabsContent>
                <TabsContent value="client" className="mt-0">
                    <div className="rounded-md border overflow-hidden">
                        {renderUserTable(clientUsers)}
                    </div>
                </TabsContent>
                <TabsContent value="inactive" className="mt-0">
                    <div className="rounded-md border overflow-hidden">
                        {renderUserTable(inactiveUsers)}
                    </div>
                </TabsContent>
            </Tabs>
        </CardContent>
      </Card>

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
                This will permanently delete the {numSelected} selected user profile(s). This action cannot be undone.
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
