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
import { useFirestore, updateDocumentNonBlocking, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import type { GeneralTool } from '@/lib/types';
import { useEffect } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

const generalToolSchema = z.object({
  assetType: z.string().min(1, { message: 'Asset type is required.' }),
  brand: z.string().optional(),
  modelNumber: z.string().optional(),
  quantity: z.coerce.number().optional(),
});

export default function EditGeneralToolPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const params = useParams<{ toolId: string }>();
  const { toolId } = params;
  const { toast } = useToast();

  const toolRef = useMemoFirebase(() => {
      if (!firestore) return null;
      return doc(firestore, 'generalTools', toolId);
  }, [firestore, toolId]);
  const { data: tool, isLoading } = useDoc<GeneralTool>(toolRef);

  const form = useForm<z.infer<typeof generalToolSchema>>({
    resolver: zodResolver(generalToolSchema),
    defaultValues: {},
  });
  
  useEffect(() => {
      if (tool) {
          form.reset(tool);
      }
  }, [tool, form]);

  function onSubmit(values: z.infer<typeof generalToolSchema>) {
    if (!firestore || !toolRef) return;

    updateDocumentNonBlocking(toolRef, values);
    
    toast({
      title: 'Tool/Asset Updated',
      description: `The tool/asset details have been updated.`,
    });
    router.push(`/tools-and-assets`);
  }

  if (isLoading) {
      return <Skeleton className="h-screen w-full" />
  }

  if (!tool) {
      return <div>Tool/Asset not found</div>
  }

  return (
    <Form {...form}>
        <Button variant="ghost" asChild className="mb-6">
            <Link href={`/tools-and-assets`}>
                <ArrowLeft />
                Back to Tools & Assets
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Edit Tool/Asset</CardTitle>
                <CardDescription>
                    Update details for {tool.assetType}.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField control={form.control} name="assetType" render={({ field }) => (
                            <FormItem><FormLabel>Asset Type</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="brand" render={({ field }) => (
                            <FormItem><FormLabel>Brand</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField control={form.control} name="modelNumber" render={({ field }) => (
                            <FormItem><FormLabel>Model Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={form.control} name="quantity" render={({ field }) => (
                            <FormItem><FormLabel>Quantity</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                    </div>
                    <div className="flex justify-end pt-4">
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    </Form>
  );
}
