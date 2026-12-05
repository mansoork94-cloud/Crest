'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { useFieldArray, useForm } from 'react-hook-form';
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
import { useFirestore, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { usePermissionMatrix } from '@/hooks/use-permission-matrix';
import { doc } from 'firebase/firestore';
import { useEffect, type ChangeEvent } from 'react';
import type { CompanyProfile } from '@/lib/types';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Building2, FileImage, Globe, Landmark, Loader2, MapPin, Plus, Save, ShieldCheck, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

const companyBranchSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, { message: 'Branch name is required.' }),
  code: z.string().optional().or(z.literal('')),
  city: z.string().optional().or(z.literal('')),
  address: z.string().optional().or(z.literal('')),
  phone: z.string().optional().or(z.literal('')),
  email: z.string().optional().or(z.literal('')),
  manager: z.string().optional().or(z.literal('')),
});

const companyProfileSchema = z.object({
  name: z.string().min(2, { message: 'Company name must be at least 2 characters.' }),
  tagline: z.string().optional().or(z.literal('')),
  about: z.string().optional().or(z.literal('')),
  logoUrl: z.string().optional().or(z.literal('')),
  faviconUrl: z.string().optional().or(z.literal('')),
  stampUrl: z.string().optional().or(z.literal('')),
  address: z.string().optional().or(z.literal('')),
  poBox: z.string().optional().or(z.literal('')),
  city: z.string().optional().or(z.literal('')),
  country: z.string().optional().or(z.literal('')),
  phone: z.string().optional().or(z.literal('')),
  mobile: z.string().optional().or(z.literal('')),
  email: z.string().email({ message: 'Please enter a valid email address.' }).optional().or(z.literal('')),
  website: z.string().optional().or(z.literal('')),
  tradeLicenseNo: z.string().optional().or(z.literal('')),
  trnNumber: z.string().optional().or(z.literal('')),
  mccLicenseNo: z.string().optional().or(z.literal('')),
  bankName: z.string().optional().or(z.literal('')),
  bankAccountName: z.string().optional().or(z.literal('')),
  bankAccountNumber: z.string().optional().or(z.literal('')),
  iban: z.string().optional().or(z.literal('')),
  branches: z.array(companyBranchSchema).optional().default([]),
});

type CompanyProfileFormValues = z.infer<typeof companyProfileSchema>;

