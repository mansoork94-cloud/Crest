'use client';

import { useState, useMemo } from 'react';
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
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { AMC, InspectionItemStatus } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';

const inspectionCategories = {
  'Cameras': [
    'Check camera is online',
    'Check camera view/focus',
    'Clean camera lens and housing',
    'Check for physical damage or corrosion',
    'Check camera wiring and connections',
    'The camera lens is clear and clean',
    'The number of cameras matches the number approved',
    'Field of view of the cameras are adjusted correctly',
    'There is no obstacle to the cameras’ field of view',
  ],
  'Storage And Accessibility': [
    'The recording status is up and running',
    'Check hard disk status',
    'Check time and date settings',
    'Check for physical damage',
    'Clean NVR/DVR unit',
  ],
  'System & Software': [
    'Check remote viewing access',
    'Check for software/firmware updates',
    'Backup system configuration',
  ],
};

const inspectionItemSchema = z.object({
  id: z.string(),
  category: z.string(),
  item: z.string(),
  status: z.enum(['OK', 'Needs Repair', 'Needs Replacement', 'N/A']),
  comment: z.string().optional(),
});

const ppmReportSchema = z.object({
  summary: z.string().optional(),
  items: z.array(inspectionItemSchema),
});

const statuses: InspectionItemStatus[] = ['OK', 'Needs Repair', 'Needs Replacement', 'N/A'];

export default function NewPpmReportPage() {
  const params = useParams<{ amcId: string; visitId: string }>();
  const { amcId, visitId } = params;
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();

  const amcRef = useMemoFirebase(() => (firestore ? doc(firestore, 'amcs', amcId) : null), [firestore, amcId]);
  const { data: amc, isLoading: isAmcLoading } = useDoc<AMC>(amcRef);
  const visit = useMemo(() => amc?.ppmVisits?.find(v => v.id === visitId), [amc, visitId]);

  const form = useForm<z.infer<typeof ppmReportSchema>>({
    resolver: zodResolver(ppmReportSchema),
    defaultValues: {
      items: Object.entries(inspectionCategories).flatMap(([category, items]) =>
        items.map(item => ({
          id: `item-${category.replace(/\s/g, '-')}-${item.replace(/\s/g, '-')}`,
          category,
          item,
          status: 'N/A' as const,
          comment: '',
        }))
      ),
      summary: '',
    },
  });

  const { fields } = useFieldArray({
    control: form.control,
    name: 'items',
  });

  async function onSubmit(values: z.infer<typeof ppmReportSchema>) {
    if (!firestore || !amc || !visit) return;

    try {
        const reportsCollectionRef = collection(firestore, 'ppm-reports');
        const reportDocRef = doc(reportsCollectionRef);
        const amcDocRef = doc(firestore, 'amcs', amcId);

        const newReportData = {
            ...values,
            id: reportDocRef.id,
            amcId: amc.id,
            visitId: visit.id,
            createdAt: new Date().toISOString(),
        };
        
        const updatedVisits = amc.ppmVisits?.map(v => 
            v.id === visitId ? { ...v, reportId: reportDocRef.id, status: 'Completed' as const, completionDate: new Date().toISOString().split('T')[0] } : v
        );

        const batch = writeBatch(firestore);
        batch.set(reportDocRef, newReportData);
        batch.update(amcDocRef, { ppmVisits: updatedVisits });
        
        await batch.commit();
        
        toast({
            title: 'PPM Report Created',
            description: `The report has been saved successfully.`,
        });
        router.push(`/amc/${amcId}/ppm/${visit.id}/report/${reportDocRef.id}`);

    } catch (error: any) {
        console.error("Error creating PPM report:", error);
        toast({
            variant: 'destructive',
            title: 'Error creating report',
            description: error.message || 'An unexpected error occurred.',
        });
    }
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

  if (isAmcLoading) {
    return <Skeleton className="h-screen w-full" />;
  }

  return (
    <>
      <Button variant="ghost" asChild className="mb-6">
        <Link href={`/amc/${amcId}`}>
          <ArrowLeft />
          Back to AMC
        </Link>
      </Button>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-headline text-2xl">New PPM Report</CardTitle>
              <CardDescription>For AMC: {amc?.name} | Visit Date: {visit?.scheduledDate}</CardDescription>
            </CardHeader>
          </Card>

          {Object.entries(groupedItems).map(([category, items]) => (
            <Card key={category}>
              <CardHeader>
                <CardTitle>{category}</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableBody>
                    {items.map((field) => (
                      <TableRow key={field.id}>
                        <TableCell className="font-medium w-1/3">{field.item}</TableCell>
                        <TableCell>
                           <FormField
                            control={form.control}
                            name={`items.${field.originalIndex}.status`}
                            render={({ field: selectField }) => (
                                <Select onValueChange={selectField.onChange} defaultValue={selectField.value}>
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
                                <Input {...inputField} placeholder="Add a comment..."/>
                            )}
                           />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ))}
          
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
                                <Textarea {...field} rows={5} placeholder="Provide a summary of the visit and any recommendations..." />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </CardContent>
                <CardFooter className="justify-end">
                    <Button type="submit" disabled={form.formState.isSubmitting}>
                        {form.formState.isSubmitting ? 'Saving...' : 'Save Report'}
                    </Button>
                </CardFooter>
            </Card>

        </form>
      </Form>
    </>
  );
}
