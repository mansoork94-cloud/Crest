'use client';

import { useForm, useFieldArray } from 'react-hook-form';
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
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, writeBatch, doc } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft, PlusCircle, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useMemo } from 'react';
import type { UserProfile } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

const toolRowSchema = z.object({
  assetType: z.string().min(1, { message: 'Required' }),
  brand: z.string().optional(),
  modelNumber: z.string().optional(),
  quantity: z.coerce.number().min(1, { message: 'Minimum 1' }),
  description: z.string().optional(),
});

const bulkToolsSchema = z.object({
  toolType: z.enum(['general', 'personal']),
  assignedToUid: z.string().optional(),
  tools: z.array(toolRowSchema).min(1, 'Please add at least one tool.'),
}).refine(data => {
    if (data.toolType === 'personal' && !data.assignedToUid) {
        return false;
    }
    return true;
}, {
    message: 'Please assign to a user for personal assets.',
    path: ['assignedToUid'],
});


export default function NewGeneralToolPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();

  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const staffAndUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && (user.role === 'staff' || user.role === 'admin' || user.role === 'manager' || user.role === 'sales')
  ), [allUsers]);

  const form = useForm<z.infer<typeof bulkToolsSchema>>({
    resolver: zodResolver(bulkToolsSchema),
    defaultValues: {
      toolType: 'general',
      assignedToUid: '',
      tools: [{
        assetType: '',
        brand: '',
        modelNumber: '',
        quantity: 1,
        description: '',
      }],
    },
  });

  useLeavePrompt(form.formState.isDirty);

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "tools"
  });

  const toolType = form.watch('toolType');

  function onSubmit(values: z.infer<typeof bulkToolsSchema>) {
    if (!firestore) return;
    const batch = writeBatch(firestore);
    const generalToolsCollectionRef = collection(firestore, 'generalTools');
    const now = new Date().toISOString();

    values.tools.forEach(tool => {
        const docRef = doc(generalToolsCollectionRef);
        let dataToSave: any = { 
            ...tool,
            toolType: values.toolType,
            createdAt: now,
         };
        
        if (values.toolType === 'personal' && values.assignedToUid) {
            const assignedUser = staffAndUsers.find(u => u.uid === values.assignedToUid);
            dataToSave.assignedToUid = values.assignedToUid;
            dataToSave.assignedToName = assignedUser?.displayName || assignedUser?.email;
        } else {
            dataToSave.assignedToUid = null;
            dataToSave.assignedToName = null;
        }
        batch.set(docRef, dataToSave);
    });
    
    batch.commit().then(() => {
        toast({
          title: 'Tools/Assets Added',
          description: `${values.tools.length} new items have been added.`,
        });
        form.reset({}, { keepValues: true });
        router.push('/tools-and-assets');
    }).catch(error => {
        toast({
            variant: 'destructive',
            title: 'Error adding items',
            description: error.message,
        })
    })
  }

  return (
    <Form {...form}>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/tools-and-assets">
                <ArrowLeft />
                Back to Tools & Assets
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <div className="flex justify-between items-center">
                    <div>
                        <CardTitle className="font-headline text-2xl">Add New Tools/Assets in Bulk</CardTitle>
                        <CardDescription>
                            Use the table below to add multiple tools or assets at once.
                        </CardDescription>
                    </div>
                </div>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                        <FormField
                            control={form.control}
                            name="toolType"
                            render={({ field }) => (
                                <FormItem className="space-y-3">
                                <FormLabel>Select Tool Type</FormLabel>
                                <FormControl>
                                    <RadioGroup
                                        onValueChange={field.onChange}
                                        value={field.value}
                                        className="flex space-x-4 pt-2"
                                    >
                                    <FormItem className="flex items-center space-x-3 space-y-0">
                                        <FormControl>
                                        <RadioGroupItem value="general" />
                                        </FormControl>
                                        <FormLabel className="font-normal">
                                        General Tool
                                        </FormLabel>
                                    </FormItem>
                                    <FormItem className="flex items-center space-x-3 space-y-0">
                                        <FormControl>
                                        <RadioGroupItem value="personal" />
                                        </FormControl>
                                        <FormLabel className="font-normal">
                                        Personal Asset
                                        </FormLabel>
                                    </FormItem>
                                    </RadioGroup>
                                </FormControl>
                                <FormMessage />
                                </FormItem>
                            )}
                        />
                        {toolType === 'personal' && (
                          <FormField control={form.control} name="assignedToUid" render={({ field }) => (
                              <FormItem>
                                <FormLabel>Assign to User</FormLabel>
                                <Select onValueChange={field.onChange} value={field.value} disabled={isUsersLoading}>
                                  <FormControl>
                                    <SelectTrigger>
                                      <SelectValue placeholder={isUsersLoading ? "Loading users..." : "Select a user"} />
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    {staffAndUsers.map(user => (
                                      <SelectItem key={user.uid} value={user.uid}>{user.displayName || user.email}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <FormMessage />
                              </FormItem>
                          )} />
                        )}
                    </div>
                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Asset Type</TableHead>
                                    <TableHead>Brand</TableHead>
                                    <TableHead>Model Number</TableHead>
                                    <TableHead>Quantity</TableHead>
                                    <TableHead>Description</TableHead>
                                    <TableHead className="w-[50px]"></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {fields.map((field, index) => (
                                    <TableRow key={field.id}>
                                        <TableCell>
                                            <FormField control={form.control} name={`tools.${index}.assetType`} render={({ field }) => (<FormItem><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`tools.${index}.brand`} render={({ field }) => (<FormItem><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`tools.${index}.modelNumber`} render={({ field }) => (<FormItem><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <FormField
                                                control={form.control}
                                                name={`tools.${index}.quantity`}
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormControl>
                                                            <Input 
                                                                type="number" 
                                                                min="1"
                                                                {...field}
                                                                className="w-20"
                                                            />
                                                        </FormControl>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                        </TableCell>
                                        <TableCell>
                                            <FormField control={form.control} name={`tools.${index}.description`} render={({ field }) => (<FormItem><FormControl><Input {...field} placeholder="Notes..." /></FormControl><FormMessage /></FormItem>)} />
                                        </TableCell>
                                        <TableCell>
                                            <Button variant="ghost" size="icon" type="button" onClick={() => remove(index)} disabled={fields.length <= 1}>
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => append({ assetType: '', brand: '', modelNumber: '', quantity: 1, description: '' })}
                    >
                        <PlusCircle className="mr-2 h-4 w-4" />
                        Add Row
                    </Button>
                    <div className="flex justify-end pt-4">
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? 'Adding...' : 'Add All Tools/Assets'}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    </Form>
  );
}
