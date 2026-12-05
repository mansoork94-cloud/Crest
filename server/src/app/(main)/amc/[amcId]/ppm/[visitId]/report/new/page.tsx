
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
import { useFirestore, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, ClipboardList, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { AMC, InspectionItemStatus } from '@/lib/types';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import React from 'react';

const cctvCategories = {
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

const networkingCategories = {
  'Active Devices': [
    'Check Core Switch status and indicators',
    'Check Access/Edge Switch status',
    'Verify VLAN configurations',
    'Check port connectivity and link speeds',
    'Perform loop detection check',
  ],
  'Access Points': [
    'Check Access Point status and online connectivity',
    'Verify signal strength and coverage in key areas',
    'Test SSID broadcasting and client association',
    'Clean AP exterior and ensure secure mounting',
    'Check for interference or channel overlap issues',
    'Verify latest firmware version',
  ],
  'Physical Infrastructure': [
    'Check Rack/Cabinet cleanliness and cooling',
    'Verify Patch Panel labeling',
    'Check cable dressing and management',
    'Inspect fiber optic connections and patch cords',
  ],
  'Printers': [
    'Check printer connectivity and IP reachability',
    'Verify print quality with a test page',
    'Check toner/ink levels and document',
    'Inspect and clean paper trays and rollers',
    'Verify scan-to-email/folder functionality',
    'Check for latest firmware updates',
  ],
  'Power & Environment': [
    'Check UPS status and battery health',
    'Verify power redundancy',
    'Monitor server room/rack temperature',
  ],
  'Connectivity & Services': [
    'Perform Internet speed test',
    'Check VPN/Remote access status',
    'Verify DHCP/DNS service status',
    'Check firewall logs for critical errors',
  ]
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
  clientRepresentativeName: z.string().min(1, 'Client Representative Name is required'),
  items: z.array(inspectionItemSchema),
});

const statuses: InspectionItemStatus[] = ['OK', 'Needs Repair', 'Needs Replacement', 'N/A'];

export default function NewPpmReportPage() {
  const params = useParams<{ amcId: string; visitId: string }>();
  const { amcId, visitId } = params;
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();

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

  const canIssue = useMemo(() => {
    // If any dependency is still loading, return null to signify "pending determination"
    if (isAuthLoading || isAmcLoading) return null;
    
    // If loading is finished but data is missing
    if (!profile || !visit) return false;
    
    // System-wide roles (Admins and Managers can always issue)
    if (profile.role === 'admin' || profile.role === 'manager') return true;
    
    // Visit-specific roles (Owners and Editors can issue)
    const visitMember = visit.members?.find(m => m.uid === profile.uid);
    if (!visitMember) return false;
    
    return visitMember.role === 'owner' || visitMember.role === 'editor';
  }, [profile, visit, isAuthLoading, isAmcLoading]);

  useEffect(() => {
    // Only redirect if loading is definitely finished AND permission is definitively false
    if (!isAuthLoading && !isAmcLoading && amc && canIssue === false) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to issue this PPM report.',
      });
      router.push(`/amc/${amcId}`);
    }
  }, [canIssue, isAuthLoading, isAmcLoading, amc, router, amcId, toast]);

  useEffect(() => {
    if (amc) {
      let categories: Record<string, string[]> = {};
      
      if (amc.amcType === 'ADMCC') {
        categories = cctvCategories;
      } else {
        const siteType = amc.siteType || 'CCTV';
        if (siteType === 'Networking') {
          categories = networkingCategories;
        } else if (siteType === 'Both') {
          categories = { ...cctvCategories, ...networkingCategories };
        } else {
          categories = cctvCategories;
        }
      }

      const initialItems = Object.entries(categories).flatMap(([category, items]) =>
        items.map(item => ({
          id: `item-${category.replace(/\s/g, '-')}-${item.replace(/\s/g, '-')}`,
          category,
          item,
          status: 'N/A' as const,
          comment: '',
        }))
      );

      form.reset({
        items: initialItems,
        summary: '',
        clientRepresentativeName: '',
      });
    }
  }, [amc, form]);

  const { fields } = useFieldArray({
    control: form.control,
    name: 'items',
  });

  async function onSubmit(values: z.infer<typeof ppmReportSchema>) {
    if (!firestore || !amc || !visit || !canIssue || !profile) return;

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
            createdByUid: profile.uid,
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

  const sortedCategories = useMemo(() => {
    return Object.keys(groupedItems).sort((a, b) => {
      const indexA = categoryOrder.indexOf(a);
      const indexB = categoryOrder.indexOf(b);
      if (indexA === -1 && indexB === -1) return a.localeCompare(b);
      if (indexA === -1) return 1;
      if (indexB === -1) return -1;
      return indexA - indexB;
    });
  }, [groupedItems]);

  const isActuallyLoading = isAmcLoading || isAuthLoading || canIssue === null;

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
        title="New PPM Report"
        subtitle={`AMC: ${amc?.name || 'N/A'} • Visit Date: ${visit?.scheduledDate || 'N/A'}`}
        badge={amc?.amcType === 'ADMCC' ? 'CCTV' : (amc?.siteType || 'CCTV')}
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
                    <FormLabel className="text-xs font-semibold text-gray-700">Overall Summary &amp; Recommendations (Optional)</FormLabel>
                    <FormControl>
                      <Textarea {...field} rows={5} placeholder="Provide a summary of the visit and any recommendations..." className="text-xs rounded-lg border-gray-200" />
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
                {form.formState.isSubmitting ? 'Saving...' : 'Save Report'}
              </Button>
            </CardFooter>
          </Card>

        </form>
      </Form>
    </div>
  );
}
