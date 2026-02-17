'use client';

import { useState, useMemo, useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useFirestore, useDoc, useMemoFirebase, updateDocumentNonBlocking, useAuth } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { Inspection, InspectionItemStatus } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';

const categoryOrder = ['Cameras', 'Storage And Accessibility', 'System & Software'];

const inspectionItemSchema = z.object({
  id: z.string(),
  category: z.string(),
  item: z.string(),
  status: z.enum(['OK', 'Needs Repair', 'Needs Replacement', 'N/A']),
  comment: z.string().optional(),
});

const inspectionSchema = z.object({
  summary: z.string().optional(),
  items: z.array(inspectionItemSchema),
});

const statuses: InspectionItemStatus[] = ['OK', 'Needs Repair', 'Needs Replacement', 'N/A'];

export default function EditInspectionPage() {
  const params = useParams<{ inspectionId: string }>();
  const { inspectionId } = params;
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile } = useAuth();

  const inspectionRef = useMemoFirebase(() => (firestore ? doc(firestore, 'inspections', inspectionId) : null), [firestore, inspectionId]);
  const { data: inspection, isLoading: isInspectionLoading } = useDoc<Inspection>(inspectionRef);
  
  const form = useForm<z.infer<typeof inspectionSchema>>({
    resolver: zodResolver(inspectionSchema),
    defaultValues: {
      items: [],
      summary: '',
    },
  });

  useEffect(() => {
    if (inspection) {
      form.reset({
        items: inspection.items || [],
        summary: inspection.summary || '',
      });
    }
  }, [inspection, form]);

  const { fields } = useFieldArray({
    control: form.control,
    name: 'items',
  });

  const canEdit = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);
  
  useEffect(() => {
    if (!isInspectionLoading && !canEdit) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to edit this inspection.',
      });
      router.push(`/inspection/${inspectionId}`);
    }
  }, [canEdit, isInspectionLoading, inspectionId, router, toast]);

  async function onSubmit(values: z.infer<typeof inspectionSchema>) {
    if (!firestore || !inspection) return;

    const inspectionDocRef = doc(firestore, 'inspections', inspection.id);

    const updatedInspectionData = {
      ...inspection,
      ...values,
      updatedAt: new Date().toISOString(),
    };
    
    updateDocumentNonBlocking(inspectionDocRef, updatedInspectionData);
    
    toast({
      title: 'Inspection Report Updated',
      description: `The report has been saved successfully.`,
    });
    router.push(`/inspection/${inspectionId}`);
  }

  const groupedItems = useMemo(() => {
    return fields.reduce((acc, field, index) => {
      const category = field.category;
      if (!acc[category]) {
        acc[category] = [];
      }
      acc[category].push({ ...field, originalIndex: index });
      return acc;
    }, {} as Record<string, (typeof fields[0] & { originalIndex: number })[]>);
  }, [fields]);

  const sortedCategories = useMemo(() => {
      if(!groupedItems) return [];
      return Object.keys(groupedItems).sort((a, b) => {
          const indexA = categoryOrder.indexOf(a);
          const indexB = categoryOrder.indexOf(b);
          if (indexA === -1 && indexB === -1) return a.localeCompare(b);
          if (indexA === -1) return 1;
          if (indexB === -1) return -1;
          return indexA - indexB;
      });
  }, [groupedItems])

  const isLoading = isInspectionLoading;

  if (isLoading || !canEdit) {
    return <Skeleton className="h-screen w-full" />;
  }

  if (!inspection) return null;

  return (
    <>
      <Button variant="ghost" asChild className="mb-6">
        <Link href={`/inspection/${inspectionId}`}>
          <ArrowLeft />
          Back to Inspection
        </Link>
      </Button>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-headline text-2xl">Edit Inspection Report</CardTitle>
              <CardDescription>For {inspection.siteName} | Inspection Date: {inspection.date}</CardDescription>
            </CardHeader>
          </Card>

          {inspection.items.length > 0 ? sortedCategories.map((category) => (
            <Card key={category}>
              <CardHeader>
                <CardTitle>{category}</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableBody>
                    {groupedItems[category].map((field) => (
                      <TableRow key={field.id}>
                        <TableCell className="font-medium w-1/3">{field.item}</TableCell>
                        <TableCell>
                           <FormField
                            control={form.control}
                            name={`items.${field.originalIndex}.status`}
                            render={({ field: selectField }) => (
                                <Select onValueChange={selectField.onChange} value={selectField.value}>
                                    <FormControl>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                        {statuses.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            )}
                            />
                        </TableCell>
                        <TableCell>
                           <FormField
                            control={form.control}
                            name={`items.${field.originalIndex}.comment`}
                            render={({ field: inputField }) => (
                                <Input {...inputField} value={inputField.value ?? ''} placeholder="Add a comment..."/>
                            )}
                           />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )) : (
            <Card>
                <CardContent className="p-6 text-center text-muted-foreground">
                    No inspection checklist items found for this report type.
                </CardContent>
            </Card>
          )}
          
           <Card>
                <CardHeader>
                    <CardTitle>Summary</CardTitle>
                </CardHeader>
                <CardContent>
                    <FormField
                        control={form.control}
                        name="summary"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Overall Summary & Recommendations</FormLabel>
                            <FormControl>
                                <Textarea {...field} value={field.value ?? ''} rows={5} placeholder="Provide a summary of the visit and any recommendations..." />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </CardContent>
                <CardFooter className="justify-end">
                    <Button type="submit" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                    </Button>
                </CardFooter>
            </Card>

        </form>
      </Form>
    </>
  );
}
