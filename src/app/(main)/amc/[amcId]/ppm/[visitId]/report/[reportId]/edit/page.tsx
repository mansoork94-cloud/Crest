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
import type { AMC, PPMReport, InspectionItemStatus } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import React from 'react';

const categoryOrder = [
  'Cameras', 
  'Access Points',
  'Storage And Accessibility', 
  'System & Software',
  'Active Devices',
  'Physical Infrastructure',
  'Printers',
  'Power & Environment',
  'Connectivity & Services'
];

const inspectionItemSchema = z.object({
  id: z.string(),
  category: z.string(),
  item: z.string(),
  status: z.enum(['OK', 'Needs Repair', 'Needs Replacement', 'N/A']),
  comment: z.string().optional(),
});

const ppmReportSchema = z.object({
  summary: z.string().optional(),
  clientRepresentativeName: z.string().min(1, 'Client Representative Name is required'),
  items: z.array(inspectionItemSchema),
});

const statuses: InspectionItemStatus[] = ['OK', 'Needs Repair', 'Needs Replacement', 'N/A'];

export default function EditPpmReportPage() {
  const params = useParams<{ amcId: string; visitId: string; reportId: string }>();
  const { amcId, visitId, reportId } = params;
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();

  const reportRef = useMemoFirebase(() => (firestore ? doc(firestore, 'ppm-reports', reportId) : null), [firestore, reportId]);
  const { data: report, isLoading: isReportLoading } = useDoc<PPMReport>(reportRef);

  const amcRef = useMemoFirebase(() => (firestore ? doc(firestore, 'amcs', amcId) : null), [firestore, amcId]);
  const { data: amc, isLoading: isAmcLoading } = useDoc<AMC>(amcRef);
  
  const visit = useMemo(() => amc?.ppmVisits?.find(v => v.id === visitId), [amc, visitId]);

  const form = useForm<z.infer<typeof ppmReportSchema>>({
    resolver: zodResolver(ppmReportSchema),
    defaultValues: {
      items: [],
      summary: '',
      clientRepresentativeName: '',
    },
  });

  useEffect(() => {
    if (report) {
      form.reset({
        items: report.items || [],
        summary: report.summary || '',
        clientRepresentativeName: report.clientRepresentativeName || '',
      });
    }
  }, [report, form]);

  const { fields } = useFieldArray({
    control: form.control,
    name: 'items',
  });

  const canEdit = useMemo(() => {
    // If any dependency is still loading, return null to signify "pending determination"
    if (isAuthLoading || isAmcLoading || isReportLoading) return null;
    
    // If loading is finished but data is missing
    if (!profile || !visit) return false;
    
    // System-wide roles
    if (profile.role === 'admin' || profile.role === 'manager') return true;
    
    // Visit-specific roles
    const visitMember = visit.members?.find(m => m.uid === profile.uid);
    if (!visitMember) return false;
    
    return visitMember.role === 'owner' || visitMember.role === 'editor';
  }, [profile, visit, isAuthLoading, isAmcLoading, isReportLoading]);
  
  useEffect(() => {
    // Only redirect if loading is definitely finished AND we have confirmed permission is false
    if (!isAuthLoading && !isAmcLoading && !isReportLoading && amc && canEdit === false) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to edit this report.',
      });
      router.push(`/amc/${amcId}/ppm/${visitId}/report/${reportId}`);
    }
  }, [canEdit, isAuthLoading, isAmcLoading, isReportLoading, amc, amcId, visitId, reportId, router, toast]);

  async function onSubmit(values: z.infer<typeof ppmReportSchema>) {
    if (!firestore || !report) return;

    const reportDocRef = doc(firestore, 'ppm-reports', report.id);

    const updatedReportData = {
      ...values,
      updatedAt: new Date().toISOString(),
    };
    
    updateDocumentNonBlocking(reportDocRef, updatedReportData);
    
    toast({
      title: 'PPM Report Updated',
      description: `The report has been saved successfully.`,
    });
    router.push(`/amc/${amcId}/ppm/${visitId}/report/${reportId}`);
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

  const isActuallyLoading = isAmcLoading || isReportLoading || isAuthLoading || canEdit === null;

  if (isActuallyLoading) {
    return <Skeleton className="h-screen w-full" />;
  }

  return (
    <>
      <Button variant="ghost" asChild className="mb-6">
        <Link href={`/amc/${amcId}/ppm/${visitId}/report/${reportId}`}>
          <ArrowLeft />
          Back to Report
        </Link>
      </Button>
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-headline text-2xl">Edit PPM Report</CardTitle>
              <CardDescription>For AMC: {amc?.name} | Visit Date: {visit?.scheduledDate}</CardDescription>
            </CardHeader>
          </Card>

          {sortedCategories.map((category) => (
            <div key={category} className="space-y-4">
              <h3 className="text-xl font-headline font-bold pl-1 uppercase tracking-widest text-primary border-b pb-1">{category}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {groupedItems[category].map((field) => (
                  <Card key={field.id} className="bg-muted/5 border shadow-sm group">
                    <CardContent className="p-4 flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-4">
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold truncate text-foreground/90">{field.item}</p>
                            <p className="text-[10px] text-muted-foreground uppercase font-medium mt-0.5">Status Check</p>
                        </div>
                        <div className="w-32 flex-shrink-0">
                          <FormField
                            control={form.control}
                            name={`items.${field.originalIndex}.status`}
                            render={({ field: selectField }) => (
                              <Select onValueChange={selectField.onChange} value={selectField.value}>
                                <FormControl>
                                  <SelectTrigger className="h-8 text-xs font-bold bg-background">
                                    <SelectValue />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {statuses.map(s => <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>)}
                                </SelectContent>
                              </Select>
                            )}
                          />
                        </div>
                      </div>
                      <FormField
                        control={form.control}
                        name={`items.${field.originalIndex}.comment`}
                        render={({ field: inputField }) => (
                          <Input 
                            {...inputField} 
                            value={inputField.value ?? ''} 
                            placeholder="Observations / Action Taken..." 
                            className="text-xs h-8 bg-background border-dashed focus-visible:border-solid" 
                          />
                        )}
                      />
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          ))}
          
           <Card>
                <CardHeader>
                    <CardTitle>Acknowledgement & Summary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                    <FormField
                        control={form.control}
                        name="clientRepresentativeName"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel>Client Representative Name</FormLabel>
                            <FormControl>
                                <Input placeholder="Name of person acknowledging the service" {...field} />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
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