export default function CompanyProfilePage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { hasAccess, isLoading: isPermissionsLoading } = usePermissionMatrix();
  const canAccess = profile?.role === 'admin' || hasAccess('settings_company_profile');

  useEffect(() => {
    if (!isAuthLoading && !isPermissionsLoading && profile && !canAccess) {
      router.push('/dashboard');
    }
  }, [profile, isAuthLoading, isPermissionsLoading, canAccess, router]);

  const companyProfileRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'companyProfile', 'main');
  }, [firestore]);
  const { data: companyProfile, isLoading: isProfileLoading } = useDoc<CompanyProfile>(companyProfileRef);

  const form = useForm<CompanyProfileFormValues>({
    resolver: zodResolver(companyProfileSchema),
    defaultValues: {
      name: '',
      tagline: '',
      about: '',
      logoUrl: '',
      faviconUrl: '',
      stampUrl: '',
      address: '',
      poBox: '',
      city: '',
      country: '',
      phone: '',
      mobile: '',
      email: '',
      website: '',
      tradeLicenseNo: '',
      trnNumber: '',
      mccLicenseNo: '',
      bankName: '',
      bankAccountName: '',
      bankAccountNumber: '',
      iban: '',
      branches: [],
    },
  });

  const { fields: branchFields, append: appendBranch, remove: removeBranch } = useFieldArray({
    control: form.control,
    name: 'branches',
  });

  useLeavePrompt(form.formState.isDirty);

  const logoUrl = form.watch('logoUrl');
  const faviconUrl = form.watch('faviconUrl');
  const stampUrl = form.watch('stampUrl');

  useEffect(() => {
    if (companyProfile) {
      form.reset({
        name: companyProfile.name || '',
        tagline: companyProfile.tagline || '',
        about: companyProfile.about || '',
        logoUrl: companyProfile.logoUrl || '',
        faviconUrl: companyProfile.faviconUrl || '',
        stampUrl: companyProfile.stampUrl || '',
        address: companyProfile.address || '',
        poBox: companyProfile.poBox || '',
        city: companyProfile.city || '',
        country: companyProfile.country || '',
        phone: companyProfile.phone || '',
        mobile: companyProfile.mobile || '',
        email: companyProfile.email || '',
        website: companyProfile.website || '',
        tradeLicenseNo: companyProfile.tradeLicenseNo || '',
        trnNumber: companyProfile.trnNumber || '',
        mccLicenseNo: companyProfile.mccLicenseNo || '',
        bankName: companyProfile.bankName || '',
        bankAccountName: companyProfile.bankAccountName || '',
        bankAccountNumber: companyProfile.bankAccountNumber || '',
        iban: companyProfile.iban || '',
        branches: Array.isArray((companyProfile as any).branches)
          ? (companyProfile as any).branches.map((b: any, idx: number) => ({
              id: b?.id || `branch-${idx + 1}`,
              name: b?.name || '',
              code: b?.code || '',
              city: b?.city || '',
              address: b?.address || '',
              phone: b?.phone || '',
              email: b?.email || '',
              manager: b?.manager || '',
            }))
          : [],
      });
    }
  }, [companyProfile, form]);

  const handleImageUpload = (
    e: ChangeEvent<HTMLInputElement>,
    fieldName: 'logoUrl' | 'faviconUrl' | 'stampUrl',
    maxSizeKB: number
  ) => {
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

  async function onSubmit(values: CompanyProfileFormValues) {
    try {
      const res = await fetch('/api/db/companyProfile/main', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `Failed to save company profile (HTTP ${res.status})`);
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('db-mutated', { detail: { collection: 'companyProfile' } }));
      }

      toast({
        title: 'Company Profile Updated',
        description: 'Your company details and branding assets have been saved.',
      });
      form.reset(values);
      router.push('/settings');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Update Failed',
        description: error?.message || 'Could not save company profile.',
      });
    }
  }

  const isLoading = isProfileLoading || isAuthLoading;
  const canManage = profile?.role === 'admin';

  if (isLoading || !canManage) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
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
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Company Profile"
        subtitle="Manage your company identity, branding assets, licensing, contact information, and billing details."
        badge={companyProfile?.name ? 'Configured' : 'Setup'}
        icon={<Building2 className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="outline"
              asChild
              className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 text-white border-white/20 hover:bg-white/20 hover:text-white"
            >
              <Link href="/settings">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Back to Settings
              </Link>
            </Button>
            <Button
              type="submit"
              form="company-profile-form"
              disabled={form.formState.isSubmitting}
              className="rounded-xl h-9 px-4 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs"
            >
              {form.formState.isSubmitting ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-3.5 w-3.5" />
              )}
              {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
            </Button>
          </>
        }
      />

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <Form {...form}>
          <form id="company-profile-form" onSubmit={form.handleSubmit(onSubmit)}>
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
              <CardTitle className="text-base font-bold text-[#2e5b3e]">Company Details &amp; Branding</CardTitle>
              <CardDescription className="text-xs text-gray-500">
                Assets and registration fields appear across generated PDF reports and mobile applications.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-8 pt-6">
              {/* Branding Assets */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="flex flex-col items-center text-center gap-3 p-4 border rounded-xl bg-muted/10">
                  <FormLabel className="font-bold uppercase text-[10px] tracking-widest text-muted-foreground">Company Logo</FormLabel>
                  <Avatar className="h-24 w-24 border bg-white rounded-xl">
                    <AvatarImage src={logoUrl || undefined} alt={form.getValues('name')} className="object-contain p-1" />
                    <AvatarFallback className="rounded-xl">{form.getValues('name')?.charAt(0) || 'C'}</AvatarFallback>
                  </Avatar>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" type="button" onClick={() => document.getElementById('logo-upload')?.click()}>
                      Upload Logo
                    </Button>
                    {logoUrl && (
                      <Button
                        variant="ghost"
                        size="icon"
                        type="button"
                        className="h-8 w-8 text-destructive"
                        onClick={() => form.setValue('logoUrl', '', { shouldDirty: true })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                  <input
                    id="logo-upload"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImageUpload(e, 'logoUrl', 500)}
                  />
                  <p className="text-[10px] text-muted-foreground">Max: 500KB • Shown in web reports & mobile app</p>
                </div>

                <div className="flex flex-col items-center text-center gap-3 p-4 border rounded-xl bg-muted/10">
                  <FormLabel className="font-bold uppercase text-[10px] tracking-widest text-muted-foreground">App Favicon</FormLabel>
                  <Avatar className="h-24 w-24 p-2 bg-white rounded-xl border">
                    <AvatarImage src={faviconUrl || undefined} alt="Favicon Preview" className="object-contain" />
                    <AvatarFallback className="rounded-xl">ICO</AvatarFallback>
                  </Avatar>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" type="button" onClick={() => document.getElementById('favicon-upload')?.click()}>
                      Upload Favicon
                    </Button>
                    {faviconUrl && (
                      <Button
                        variant="ghost"
                        size="icon"
                        type="button"
                        className="h-8 w-8 text-destructive"
                        onClick={() => form.setValue('faviconUrl', '', { shouldDirty: true })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                  <input
                    id="favicon-upload"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImageUpload(e, 'faviconUrl', 100)}
                  />
                  <p className="text-[10px] text-muted-foreground">Max: 100KB</p>
                </div>

                <div className="flex flex-col items-center text-center gap-3 p-4 border rounded-xl bg-muted/10">
                  <FormLabel className="font-bold uppercase text-[10px] tracking-widest text-muted-foreground">Company Stamp</FormLabel>
                  <div className="h-24 w-24 flex items-center justify-center border rounded-xl bg-white overflow-hidden p-1">
                    {stampUrl ? (
                      <img src={stampUrl} alt="Company Stamp" className="max-h-full max-w-full object-contain" />
                    ) : (
                      <FileImage className="h-8 w-8 text-muted-foreground/30" />
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" type="button" onClick={() => document.getElementById('stamp-upload')?.click()}>
                      Upload Stamp
                    </Button>
                    {stampUrl && (
                      <Button
                        variant="ghost"
                        size="icon"
                        type="button"
                        className="h-8 w-8 text-destructive"
                        onClick={() => form.setValue('stampUrl', '', { shouldDirty: true })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                  <input
                    id="stamp-upload"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleImageUpload(e, 'stampUrl', 500)}
                  />
                  <p className="text-[10px] text-muted-foreground">Max: 500KB</p>
                </div>
              </div>

              {/* Section 1: Company Identity & Detailed Profile */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                  <Building2 className="h-4 w-4 text-[#52ab76]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">1. Company Identity & Detailed Profile</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Company Name *</FormLabel>
                        <FormControl>
                          <Input placeholder="Crest Project Solutions LLC" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="tagline"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Tagline / Slogan</FormLabel>
                        <FormControl>
                          <Input placeholder="Integrated Security & ELV Engineering" {...field} value={field.value ?? ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="about"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Detailed Company Profile / About Us</FormLabel>
                      <FormControl>
                        <Textarea
                          rows={4}
                          placeholder="Describe your company services, specializations, certifications, and core capabilities..."
                          {...field}
                          value={field.value ?? ''}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Section 2: Legal & Licensing */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                  <ShieldCheck className="h-4 w-4 text-[#52ab76]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">2. Legal & Licensing</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="tradeLicenseNo"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Trade License / Reg. No.</FormLabel>
                        <FormControl>
                          <Input placeholder="CN-1234567" {...field} value={field.value ?? ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="trnNumber"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>TRN / Tax Registration No.</FormLabel>
                        <FormControl>
                          <Input placeholder="100XXXXXXXXXXXX" {...field} value={field.value ?? ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="mccLicenseNo"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>MCC / SIRA License No.</FormLabel>
                        <FormControl>
                          <Input placeholder="MCC-XXXX" {...field} value={field.value ?? ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 3: Contact & Location */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                  <Globe className="h-4 w-4 text-[#52ab76]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">3. Contact & Location</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Contact Email</FormLabel>
                        <FormControl>
                          <Input placeholder="info@crestsolutions.ae" {...field} value={field.value ?? ''} />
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
                          <Input placeholder="https://crestsolutions.ae" {...field} value={field.value ?? ''} />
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
                        <FormLabel>Office Phone</FormLabel>
                        <FormControl>
                          <Input placeholder="+971 2 XXX XXXX" {...field} value={field.value ?? ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="mobile"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Mobile / Hotline</FormLabel>
                        <FormControl>
                          <Input placeholder="+971 50 XXX XXXX" {...field} value={field.value ?? ''} />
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
                      <FormLabel>Street Address / Office Location</FormLabel>
                      <FormControl>
                        <Input placeholder="Building, Floor, Street, Area" {...field} value={field.value ?? ''} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="poBox"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>P.O. Box</FormLabel>
                        <FormControl>
                          <Input placeholder="P.O. Box 12345" {...field} value={field.value ?? ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="city"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>City / Emirate</FormLabel>
                        <FormControl>
                          <Input placeholder="Abu Dhabi" {...field} value={field.value ?? ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="country"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Country</FormLabel>
                        <FormControl>
                          <Input placeholder="United Arab Emirates" {...field} value={field.value ?? ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 4: Bank & Billing Details */}
              <div className="space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100">
                  <Landmark className="h-4 w-4 text-[#52ab76]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">4. Bank & Billing Details (Optional)</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="bankName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Bank Name</FormLabel>
                        <FormControl>
                          <Input placeholder="First Abu Dhabi Bank (FAB)" {...field} value={field.value ?? ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="bankAccountName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Account Name</FormLabel>
                        <FormControl>
                          <Input placeholder="Crest Project Solutions LLC" {...field} value={field.value ?? ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="bankAccountNumber"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Account Number</FormLabel>
                        <FormControl>
                          <Input placeholder="Account number" {...field} value={field.value ?? ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="iban"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>IBAN</FormLabel>
                        <FormControl>
                          <Input placeholder="AE00 0000 0000 0000 0000 000" {...field} value={field.value ?? ''} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 5: Company Branches */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[#52ab76]" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e]">
                      5. Company Branches ({branchFields.length})
                    </h3>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      appendBranch({
                        id: `branch-${Date.now()}`,
                        name: '',
                        code: '',
                        city: '',
                        address: '',
                        phone: '',
                        email: '',
                        manager: '',
                      })
                    }
                    className="h-8 px-3 text-xs font-semibold rounded-lg border-emerald-200 text-[#2e5b3e] hover:bg-emerald-50"
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" />
                    Add Branch
                  </Button>
                </div>

                {branchFields.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/60 p-6 text-center text-xs text-gray-500">
                    No branches added yet. Click <strong>Add Branch</strong> to add your office locations (e.g. Abu Dhabi, Dubai, Al Ain).
                  </div>
                ) : (
                  <div className="space-y-4">
                    {branchFields.map((branch, index) => (
                      <div
                        key={branch.id}
                        className="rounded-xl border border-gray-200 bg-[#fafcfb] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#2e5b3e]">
                            Branch #{index + 1}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => removeBranch(index)}
                            className="h-7 px-2 text-xs text-red-600 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5 mr-1" />
                            Remove
                          </Button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <FormField
                            control={form.control}
                            name={`branches.${index}.name`}
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs">Branch Name *</FormLabel>
                                <FormControl>
                                  <Input placeholder="e.g. Dubai Branch" {...field} value={field.value ?? ''} className="bg-white" />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name={`branches.${index}.code`}
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs">Branch Code</FormLabel>
                                <FormControl>
                                  <Input placeholder="e.g. DXB" {...field} value={field.value ?? ''} className="bg-white font-mono" />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name={`branches.${index}.city`}
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs">City / Emirate</FormLabel>
                                <FormControl>
                                  <Input placeholder="e.g. Dubai" {...field} value={field.value ?? ''} className="bg-white" />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <FormField
                            control={form.control}
                            name={`branches.${index}.phone`}
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs">Phone</FormLabel>
                                <FormControl>
                                  <Input placeholder="+971 ..." {...field} value={field.value ?? ''} className="bg-white" />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name={`branches.${index}.email`}
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs">Email</FormLabel>
                                <FormControl>
                                  <Input placeholder="branch@company.com" {...field} value={field.value ?? ''} className="bg-white" />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name={`branches.${index}.manager`}
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel className="text-xs">Branch Manager / Contact</FormLabel>
                                <FormControl>
                                  <Input placeholder="Contact person name" {...field} value={field.value ?? ''} className="bg-white" />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>

                        <FormField
                          control={form.control}
                          name={`branches.${index}.address`}
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-xs">Branch Address</FormLabel>
                              <FormControl>
                                <Input placeholder="Building, Street, Area" {...field} value={field.value ?? ''} className="bg-white" />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>

            <CardFooter className="flex justify-end gap-2 border-t pt-6">
              <Button type="button" variant="outline" asChild>
                <Link href="/settings">Cancel</Link>
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting} className="bg-[#52ab76] hover:bg-[#439363] text-white">
                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
              </Button>
            </CardFooter>
          </form>
        </Form>
      </Card>
    </div>
  );
}
