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

const toolSchema = z.object({
  toolType: z.enum(['general', 'personal']),
  assetType: z.string().min(1, { message: 'Required' }),
  brand: z.string().optional(),
  modelNumber: z.string().optional(),
  quantity: z.coerce.number().optional(),
  assignedToUid: z.string().optional(),
}).refine(data => {
    if (data.toolType === 'personal') {
        return !!data.assignedToUid;
    }
    return true;
}, {
    message: 'Required',
    path: ['assignedToUid'],
});

const bulkToolsSchema = z.object({
    tools: z.array(toolSchema).min(1, 'Please add at least one tool.'),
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
    user.status === 'active' && (user.role === 'staff' || user.role === 'admin' || user.role === 'manager')
  ), [allUsers]);

  const form = useForm<z.infer<typeof bulkToolsSchema>>({
    resolver: zodResolver(bulkToolsSchema),
    defaultValues: {
      tools: [{
        toolType: 'general',
        assetType: '',
        brand: '',
        modelNumber: '',
        quantity: 1,
        assignedToUid: '',
      }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "tools"
  });
  
  const toolTypes = form.watch('tools');

  function onSubmit(values: z.infer<typeof bulkToolsSchema>) {
    if (!firestore) return;
    const batch = writeBatch(firestore);
    const generalToolsCollectionRef = collection(firestore, 'generalTools');

    values.tools.forEach(tool => {
        const docRef = doc(generalToolsCollectionRef);
        let dataToSave: any = { ...tool };
        
        if (tool.toolType === 'personal' && tool.assignedToUid) {
            const assignedUser = staffAndUsers.find(u => u.uid === tool.assignedToUid);
            dataToSave.assignedToName = assignedUser?.displayName || assignedUser?.email;
            dataToSave.quantity = 1;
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
                <CardTitle className="font-headline text-2xl">Add New Tools/Assets in Bulk</CardTitle>
                <CardDescription>
                    Use the table below to add multiple tools or assets at once.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                    <div className="rounded-md border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Type</TableHead>
                                    <TableHead>Assigned To</TableHead>
                                    <TableHead>Asset Type</TableHead>
                                    <TableHead>Brand</TableHead>
                                    <TableHead>Model Number</TableHead>
                                    <TableHead>Quantity</TableHead>
                                    <TableHead className="w-[50px]"></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {fields.map((field, index) => (
                                    <TableRow key={field.id}>
                                        <TableCell>
                                            <FormField
                                                control={form.control}
                                                name={`tools.${index}.toolType`}
                                                render={({ field }) => (
                                                    <FormItem>
                                                    <FormControl>
                                                        <RadioGroup
                                                            onValueChange={field.onChange}
                                                            value={field.value}
                                                            className="flex space-x-2"
                                                        >
                                                            <FormItem className="flex items-center space-x-1 space-y-0">
                                                                <FormControl><RadioGroupItem value="general" /></FormControl>
                                                                <FormLabel className="font-normal text-xs">General</FormLabel>
                                                            </FormItem>
                                                            <FormItem className="flex items-center space-x-1 space-y-0">
                                                                <FormControl><RadioGroupItem value="personal" /></FormControl>
                                                                <FormLabel className="font-normal text-xs">Personal</FormLabel>
                                                            </FormItem>
                                                        </RadioGroup>
                                                    </FormControl>
                                                    <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                        </TableCell>
                                        <TableCell>
                                            <FormField
                                                control={form.control}
                                                name={`tools.${index}.assignedToUid`}
                                                render={({ field }) => (
                                                <FormItem>
                                                    <Select onValueChange={field.onChange} value={field.value} disabled={isUsersLoading || toolTypes?.[index]?.toolType !== 'personal'}>
                                                        <FormControl>
                                                            <SelectTrigger>
                                                            <SelectValue placeholder={isUsersLoading ? "Loading..." : "Select a user"} />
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
                                                )}
                                            />
                                        </TableCell>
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
                                                            <Input type="number" {...field} disabled={toolTypes?.[index]?.toolType === 'personal'} />
                                                        </FormControl>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                        </TableCell>
                                        <TableCell>
                                            <Button variant="ghost" size="icon" onClick={() => remove(index)} disabled={fields.length <= 1}>
                                                <Trash2 className="h-4 w-4 text-destructive" />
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
                        onClick={() => append({ toolType: 'general', assetType: '', brand: '', modelNumber: '', quantity: 1, assignedToUid: '' })}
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
