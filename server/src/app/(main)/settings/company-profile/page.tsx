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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useFirestore, useDoc, useMemoFirebase, useAuth } from '@/firebase';
import { usePermissionMatrix } from '@/hooks/use-permission-matrix';
import { doc } from 'firebase/firestore';
import { useEffect, useState, type ChangeEvent } from 'react';
import { BranchFormDialog, type BranchFormData } from '@/components/settings/branch-form-dialog';
import type { CompanyProfile } from '@/lib/types';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ArrowLeft,
  Building2,
  FileImage,
  Pencil,
  Globe,
  Landmark,
  Loader2,
  MapPin,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import { useToast } from '@/hooks/use-toast';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

const companyBranchSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, { message: 'Branch name is required.' }),
  code: z.string().optional().or(z.literal('')),
  city: z.string().optional().or(z.literal('')),
  country: z.string().optional().or(z.literal('')),
  poBox: z.string().optional().or(z.literal('')),
  address: z.string().optional().or(z.literal('')),
  phone: z.string().optional().or(z.literal('')),
  email: z.string().optional().or(z.literal('')),
  manager: z.string().optional().or(z.literal('')),
  tradeLicenseNo: z.string().optional().or(z.literal('')),
  trnNumber: z.string().optional().or(z.literal('')),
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

const COUNTRY_OPTIONS = ['UAE', 'India', 'Saudi Arabia', 'Oman', 'Qatar', 'Bahrain', 'Kuwait', 'Other'] as const;

