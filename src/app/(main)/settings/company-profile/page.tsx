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
import { useFirestore, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { useEffect, type ChangeEvent, useState } from 'react';
import type { CompanyProfile } from '@/lib/types';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, FileImage, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

const companyProfileSchema = z.object({
  name: z.string().min(2, { message: 'Company name must be at least 2 characters.' }),
  logoUrl: z.string().optional().or(z.literal('')),
  faviconUrl: z.string().optional().or(z.literal('')),
  stampUrl: z.string().optional().or(z.literal('')),
  address: z.string().optional().or(z.literal('')),
  phone: z.string().optional().or(z.literal('')),
  email: z.string().email({ message: 'Please enter a valid email address.' }).optional().or(z.literal('')),
  website: z.string().url({ message: 'Please enter a valid URL.' }).optional().or(z.literal('')),
});

export default function CompanyProfilePage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();

  useEffect(() => {
    if (!isAuthLoading && profile && profile.role !== 'admin') {
      router.push('/dashboard');
    }
  }, [profile, isAuthLoading, router]);

  const companyProfileRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'companyProfile', 'main');
  }, [firestore]);
  const { data: companyProfile, isLoading: isProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  const form = useForm<z.infer<typeof companyProfileSchema>>({
    resolver: zodResolver(companyProfileSchema),
    defaultValues: {
      name: '',
      logoUrl: '',
      faviconUrl: '',
      stampUrl: '',
      address: '',
      phone: '',
      email: '',
      website: '',
    },
  });
  
  useLeavePrompt(form.formState.isDirty);
  
  const logoUrl = form.watch('logoUrl');
  const faviconUrl = form.watch('faviconUrl');
  const stampUrl = form.watch('stampUrl');

  useEffect(() => {
    if (companyProfile) {
      form.reset({
        name: companyProfile.name || '',
        logoUrl: companyProfile.logoUrl || '',
        faviconUrl: companyProfile.faviconUrl || '',
        stampUrl: companyProfile.stampUrl || '',
        address: companyProfile.address || '',
        phone: companyProfile.phone || '',
        email: companyProfile.email || '',
        website: companyProfile.website || '',
      });
    }
  }, [companyProfile, form]);
  
  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>, fieldName: 'logoUrl' | 'faviconUrl' | 'stampUrl', maxSizeKB: number) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > maxSizeKB * 1024) {
        toast({
          variant: 'destructive',
          title: 'Image too large',
          description: `Please upload an image smaller than ${maxSizeKB}KB.`,
        });
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') {
          form.setValue(fieldName, reader.result, { shouldDirty: true });
        }
      };
      reader.readAsDataURL(file);
    }
  };

  async function onSubmit(values: z.infer<typeof companyProfileSchema>) {
    if (!firestore || !companyProfileRef) return;
    
    try {
        // Artificial delay for Saving Progress visibility
        await new Promise(resolve => setTimeout(resolve, 800));
        await setDoc(companyProfileRef, values, { merge: true });
        toast({
          title: 'Company Profile Updated',
          description: 'Your company details have been saved.',
        });
        form.reset({}, { keepValues: true });
        router.push('/settings');
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Update Failed',
            description: error.message,
        });
    }
  }
  
  const isLoading = isProfileLoading || isAuthLoading;
  const canManage = profile?.role === 'admin';

  if (isLoading || !canManage) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-36 mb-6" />
        <Card>
          <CardHeader>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64 mt-2" />
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <div className="grid grid-cols-3 gap-4">
                <Skeleton className="h-24 w-24 rounded-full mx-auto" />
                <Skeleton className="h-24 w-24 rounded-full mx-auto" />
                <Skeleton className="h-24 w-24 rounded-full mx-auto" />
            </div>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/settings">
                <ArrowLeft />
                Back to Settings
            </Link>
        </Button>
        <Card>
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)}>
                    <CardHeader>
                        <CardTitle className="font-headline text-2xl">Company Profile</CardTitle>
                        <CardDescription>
                            Update your company's profile information and branding assets.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-8">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                            <div className="flex flex-col items-center text-center gap-4 p-4 border rounded-lg bg-muted/10">
                                <FormLabel className="font-bold uppercase text-[10px] tracking-widest text-muted-foreground">Company Logo</FormLabel>
                                <Avatar className="h-24 w-24 border">
                                    <AvatarImage src={logoUrl || undefined} alt={form.getValues('name')} className="object-contain" />
                                    <AvatarFallback>{form.getValues('name')?.charAt(0) || 'C'}</AvatarFallback>
                                </Avatar>
                                <Button variant="outline" size="sm" type="button" onClick={() => document.getElementById('logo-upload')?.click()}>
                                    Upload Logo
                                </Button>
                                <input 
                                    id="logo-upload"
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => handleImageUpload(e, 'logoUrl', 250)}
                                />
                                <p className="text-[10px] text-muted-foreground">Max: 250KB</p>
                            </div>

                             <div className="flex flex-col items-center text-center gap-4 p-4 border rounded-lg bg-muted/10">
                                <FormLabel className="font-bold uppercase text-[10px] tracking-widest text-muted-foreground">App Favicon</FormLabel>
                                <Avatar className="h-24 w-24 p-2 bg-white rounded-md border">
                                    <AvatarImage src={faviconUrl || undefined} alt="Favicon Preview" className="object-contain" />
                                    <AvatarFallback>ICO</AvatarFallback>
                                </Avatar>
                                <Button variant="outline" size="sm" type="button" onClick={() => document.getElementById('favicon-upload')?.click()}>
                                    Upload Favicon
                                </Button>
                                <input 
                                    id="favicon-upload"
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => handleImageUpload(e, 'faviconUrl', 50)}
                                />
                                <p className="text-[10px] text-muted-foreground">Max: 50KB</p>
                            </div>

                            <div className="flex flex-col items-center text-center gap-4 p-4 border rounded-lg bg-muted/10">
                                <FormLabel className="font-bold uppercase text-[10px] tracking-widest text-muted-foreground">Company Stamp</FormLabel>
                                <div className="h-24 w-24 flex items-center justify-center border rounded-md bg-white overflow-hidden p-1">
                                    {stampUrl ? (
                                        <img src={stampUrl} alt="Company Stamp" className="max-h-full max-w-full object-contain" />
                                    ) : (
                                        <FileImage className="h-8 w-8 text-muted-foreground/30" />
                                    )}
                                </div>
                                <Button variant="outline" size="sm" type="button" onClick={() => document.getElementById('stamp-upload')?.click()}>
                                    Upload Stamp
                                </Button>
                                <input 
                                    id="stamp-upload"
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => handleImageUpload(e, 'stampUrl', 250)}
                                />
                                <p className="text-[10px] text-muted-foreground">Max: 250KB</p>
                            </div>
                        </div>

                        <div className="space-y-6">
                            <FormField
                                control={form.control}
                                name="name"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Company Name</FormLabel>
                                    <FormControl>
                                    <Input placeholder="Your Company LLC" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={form.control}
                                    name="email"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Contact Email</FormLabel>
                                        <FormControl>
                                        <Input placeholder="contact@example.com" {...field} value={field.value ?? ''}/>
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="phone"
                                    render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Contact Phone</FormLabel>
                                        <FormControl>
                                        <Input placeholder="+1 234 567 890" {...field} value={field.value ?? ''}/>
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                    )}
                                />
                            </div>
                            <FormField
                                control={form.control}
                                name="address"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Address</FormLabel>
                                    <FormControl>
                                    <Input placeholder="123 Main St, Anytown, USA" {...field} value={field.value ?? ''}/>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="website"
                                render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Website</FormLabel>
                                    <FormControl>
                                    <Input placeholder="https://example.com" {...field} value={field.value ?? ''}/>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                                )}
                            />
                        </div>
                    </CardContent>
                    <CardFooter className="flex justify-end gap-2 border-t pt-6">
                        <Button type="button" variant="outline" asChild>
                            <Link href="/settings">Cancel</Link>
                        </Button>
                        <Button type="submit" disabled={form.formState.isSubmitting}>
                            {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {form.formState.isSubmitting ? 'Saving Progress...' : 'Save Changes'}
                        </Button>
                    </CardFooter>
                </form>
            </Form>
        </Card>
    </div>
  );
}
