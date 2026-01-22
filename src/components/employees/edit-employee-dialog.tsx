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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  DialogDescription,
} from '@/components/ui/dialog';
import { useFirestore, updateDocumentNonBlocking, useCollection, useMemoFirebase } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { useEffect, useState } from 'react';
import type { Employee } from '@/lib/types';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { PlusCircle, User } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import AddJobTitleDialog from '@/components/job-titles/add-job-title-dialog';

const employeeSchema = z.object({
  name: z.string().min(2, { message: 'Name must be at least 2 characters.' }),
  staffId: z.string().optional().or(z.literal('')),
  emiratesId: z.string().optional().or(z.literal('')),
  mobileNumber: z.string().min(10, { message: 'Mobile number must be at least 10 digits.' }),
  email: z.string().email({ message: 'Please enter a valid email address.' }).optional().or(z.literal('')),
  jobTitle: z.string().min(1, { message: 'Job title is required.' }),
  dateOfBirth: z.string().optional().or(z.literal('')),
  photoUrl: z.string().optional(),
});

interface EditEmployeeDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    employee: Employee;
}

export default function EditEmployeeDialog({ open, onOpenChange, employee }: EditEmployeeDialogProps) {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [showAddJobTitleDialog, setShowAddJobTitleDialog] = useState(false);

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
    },
  });
  
  useEffect(() => {
    if (employee && open) {
        form.reset({
            name: employee.name,
            staffId: employee.staffId || '',
            emiratesId: employee.emiratesId || '',
            mobileNumber: employee.mobileNumber,
            email: employee.email || '',
            jobTitle: employee.jobTitle,
            dateOfBirth: employee.dateOfBirth || '',
            photoUrl: employee.photoUrl || '',
        });
        setImagePreview(employee.photoUrl || null);
    }
  }, [employee, open, form]);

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
    if (!firestore) return;
    const employeeDocRef = doc(firestore, 'employees', employee.id);
    
    updateDocumentNonBlocking(employeeDocRef, values);
    
    toast({
      title: 'Employee Updated',
      description: `${values.name} has been updated.`,
    });
    onOpenChange(false);
  }

  return (
    <>
        <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
            <DialogHeader>
            <DialogTitle className="font-headline text-2xl">Edit Employee</DialogTitle>
            <DialogDescription>Update details for {employee.name}.</DialogDescription>
            </DialogHeader>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
                    <div className="flex flex-col items-center gap-4">
                        <Avatar className="w-24 h-24">
                            <AvatarImage src={imagePreview || employee.photoUrl || undefined} />
                            <AvatarFallback className="text-3xl">
                                <User />
                            </AvatarFallback>
                        </Avatar>
                        <Input id="picture-edit" type="file" accept="image/*" onChange={handleImageChange} className="w-auto" />
                    </div>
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
                    <div className="grid grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="staffId"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Staff ID</FormLabel>
                                <FormControl>
                                <Input placeholder="e.g. 12345" {...field} />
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
                    <div className="grid grid-cols-2 gap-4">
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
                    <div className="grid grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="jobTitle"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Job Title</FormLabel>
                                    <div className="flex items-center gap-2">
                                        <Select onValueChange={field.onChange} value={field.value}>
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
                            name="dateOfBirth"
                            render={({ field }) => (
                            <FormItem>
                                <FormLabel>Date of Birth</FormLabel>
                                <FormControl>
                                <Input type="date" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                            )}
                        />
                    </div>
                    <DialogFooter className="pt-4">
                        <DialogClose asChild>
                            <Button variant="outline">Cancel</Button>
                        </DialogClose>
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                        </Button>
                    </DialogFooter>
                </form>
            </Form>
        </DialogContent>
        </Dialog>
        <AddJobTitleDialog open={showAddJobTitleDialog} onOpenChange={setShowAddJobTitleDialog} />
    </>
  );
}
