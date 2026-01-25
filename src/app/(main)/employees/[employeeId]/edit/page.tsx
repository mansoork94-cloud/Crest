'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useFirestore, updateDocumentNonBlocking, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import type { Employee, UserProfile } from '@/lib/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { PlusCircle, User, ArrowLeft, UserPlus } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import AddJobTitleDialog from '@/components/job-titles/add-job-title-dialog';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/skeleton';
import ConvertToUserDialog from '@/components/employees/convert-to-user-dialog';

const employeeSchema = z.object({
  name: z.string().min(2, { message: 'Name must be at least 2 characters.' }),
  staffId: z.string().optional().or(z.literal('')),
  emiratesId: z.string().optional().or(z.literal('')),
  mobileNumber: z.string().min(10, { message: 'Mobile number must be at least 10 digits.' }),
  email: z.string().email({ message: 'Please enter a valid email address.' }).optional().or(z.literal('')),
  jobTitle: z.string().min(1, { message: 'Job title is required.' }),
  dateOfBirth: z.string().optional().or(z.literal('')),
  photoUrl: z.string().optional(),
  joiningType: z.enum(['Permanent', 'Temporary']).optional().or(z.literal('')),
  joiningDate: z.string().optional().or(z.literal('')),
});

export default function EditEmployeePage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ employeeId: string }>();
  const employeeId = params.employeeId;
  const { toast } = useToast();

  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [showAddJobTitleDialog, setShowAddJobTitleDialog] = useState(false);
  const [showConvertToUserDialog, setShowConvertToUserDialog] = useState(false);

  const employeeRef = useMemoFirebase(() => {
    if (!firestore || !employeeId) return null;
    return doc(firestore, 'employees', employeeId);
  }, [firestore, employeeId]);
  const { data: employee, isLoading: isLoadingEmployee } = useDoc<Employee>(employeeRef);
  
  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: users, isLoading: isLoadingUsers } = useCollection<UserProfile>(usersCollection);


  const jobTitlesCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'jobTitles');
  }, [firestore]);
  const { data: jobTitles, isLoading: isLoadingJobTitles } = useCollection<{name: string}>(jobTitlesCollection);


  const form = useForm<z.infer<typeof employeeSchema>>({
    resolver: zodResolver(employeeSchema),
    defaultValues: {
      name: '',
      staffId: '',
      emiratesId: '',
      mobileNumber: '',
      email: '',
      jobTitle: '',
      dateOfBirth: '',
      photoUrl: '',
      joiningType: '',
      joiningDate: '',
    },
  });
  
  const joiningType = form.watch('joiningType');

  useEffect(() => {
    if (joiningType === 'Temporary') {
      form.setValue('staffId', '');
    }
  }, [joiningType, form]);

  useEffect(() => {
    if (employee) {
        form.reset({
            name: employee.name,
            staffId: employee.staffId || '',
            emiratesId: employee.emiratesId || '',
            mobileNumber: employee.mobileNumber,
            email: employee.email || '',
            jobTitle: employee.jobTitle || 'Engineer',
            dateOfBirth: employee.dateOfBirth || '',
            photoUrl: employee.photoUrl || '',
            joiningType: employee.joiningType || '',
            joiningDate: employee.joiningDate || '',
        });
        setImagePreview(employee.photoUrl || null);
    }
  }, [employee, form]);

  const handleImageChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        setImagePreview(dataUrl);
        form.setValue('photoUrl', dataUrl);
      };
      reader.readAsDataURL(file);
    }
  };

  function onSubmit(values: z.infer<typeof employeeSchema>) {
    if (!firestore || !employee) return;
    const employeeDocRef = doc(firestore, 'employees', employee.id);
    
    const dataToUpdate = {
        ...values,
        joiningType: values.joiningType ? (values.joiningType as 'Permanent' | 'Temporary') : null,
        joiningDate: values.joiningDate || null,
    }

    updateDocumentNonBlocking(employeeDocRef, dataToUpdate);
    
    toast({
      title: 'Employee Updated',
      description: 'The employee details have been saved.',
    });
    router.push('/employees');
  }

  const isUser = users?.some(u => u.id === employee?.id);
  const isLoading = isLoadingEmployee || isLoadingUsers;

  if (isLoading) {
    return <div><Skeleton className="h-full w-full" /></div>
  }

  if (!employee) {
    return <div>Employee not found.</div>
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
            <Button variant="outline" size="icon" asChild>
                <Link href="/employees">
                    <ArrowLeft />
                    <span className="sr-only">Back to Employees</span>
                </Link>
            </Button>
            <div>
                <h1 className="text-2xl font-bold font-headline">Edit Employee</h1>
                <p className="text-muted-foreground">Update details for {employee.name}.</p>
            </div>
        </div>
        {!isUser && (
            <Button onClick={() => setShowConvertToUserDialog(true)}>
                <UserPlus />
                Convert to User
            </Button>
        )}
      </div>

      <Card>
        <CardContent className="pt-6">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <div className="flex flex-col items-center gap-4 pt-4">
                    <Avatar className="w-24 h-24">
                        <AvatarImage src={imagePreview || employee.photoUrl || undefined} />
                        <AvatarFallback className="text-3xl">
                            <User />
                        </AvatarFallback>
                    </Avatar>
                    <Input id="picture-edit" type="file" accept="image/*" onChange={handleImageChange} className="w-64" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Full Name</FormLabel>
                            <FormControl>
                            <Input placeholder="John Doe" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="joiningType"
                        render={({ field }) => (
                            <FormItem>
                            <FormLabel>Joining Type</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value || ''}>
                                <FormControl>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select joining type" />
                                </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                <SelectItem value="Permanent">Permanent</SelectItem>
                                <SelectItem value="Temporary">Temporary</SelectItem>
                                </SelectContent>
                            </Select>
                            <FormMessage />
                            </FormItem>
                        )}
                    />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                        control={form.control}
                        name="staffId"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Staff ID</FormLabel>
                            <FormControl>
                            <Input placeholder="e.g. 12345" {...field} disabled={joiningType === 'Temporary'} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                     <FormField
                        control={form.control}
                        name="joiningDate"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Joining Date</FormLabel>
                            <FormControl>
                            <Input type="date" {...field} value={field.value || ''} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                        control={form.control}
                        name="mobileNumber"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Mobile Number</FormLabel>
                            <FormControl>
                            <Input placeholder="123-456-7890" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="emiratesId"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Emirates ID</FormLabel>
                            <FormControl>
                            <Input placeholder="784-XXXX-XXXXXXX-X" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                        control={form.control}
                        name="jobTitle"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Job Title</FormLabel>
                                <div className="flex items-center gap-2">
                                    <Select onValueChange={field.onChange} value={field.value || ''}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Select a job title" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {isLoadingJobTitles ? (
                                            <SelectItem value="loading" disabled>Loading...</SelectItem>
                                            ) : (
                                            jobTitles?.map(jt => (
                                                <SelectItem key={jt.id} value={jt.name}>{jt.name}</SelectItem>
                                            ))
                                            )}
                                        </SelectContent>
                                    </Select>
                                    <Button variant="outline" size="icon" type="button" onClick={() => setShowAddJobTitleDialog(true)}>
                                        <PlusCircle className="h-4 w-4" />
                                    </Button>
                                </div>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="email"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Email (Optional)</FormLabel>
                            <FormControl>
                            <Input placeholder="john.doe@example.com" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <FormField
                        control={form.control}
                        name="dateOfBirth"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Date of Birth</FormLabel>
                            <FormControl>
                            <Input type="date" {...field} value={field.value || ''} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </div>
                <div className="flex justify-end pt-4">
                    <Button type="submit" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                    </Button>
                </div>
            </form>
          </Form>
        </CardContent>
      </Card>
      <AddJobTitleDialog
        open={showAddJobTitleDialog}
        onOpenChange={setShowAddJobTitleDialog}
        onJobTitleAdded={(newTitle) => {
          form.setValue('jobTitle', newTitle, { shouldValidate: true });
        }}
      />
      {employee && (
        <ConvertToUserDialog
            open={showConvertToUserDialog}
            onOpenChange={setShowConvertToUserDialog}
            employee={employee}
        />
      )}
    </div>
  );
}