const STATES_BY_COUNTRY: Record<string, string[]> = {
  UAE: ['Abu Dhabi', 'Dubai', 'Sharjah', 'Ajman', 'Umm Al Quwain', 'Ras Al Khaimah', 'Fujairah'],
  India: [
    'Kerala',
    'Maharashtra',
    'Karnataka',
    'Tamil Nadu',
    'Delhi',
    'Telangana',
    'Gujarat',
    'Rajasthan',
    'West Bengal',
    'Uttar Pradesh',
    'Andhra Pradesh',
    'Goa',
    'Punjab',
    'Haryana',
    'Madhya Pradesh',
    'Other',
  ],
  'Saudi Arabia': ['Riyadh', 'Jeddah', 'Dammam', 'Mecca', 'Medina', 'Khobar', 'Other'],
  Oman: ['Muscat', 'Salalah', 'Sohar', 'Nizwa', 'Other'],
  Qatar: ['Doha', 'Al Wakrah', 'Al Khor', 'Other'],
  Bahrain: ['Manama', 'Muharraq', 'Riffa', 'Other'],
  Kuwait: ['Kuwait City', 'Hawalli', 'Salmiya', 'Other'],
};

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

  const [branchDialogOpen, setBranchDialogOpen] = useState(false);
  const [editingBranchIndex, setEditingBranchIndex] = useState<number | null>(null);

  const { fields: branchFields, append: appendBranch, update: updateBranch, remove: removeBranch } = useFieldArray({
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
              country: b?.country || '',
              poBox: b?.poBox || '',
              address: b?.address || '',
              phone: b?.phone || '',
              email: b?.email || '',
              manager: b?.manager || '',
              tradeLicenseNo: b?.tradeLicenseNo || '',
              trnNumber: b?.trnNumber || '',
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

  const isLoading = isProfileLoading || isAuthLoading || isPermissionsLoading;
  const canManage = profile?.role === 'admin' || canAccess;

  if (isLoading || !canManage) {
    return (
      <div className="space-y-4 pb-6 max-w-7xl mx-auto p-3 sm:p-4">
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6 max-w-7xl mx-auto p-3 sm:p-4">
      <PageHeroBanner
        title="Company Profile"
        subtitle="Manage company identity, branding assets, contact info, licensing, banking, and branches."
        badge={companyProfile?.name ? 'Configured' : 'Setup'}
        icon={<Building2 className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="outline"
              asChild
              className="rounded-xl h-8 px-3 text-xs font-bold bg-white/10 text-white border-white/20 hover:bg-white/20 hover:text-white"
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
              className="rounded-xl h-8 px-4 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs"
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
            <Tabs defaultValue="identity" className="w-full">
              <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-2.5 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <TabsList className="bg-gray-100/80 p-1 rounded-xl border border-gray-200/60 h-auto flex-wrap w-full sm:w-auto justify-start overflow-hidden">
                  <TabsTrigger
                    value="identity"
                    className="data-[state=active]:bg-white data-[state=active]:text-[#1d442d] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3 gap-1.5"
                  >
                    <Building2 className="h-3.5 w-3.5" />
                    Identity &amp; Branding
                  </TabsTrigger>
                  <TabsTrigger
                    value="contact"
                    className="data-[state=active]:bg-white data-[state=active]:text-[#1d442d] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3 gap-1.5"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Contact &amp; Address
                  </TabsTrigger>
                  <TabsTrigger
                    value="legal"
                    className="data-[state=active]:bg-white data-[state=active]:text-[#1d442d] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3 gap-1.5"
                  >
                    <Landmark className="h-3.5 w-3.5" />
                    Licensing &amp; Banking
                  </TabsTrigger>
                  <TabsTrigger
                    value="branches"
                    className="data-[state=active]:bg-white data-[state=active]:text-[#1d442d] data-[state=active]:shadow-2xs rounded-lg text-xs font-bold px-3 gap-1.5"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Branches ({branchFields.length})
                  </TabsTrigger>
                </TabsList>

                <span className="text-[11px] text-gray-400 hidden md:inline">
                  Used across PDF reports, invoices &amp; mobile apps
                </span>
              </CardHeader>

              <CardContent className="p-4 sm:p-5">
                {/* TAB 1: IDENTITY & BRANDING */}
                <TabsContent value="identity" className="m-0 space-y-4">
                  {/* Compact Horizontal Branding Assets Strip */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {/* Logo */}
                    <div className="flex items-center gap-3 p-3 rounded-xl border border-emerald-100/90 bg-[#f8fbf9]">
                      <Avatar className="h-14 w-14 border border-gray-200 bg-white rounded-xl shrink-0">
                        <AvatarImage src={logoUrl || undefined} alt="Logo" className="object-contain p-1" />
                        <AvatarFallback className="rounded-xl text-xs font-bold text-[#1d442d] bg-emerald-50">
                          {form.getValues('name')?.charAt(0) || 'C'}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                          Company Logo
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            type="button"
                            onClick={() => document.getElementById('logo-upload')?.click()}
                            className="h-7 px-2.5 text-[11px] font-semibold rounded-lg bg-white"
                          >
                            <Upload className="h-3 w-3 mr-1" />
                            Upload
                          </Button>
                          {logoUrl && (
                            <Button
                              variant="ghost"
                              size="icon"
                              type="button"
                              className="h-7 w-7 text-rose-600 hover:bg-rose-50 rounded-lg"
                              onClick={() => form.setValue('logoUrl', '', { shouldDirty: true })}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                        <p className="text-[10px] text-gray-400 truncate">Max 500KB • Web &amp; PDF</p>
                      </div>
                      <input
                        id="logo-upload"
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleImageUpload(e, 'logoUrl', 500)}
                      />
                    </div>

                    {/* Favicon */}
                    <div className="flex items-center gap-3 p-3 rounded-xl border border-emerald-100/90 bg-[#f8fbf9]">
                      <Avatar className="h-14 w-14 border border-gray-200 bg-white rounded-xl shrink-0">
                        <AvatarImage src={faviconUrl || '/icon.svg'} alt="Favicon" className="object-contain p-1.5" />
                        <AvatarFallback className="rounded-xl text-[11px] font-bold text-[#1d442d] bg-emerald-50">
                          CR
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                          App Favicon
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            type="button"
                            onClick={() => document.getElementById('favicon-upload')?.click()}
                            className="h-7 px-2.5 text-[11px] font-semibold rounded-lg bg-white"
                          >
                            <Upload className="h-3 w-3 mr-1" />
                            Upload
                          </Button>
                          {faviconUrl && (
                            <Button
                              variant="ghost"
                              size="icon"
                              type="button"
                              className="h-7 w-7 text-rose-600 hover:bg-rose-50 rounded-lg"
                              onClick={() => form.setValue('faviconUrl', '', { shouldDirty: true })}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                        <p className="text-[10px] text-gray-400 truncate">Max 100KB • Browser tab</p>
                      </div>
                      <input
                        id="favicon-upload"
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleImageUpload(e, 'faviconUrl', 100)}
                      />
                    </div>

                    {/* Stamp */}
                    <div className="flex items-center gap-3 p-3 rounded-xl border border-emerald-100/90 bg-[#f8fbf9]">
                      <Avatar className="h-14 w-14 border border-gray-200 bg-white rounded-xl shrink-0">
                        <AvatarImage src={stampUrl || undefined} alt="Stamp" className="object-contain p-1" />
                        <AvatarFallback className="rounded-xl bg-gray-50 text-gray-400">
                          <FileImage className="h-5 w-5" />
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                          Company Stamp
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            type="button"
                            onClick={() => document.getElementById('stamp-upload')?.click()}
                            className="h-7 px-2.5 text-[11px] font-semibold rounded-lg bg-white"
                          >
                            <Upload className="h-3 w-3 mr-1" />
                            Upload
                          </Button>
                          {stampUrl && (
                            <Button
                              variant="ghost"
                              size="icon"
                              type="button"
                              className="h-7 w-7 text-rose-600 hover:bg-rose-50 rounded-lg"
                              onClick={() => form.setValue('stampUrl', '', { shouldDirty: true })}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                        <p className="text-[10px] text-gray-400 truncate">Max 500KB • Official seal</p>
                      </div>
                      <input
                        id="stamp-upload"
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleImageUpload(e, 'stampUrl', 500)}
                      />
                    </div>
                  </div>

                  {/* Identity Fields */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                            Company Name *
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="e.g. Infratech For Information Technology"
                              {...field}
                              className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                            />
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="tagline"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                            Tagline / Slogan
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="e.g. An Innovative Vision In Technology"
                              {...field}
                              value={field.value ?? ''}
                              className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                            />
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="about"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                          Detailed Company Profile / About Us
                        </FormLabel>
                        <FormControl>
                          <Textarea
                            placeholder="Brief overview of your company's ELV, security, and IT services..."
                            {...field}
                            value={field.value ?? ''}
                            className="min-h-[115px] text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                          />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                </TabsContent>

                {/* TAB 2: CONTACT & ADDRESS */}
                <TabsContent value="contact" className="m-0 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                            Official Email
                          </FormLabel>
                          <FormControl>
                            <Input
                              type="email"
                              placeholder="info@company.com"
                              {...field}
                              value={field.value ?? ''}
                              className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                            />
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="website"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                            Website
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="https://www.company.com"
                              {...field}
                              value={field.value ?? ''}
                              className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                            />
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="phone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                            Office Phone
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="+971 2 123 4567"
                              {...field}
                              value={field.value ?? ''}
                              className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="mobile"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                            Mobile / Hotline
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="+971 50 123 4567"
                              {...field}
                              value={field.value ?? ''}
                              className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 pt-2 border-t border-gray-100">
                    <FormField
                      control={form.control}
                      name="address"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-6">
                          <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                            Head Office Address
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Building, Floor, Street, Area"
                              {...field}
                              value={field.value ?? ''}
                              className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="poBox"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-2">
                          <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                            P.O. Box
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="144930"
                              {...field}
                              value={field.value ?? ''}
                              className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="city"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-2">
                          <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                            City / Emirate
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="Abu Dhabi"
                              {...field}
                              value={field.value ?? ''}
                              className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="country"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-2">
                          <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                            Country
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="UAE"
                              {...field}
                              value={field.value ?? ''}
                              className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>
                </TabsContent>

                {/* TAB 3: LICENSING & BANKING */}
                <TabsContent value="legal" className="m-0 space-y-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#2e5b3e]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Registration &amp; Regulatory Licenses
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                      <FormField
                        control={form.control}
                        name="tradeLicenseNo"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                              Trade License No.
                            </FormLabel>
                            <FormControl>
                              <Input
                                placeholder="CN-XXXXXXX"
                                {...field}
                                value={field.value ?? ''}
                                className="h-9 text-xs font-mono rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="trnNumber"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                              VAT / TRN Number
                            </FormLabel>
                            <FormControl>
                              <Input
                                placeholder="100XXXXXXXXXXXX"
                                {...field}
                                value={field.value ?? ''}
                                className="h-9 text-xs font-mono rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="mccLicenseNo"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                              ADMCC / SIRA License No.
                            </FormLabel>
                            <FormControl>
                              <Input
                                placeholder="MCC / SIRA Reg."
                                {...field}
                                value={field.value ?? ''}
                                className="h-9 text-xs font-mono rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-gray-100">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#2e5b3e]">
                      <Landmark className="h-3.5 w-3.5" />
                      Billing &amp; Bank Account Details
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      <FormField
                        control={form.control}
                        name="bankName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                              Bank Name
                            </FormLabel>
                            <FormControl>
                              <Input
                                placeholder="e.g. First Abu Dhabi Bank (FAB)"
                                {...field}
                                value={field.value ?? ''}
                                className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="bankAccountName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                              Account Holder Name
                            </FormLabel>
                            <FormControl>
                              <Input
                                placeholder="Company Legal Account Name"
                                {...field}
                                value={field.value ?? ''}
                                className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="bankAccountNumber"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                              Account Number
                            </FormLabel>
                            <FormControl>
                              <Input
                                placeholder="Account number"
                                {...field}
                                value={field.value ?? ''}
                                className="h-9 text-xs font-mono rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="iban"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                              IBAN
                            </FormLabel>
                            <FormControl>
                              <Input
                                placeholder="AE00 0000 0000 0000 0000 000"
                                {...field}
                                value={field.value ?? ''}
                                className="h-9 text-xs font-mono rounded-xl bg-[#f8fbf9] border-emerald-200/80 focus:bg-white"
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>
                </TabsContent>

                {/* TAB 4: BRANCHES */}
                <TabsContent value="branches" className="m-0 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-gray-500">
                      Manage office branches used for staff assignments and ZKTeco attendance devices.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setEditingBranchIndex(null);
                        setBranchDialogOpen(true);
                      }}
                      className="h-8 px-3 rounded-xl text-xs font-bold bg-[#1d442d] hover:bg-[#163623] text-white gap-1.5 shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Branch
                    </Button>
                  </div>

                  {branchFields.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50/60 p-8 text-center text-xs text-gray-500">
                      No branches added yet. Click <strong>Add Branch</strong> to add your office locations.
                    </div>
                  ) : (
                    <div className="space-y-3 max-h-[430px] overflow-y-auto pr-1">
                      {branchFields.map((branch, index) => (
                        <div
                          key={branch.id}
                          className="rounded-xl border border-emerald-100/90 bg-[#f8fbf9] p-3 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#1d442d]">
                              Branch #{index + 1}
                            </span>
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setEditingBranchIndex(index);
                                  setBranchDialogOpen(true);
                                }}
                                className="h-6 px-2 text-[11px] text-[#1d442d] hover:bg-emerald-100/70 rounded-lg"
                              >
                                <Pencil className="h-3 w-3 mr-1" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => removeBranch(index)}
                                className="h-6 px-2 text-[11px] text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg"
                              >
                                <Trash2 className="h-3 w-3 mr-1" />
                                Remove
                              </Button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                            <FormField
                              control={form.control}
                              name={`branches.${index}.name`}
                              render={({ field }) => (
                                <FormItem className="sm:col-span-4 space-y-1">
                                  <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Branch Name *</FormLabel>
                                  <FormControl>
                                    <Input placeholder="e.g. Dubai Branch" {...field} value={field.value ?? ''} className="h-9 text-xs bg-white border-emerald-200/80 rounded-xl" />
                                  </FormControl>
                                  <FormMessage className="text-[10px]" />
                                </FormItem>
                              )}
                            />
                            <FormField
                              control={form.control}
                              name={`branches.${index}.code`}
                              render={({ field }) => (
                                <FormItem className="sm:col-span-2 space-y-1">
                                  <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Code</FormLabel>
                                  <FormControl>
                                    <Input placeholder="DXB" {...field} value={field.value ?? ''} className="h-9 text-xs bg-white border-emerald-200/80 rounded-xl font-mono" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />
                            <FormField
                              control={form.control}
                              name={`branches.${index}.country`}
                              render={({ field }) => {
                                const currentCountry = String(field.value || '').trim();
                                const countryChoices = currentCountry && !COUNTRY_OPTIONS.includes(currentCountry as any)
                                  ? [currentCountry, ...COUNTRY_OPTIONS]
                                  : [...COUNTRY_OPTIONS];
                                return (
                                  <FormItem className="sm:col-span-3 space-y-1">
                                    <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Country</FormLabel>
                                    <Select
                                      value={currentCountry || undefined}
                                      onValueChange={(val) => {
                                        field.onChange(val);
                                        const validStates = STATES_BY_COUNTRY[val] || [];
                                        const curCity = String(form.getValues(`branches.${index}.city`) || '').trim();
                                        if (curCity && validStates.length > 0 && !validStates.includes(curCity)) {
                                          form.setValue(`branches.${index}.city`, '');
                                        }
                                      }}
                                    >
                                      <FormControl>
                                        <SelectTrigger className="h-9 text-xs bg-white border-emerald-200/80 rounded-xl">
                                          <SelectValue placeholder="Select country..." />
                                        </SelectTrigger>
                                      </FormControl>
                                      <SelectContent>
                                        {countryChoices.map((c) => (
                                          <SelectItem key={c} value={c} className="text-xs">
                                            {c}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </FormItem>
                                );
                              }}
                            />
                            <FormField
                              control={form.control}
                              name={`branches.${index}.city`}
                              render={({ field }) => {
                                const selectedCountry = String(form.watch(`branches.${index}.country`) || 'UAE').trim();
                                const baseStates = STATES_BY_COUNTRY[selectedCountry] || ['Other'];
                                const currentCity = String(field.value || '').trim();
                                const stateChoices = currentCity && !baseStates.includes(currentCity)
                                  ? [currentCity, ...baseStates]
                                  : baseStates;
                                return (
                                  <FormItem className="sm:col-span-3 space-y-1">
                                    <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">State / Emirate</FormLabel>
                                    <Select
                                      value={currentCity || undefined}
                                      onValueChange={field.onChange}
                                    >
                                      <FormControl>
                                        <SelectTrigger className="h-9 text-xs bg-white border-emerald-200/80 rounded-xl">
                                          <SelectValue placeholder="Select state / emirate..." />
                                        </SelectTrigger>
                                      </FormControl>
                                      <SelectContent>
                                        {stateChoices.map((st) => (
                                          <SelectItem key={st} value={st} className="text-xs">
                                            {st}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </FormItem>
                                );
                              }}
                            />

                            <FormField
                              control={form.control}
                              name={`branches.${index}.manager`}
                              render={({ field }) => (
                                <FormItem className="sm:col-span-3 space-y-1">
                                  <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Manager</FormLabel>
                                  <FormControl>
                                    <Input placeholder="Contact person" {...field} value={field.value ?? ''} className="h-9 text-xs bg-white border-emerald-200/80 rounded-xl" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />
                            <FormField
                              control={form.control}
                              name={`branches.${index}.phone`}
                              render={({ field }) => (
                                <FormItem className="sm:col-span-3 space-y-1">
                                  <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Phone</FormLabel>
                                  <FormControl>
                                    <Input placeholder="+971 ..." {...field} value={field.value ?? ''} className="h-9 text-xs bg-white border-emerald-200/80 rounded-xl" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />
                            <FormField
                              control={form.control}
                              name={`branches.${index}.email`}
                              render={({ field }) => (
                                <FormItem className="sm:col-span-3 space-y-1">
                                  <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Email</FormLabel>
                                  <FormControl>
                                    <Input placeholder="branch@company.com" {...field} value={field.value ?? ''} className="h-9 text-xs bg-white border-emerald-200/80 rounded-xl" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />
                            <FormField
                              control={form.control}
                              name={`branches.${index}.poBox`}
                              render={({ field }) => (
                                <FormItem className="sm:col-span-3 space-y-1">
                                  <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">P.O. Box</FormLabel>
                                  <FormControl>
                                    <Input placeholder="e.g. 144930" {...field} value={field.value ?? ''} className="h-9 text-xs bg-white border-emerald-200/80 rounded-xl" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={form.control}
                              name={`branches.${index}.address`}
                              render={({ field }) => (
                                <FormItem className="sm:col-span-6 space-y-1">
                                  <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Address</FormLabel>
                                  <FormControl>
                                    <Input placeholder="Building, Street, Area" {...field} value={field.value ?? ''} className="h-9 text-xs bg-white border-emerald-200/80 rounded-xl" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />
                            <FormField
                              control={form.control}
                              name={`branches.${index}.tradeLicenseNo`}
                              render={({ field }) => (
                                <FormItem className="sm:col-span-3 space-y-1">
                                  <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Trade License No.</FormLabel>
                                  <FormControl>
                                    <Input placeholder="License No." {...field} value={field.value ?? ''} className="h-9 text-xs bg-white border-emerald-200/80 rounded-xl font-mono" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />
                            <FormField
                              control={form.control}
                              name={`branches.${index}.trnNumber`}
                              render={({ field }) => (
                                <FormItem className="sm:col-span-3 space-y-1">
                                  <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">TRN / Tax No.</FormLabel>
                                  <FormControl>
                                    <Input placeholder="TRN / GST" {...field} value={field.value ?? ''} className="h-9 text-xs bg-white border-emerald-200/80 rounded-xl font-mono" />
                                  </FormControl>
                                </FormItem>
                              )}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>
              </CardContent>
            </Tabs>
          </form>
        </Form>
      </Card>

      <BranchFormDialog
        open={branchDialogOpen}
        onOpenChange={(open) => {
          setBranchDialogOpen(open);
          if (!open) setEditingBranchIndex(null);
        }}
        editingBranch={
          editingBranchIndex !== null
            ? (form.getValues(`branches.${editingBranchIndex}`) as BranchFormData)
            : null
        }
        onSave={(data) => {
          if (editingBranchIndex !== null) {
            updateBranch(editingBranchIndex, data);
          } else {
            appendBranch(data);
          }
        }}
      />
    </div>
  );
}
