
'use client';

import { useState, useMemo, useEffect } from 'react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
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
import { ArrowLeft, ClipboardList, Loader2 } from 'lucide-react';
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
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Edit PPM Report"
        subtitle={`AMC: ${amc?.name || 'N/A'} • Visit Date: ${visit?.scheduledDate || 'N/A'}`}
        badge="Editing"
        icon={<ClipboardList className="h-5 w-5" />}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.back()}
            className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            Back
          </Button>
        }
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          {sortedCategories.map((category) => (
            <Card key={category} className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
              <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
                <CardTitle className="text-sm font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-[#52ab76]" />
                  {category}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 sm:p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {groupedItems[category].map((field) => (
                    <Card key={field.id} className="bg-gray-50/40 border border-gray-100 shadow-2xs rounded-xl group">
                      <CardContent className="p-4 flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-4">
                          <div className="min-w-0 flex-1">
                              <p className="text-xs sm:text-sm font-bold truncate text-gray-900">{field.item}</p>
                              <p className="text-[10px] text-gray-400 uppercase font-semibold tracking-wider mt-0.5">Status Check</p>
                          </div>
                          <div className="w-32 flex-shrink-0">
                            <FormField
                              control={form.control}
                              name={`items.${field.originalIndex}.status`}
                              render={({ field: selectField }) => (
                                <Select onValueChange={selectField.onChange} value={selectField.value}>
                                  <FormControl>
                                    <SelectTrigger className="h-8 text-xs font-bold bg-white rounded-lg border-gray-200">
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
                              className="text-xs h-8 bg-white border-dashed border-gray-200 focus-visible:border-solid rounded-lg" 
                            />
                          )}
                        />
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
          
           <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
                <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-5 sm:px-6">
                    <CardTitle className="text-base font-bold text-gray-900">Acknowledgement &amp; Summary</CardTitle>
                    <CardDescription className="text-xs text-gray-500">Client representative sign-off and visit recommendations.</CardDescription>
                </CardHeader>
                <CardContent className="p-5 sm:p-6 space-y-5">
                    <FormField
                        control={form.control}
                        name="clientRepresentativeName"
                        render={({ field }) => (
                        <FormItem>
                            <FormLabel className="text-xs font-semibold text-gray-700">Client Representative Name</FormLabel>
                            <FormControl>
                                <Input placeholder="Name of person acknowledging the service" {...field} className="h-9 text-xs rounded-lg border-gray-200" />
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
                            <FormLabel className="text-xs font-semibold text-gray-700">Overall Summary &amp; Recommendations</FormLabel>
                            <FormControl>
                                <Textarea {...field} value={field.value ?? ''} rows={5} placeholder="Provide a summary of the visit and any recommendations..." className="text-xs rounded-lg border-gray-200" />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                        )}
                    />
                </CardContent>
                <CardFooter className="bg-[#fafcfb] border-t border-gray-100 py-3.5 px-5 sm:px-6 justify-end gap-3">
                    <Button type="button" variant="outline" size="sm" onClick={() => router.back()} className="h-9 text-xs font-semibold rounded-lg border-gray-200">
                      Cancel
                    </Button>
                    <Button type="submit" disabled={form.formState.isSubmitting} className="h-9 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs">
                        {form.formState.isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                        {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                    </Button>
                </CardFooter>
            </Card>

        </form>
      </Form>
    </div>
  );
}
