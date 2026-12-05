
'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { useFirestore, addDocumentNonBlocking, useAuth } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Loader2, CalendarPlus } from 'lucide-react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { useEffect } from 'react';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

const leaveRequestSchema = z.object({
  startDate: z.string().min(1, { message: 'Please select a start date.' }),
  endDate: z.string().min(1, { message: 'Please select an end date.' }),
  reason: z.string().min(10, { message: 'Reason must be at least 10 characters.' }),
}).refine(data => new Date(data.endDate) >= new Date(data.startDate), {
    message: "End date cannot be before start date.",
    path: ["endDate"],
});

export default function RequestLeavePage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();

  useEffect(() => {
    if (!isAuthLoading && profile?.role === 'client') {
      router.push('/dashboard');
    }
  }, [profile, isAuthLoading, router]);

  const form = useForm<z.infer<typeof leaveRequestSchema>>({
    resolver: zodResolver(leaveRequestSchema),
    defaultValues: {
      startDate: '',
      endDate: '',
      reason: '',
    },
  });

  useLeavePrompt(form.formState.isDirty);

  async function onSubmit(values: z.infer<typeof leaveRequestSchema>) {
    if (!profile) {
      toast({ variant: 'destructive', title: 'Error', description: 'You must be logged in to submit a request.' });
      return;
    }

    try {
      const res = await fetch('/api/attendance/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestType: 'Leave',
          startDate: values.startDate,
          endDate: values.endDate,
          reason: values.reason,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || 'Could not submit leave request.');

      toast({
        title: 'Leave Request Submitted',
        description: `Your request has been submitted and ${json.notifiedAdmins ?? 0} admin/manager(s) were notified.`,
      });
      form.reset({}, { keepValues: true });
      router.push('/attendance?tab=requests');
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Submission Failed', description: err?.message || 'Error submitting request.' });
    }
  }

  if (isAuthLoading || profile?.role === 'client') {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Request Leave"
        subtitle="Fill out the form below to submit a time-off request for approval."
        icon={<CalendarPlus className="h-5 w-5" />}
        actions={
          <Button type="button" variant="outline" onClick={() => router.back()} className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/10 hover:bg-white/20 text-white border-white/20">
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            Back
          </Button>
        }
      />
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
              <CardTitle className="text-base font-bold text-gray-900">Leave Application</CardTitle>
              <CardDescription className="text-xs text-gray-500">
                  Fill out the form to request time off.
              </CardDescription>
          </CardHeader>
          <CardContent>
              <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <FormField
                              control={form.control}
                              name="startDate"
                              render={({ field }) => (
                              <FormItem>
                                  <FormLabel>Start Date</FormLabel>
                                  <FormControl>
                                      <Input type="date" {...field} />
                                  </FormControl>
                                  <FormMessage />
                              </FormItem>
                              )}
                          />
                          <FormField
                              control={form.control}
                              name="endDate"
                              render={({ field }) => (
                              <FormItem>
                                  <FormLabel>End Date</FormLabel>
                                  <FormControl>
                                      <Input type="date" {...field} />
                                  </FormControl>
                                  <FormMessage />
                              </FormItem>
                              )}
                          />
                      </div>
                      <FormField
                          control={form.control}
                          name="reason"
                          render={({ field }) => (
                          <FormItem>
                              <FormLabel>Reason for Leave</FormLabel>
                              <FormControl>
                                  <Textarea placeholder="Please provide a reason for your leave..." {...field} rows={4} />
                              </FormControl>
                              <FormMessage />
                          </FormItem>
                          )}
                      />
                      <div className="flex justify-end pt-4">
                          <Button type="submit" disabled={form.formState.isSubmitting}>
                              {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                              {form.formState.isSubmitting ? 'Saving Progress...' : 'Submit Request'}
                          </Button>
                      </div>
                  </form>
              </Form>
          </CardContent>
      </Card>
    </div>
  );
}
