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
import { useFirestore, addDocumentNonBlocking } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';

const generalToolSchema = z.object({
  assetType: z.string().min(1, { message: 'Asset type is required.' }),
  brand: z.string().optional(),
  modelNumber: z.string().optional(),
  quantity: z.coerce.number().optional(),
});

export default function NewGeneralToolPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();

  const form = useForm<z.infer<typeof generalToolSchema>>({
    resolver: zodResolver(generalToolSchema),
    defaultValues: {
      assetType: '',
      brand: '',
      modelNumber: '',
      quantity: undefined,
    },
  });

  function onSubmit(values: z.infer<typeof generalToolSchema>) {
    if (!firestore) return;

    const generalToolsCollectionRef = collection(firestore, 'generalTools');
    addDocumentNonBlocking(generalToolsCollectionRef, values);
    
    toast({
      title: 'Tool/Asset Added',
      description: `A new tool/asset has been added.`,
    });
    router.push('/tools-and-assets');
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
                <CardTitle className="font-headline text-2xl">Add New Tool/Asset</CardTitle>
                <CardDescription>
                    Fill in the details to add a new tool or asset.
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
                            {form.formState.isSubmitting ? 'Adding...' : 'Add Tool/Asset'}
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    </Form>
  );
}
