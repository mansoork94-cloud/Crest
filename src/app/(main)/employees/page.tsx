'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useFirestore, useUser, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { Employee, UserProfile } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { PlusCircle } from 'lucide-react';
import AddEmployeeDialog from '@/components/employees/add-employee-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

function getInitials(name: string = '') {
    const nameParts = name.split(' ');
    const first = nameParts[0] ? nameParts[0][0] : '';
    const last = nameParts.length > 1 && nameParts[nameParts.length - 1] ? nameParts[nameParts.length - 1][0] : '';
    return `${first}${last}`.toUpperCase();
}

export default function EmployeesPage() {
  const firestore = useFirestore();
  const { user } = useUser();
  const router = useRouter();
  const [showAddEmployeeDialog, setShowAddEmployeeDialog] = useState(false);

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile, isLoading: isUserLoading } = useDoc<UserProfile>(userProfileRef);
  const isAdmin = userProfile?.role === 'admin';

  const employeesCollection = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return collection(firestore, 'employees');
  }, [firestore, isAdmin]);
  const { data: employees, isLoading: isEmployeesLoading } = useCollection<Employee>(employeesCollection);

  const isLoading = isUserLoading || isEmployeesLoading;

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Manage Employees</h1>
        {isAdmin && (
            <Button onClick={() => setShowAddEmployeeDialog(true)}>
                <PlusCircle />
                Add New Employee
            </Button>
        )}
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle>Employee List</CardTitle>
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
                  <TableHead>Full Name</TableHead>
                  <TableHead>Staff ID</TableHead>
                  <TableHead>Emirates ID</TableHead>
                  <TableHead>Mobile Number</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Job Title</TableHead>
                  <TableHead>Date of Birth</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {employees && employees.length > 0 ? (
                  employees.map(employee => {
                    return (
                      <TableRow 
                        key={employee.id} 
                        onClick={() => router.push(`/employees/${employee.id}/edit`)}
                        className="cursor-pointer"
                      >
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-3">
                            <Avatar>
                              <AvatarImage src={employee.photoUrl} />
                              <AvatarFallback>{getInitials(employee.name)}</AvatarFallback>
                            </Avatar>
                            <span>{employee.name}</span>
                          </div>
                        </TableCell>
                        <TableCell>{employee.staffId}</TableCell>
                        <TableCell>{employee.emiratesId}</TableCell>
                        <TableCell>{employee.mobileNumber}</TableCell>
                        <TableCell>{employee.email}</TableCell>
                        <TableCell>{employee.jobTitle}</TableCell>
                        <TableCell>{employee.dateOfBirth}</TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center">
                      {isAdmin ? 'No employees found.' : 'You do not have permission to view employees.'}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
      {isAdmin && (
        <AddEmployeeDialog 
            open={showAddEmployeeDialog} 
            onOpenChange={setShowAddEmployeeDialog}
        />
      )}
    </div>
  );
}
