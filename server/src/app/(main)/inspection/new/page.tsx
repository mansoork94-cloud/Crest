'use client';

import { useForm, useFieldArray } from 'react-hook-form';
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
import { useFirestore, addDocumentNonBlocking, useAuth, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, Check, ChevronsUpDown, Trash2, UserPlus, Loader2, ShieldCheck, Users } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile, InspectionStatus, AMCType, AMC, InspectionRole, Client, InspectionResult } from '@/lib/types';
import { useMemo, useState, useEffect } from 'react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

const inspectionSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  date: z.string().min(1, 'Date is required.'),
  clientId: z.string().min(1, 'Client is required.'),
  members: z.array(z.object({
    uid: z.string(),
    displayName: z.string(),
    role: z.enum(['owner', 'editor', 'viewer']),
  })).min(1, 'Please assign at least one member.'),
  status: z.enum(['Scheduled', 'In Progress', 'Completed', 'Cancelled']),
  result: z.enum(['Complied', 'Failed']).optional(),
  inspectionType: z.enum(['ADMCC', 'SIRA', 'NONE']).optional(),
  admccInspectorName: z.string().optional(),
  admccInspectorMobile: z.string().optional(),
  siteId: z.string().optional(),
  mccId: z.string().optional(),
  summary: z.string().optional(),
}).refine((data) => {
  if (data.status === 'Completed' && !data.result) {
    return false;
  }
  return true;
}, {
  message: "Result is required when status is Completed.",
  path: ["result"],
});

const inspectionStatuses: InspectionStatus[] = ['Scheduled', 'In Progress', 'Completed', 'Cancelled'];
const inspectionResults: InspectionResult[] = ['Complied', 'Failed'];
const inspectionTypes: AMCType[] = ['ADMCC', 'SIRA', 'NONE'];
const inspectionRoles: InspectionRole[] = ['owner', 'editor', 'viewer'];

const statusOptions = inspectionStatuses.map(status => ({
  value: status,
  label: status.charAt(0).toUpperCase() + status.slice(1)
}));

export default function NewInspectionPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  
  const usersCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'users') : null), [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);
  
  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs, isLoading: isAmcsLoading } = useCollection<AMC>(amcsCollection);

  const clientsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'clients') : null), [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);
  
  const [openAmcPopover, setOpenAmcPopover] = useState(false);
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openMccIdPopover, setOpenMccIdPopover] = useState(false);
  const [openStatusPopover, setOpenStatusPopover] = useState(false);
  const [openUserPopover, setOpenUserPopover] = useState(false);
  
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<InspectionRole>('viewer');

  const isManagerOrAdmin = useMemo(() => {
    if (!profile) return false;
    return profile.role === 'admin' || profile.role === 'manager';
  }, [profile]);

  const canCreate = useMemo(() => {
    if (!profile) return false;
    return ['admin', 'manager', 'project staff', 'office-staff'].includes(profile.role);
  }, [profile]);
  
  const staffUsers = useMemo(() => (allUsers || []).filter(user =>
    user.status === 'active' && user.role === 'project staff'
  ), [allUsers]);

  const form = useForm<z.infer<typeof inspectionSchema>>({
    resolver: zodResolver(inspectionSchema),
    defaultValues: {
      title: '',
      clientId: '',
      date: new Date().toISOString().split('T')[0],
      members: [],
      status: 'Scheduled',
      inspectionType: 'ADMCC',
      admccInspectorName: '',
      admccInspectorMobile: '',
      siteId: '',
      mccId: '',
      summary: '',
    },
  });

  const { fields: memberFields, append: appendMember, remove: removeMember, update: updateMember } = useFieldArray({
    control: form.control,
    name: "members"
  });

  useEffect(() => {
    if (profile && profile.role === 'project staff') {
      const currentMembers = form.getValues('members') || [];
      const isAlreadyAdded = currentMembers.some(m => m.uid === profile.uid);
      if (!isAlreadyAdded) {
        appendMember({
          uid: profile.uid,
          displayName: profile.displayName || profile.email,
          role: 'owner' as const
        });
      }
    }
  }, [profile, appendMember, form]);

  useEffect(() => {
    if (!isAuthLoading && !canCreate) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to create inspections.',
      });
      router.push('/inspection');
    }
  }, [profile, isAuthLoading, canCreate, router, toast]);

  const inspectionType = form.watch('inspectionType');
  const selectedMccId = form.watch('mccId');
  const selectedSiteId = form.watch('siteId');
  const status = form.watch('status');
  
  const mccIdOptions = useMemo(() => {
    if (!amcs) return [];
    const ids = amcs
        .filter(amc => amc.amcType === 'ADMCC' && amc.mccId)
        .map(amc => amc.mccId!);
    return [...new Set(ids)];
  }, [amcs]);

  useEffect(() => {
    if (inspectionType !== 'ADMCC') {
        form.setValue('siteId', '');
        form.setValue('mccId', '');
    }
  }, [inspectionType, form]);

  useEffect(() => {
    if (inspectionType === 'ADMCC' && selectedMccId) {
        const amc = amcs?.find(a => a.mccId === selectedMccId);
        if(amc && amc.id !== form.getValues('siteId')) {
          form.setValue('title', amc.name);
          form.setValue('siteId', amc.id);
          form.setValue('clientId', amc.clientId);
        }
    }
  }, [selectedMccId, inspectionType, amcs, form]);

  useEffect(() => {
    if (inspectionType === 'ADMCC' && selectedSiteId) {
        const amc = amcs?.find(a => a.id === selectedSiteId);
        if (amc) {
            if (amc.mccId !== form.getValues('mccId')) {
                form.setValue('mccId', amc.mccId || '');
            }
            form.setValue('clientId', amc.clientId);
        }
    }
  }, [selectedSiteId, inspectionType, amcs, form]);

  const potentialNewMembers = useMemo(() => {
    const currentMemberUids = new Set(memberFields.map(m => m.uid));
    return staffUsers.filter(user => !currentMemberUids.has(user.uid));
  }, [staffUsers, memberFields]);

  const handleAddMember = () => {
    if (!newMemberId) return;
    const userToAdd = allUsers?.find(u => u.uid === newMemberId);
    if (!userToAdd) return;

    appendMember({
      uid: userToAdd.uid,
      displayName: userToAdd.displayName || userToAdd.email,
      role: newMemberRole,
    });
    setNewMemberId('');
    setNewMemberRole('viewer');
  };

  useLeavePrompt(form.formState.isDirty);

  function onSubmit(values: z.infer<typeof inspectionSchema>) {
    if (!firestore || !profile) return;
    
    const newInspectionData = {
      title: values.title,
      clientId: values.clientId,
      date: values.date,
      status: values.status,
      result: values.status === 'Completed' ? values.result : null,
      inspectionType: values.inspectionType,
      admccInspectorName: values.admccInspectorName || '',
      admccInspectorMobile: values.admccInspectorMobile || '',
      siteId: values.siteId || values.title,
      siteName: values.title,
      mccId: values.mccId,
      inspectors: values.members,
      inspectorUids: values.members.map(m => m.uid),
      items: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      summary: values.summary || '',
      createdByUid: profile.uid,
      createdByName: profile.displayName || profile.email,
    };
    
    addDocumentNonBlocking(collection(firestore, 'inspections'), newInspectionData);
    
    toast({
      title: 'Inspection Created',
      description: 'A new inspection has been successfully created.',
    });
    form.reset({}, { keepValues: true });
    router.push('/inspection');
  }

  const isLoading = isAuthLoading || isUsersLoading || isAmcsLoading || isClientsLoading;

  if (isLoading || (profile && !['admin', 'manager', 'office-staff'].includes(profile.role) && profile.role !== 'project staff')) {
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
        title="New Inspection"
        subtitle="Create a new site inspection record, assign inspectors, and link ADMCC contracts."
        badge={inspectionType || 'Inspection'}
        icon={<ShieldCheck className="h-5 w-5" />}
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
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Compact Configuration Card */}
            <Card className="lg:col-span-8 rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
              <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 sm:px-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <CardTitle className="text-sm font-bold text-gray-900">Inspection Configuration</CardTitle>
                      <CardDescription className="text-xs text-gray-500">Fill out the details to create a new site inspection record.</CardDescription>
                    </div>
                  </div>

                  <FormField
                    control={form.control}
                    name="inspectionType"
                    render={({ field }) => (
                      <FormItem>
                        <FormControl>
                          <RadioGroup
                            onValueChange={field.onChange}
                            value={field.value}
                            className="flex items-center space-x-3 bg-white px-2.5 py-1.5 rounded-lg border border-gray-200/80"
                          >
                            {inspectionTypes.map((type) => (
                              <FormItem key={type} className="flex items-center space-x-1.5 space-y-0 cursor-pointer">
                                <FormControl>
                                  <RadioGroupItem value={type} className="text-[#52ab76]" />
                                </FormControl>
                                <FormLabel className="text-xs font-semibold text-gray-700 cursor-pointer">
                                  {type}
                                </FormLabel>
                              </FormItem>
                            ))}
                          </RadioGroup>
                        </FormControl>
                      </FormItem>
                    )}
                  />
                </div>
              </CardHeader>

              <CardContent className="p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <FormField
                    control={form.control}
                    name="clientId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Client Organization</FormLabel>
                        <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                className={cn("h-9 text-xs rounded-lg border-gray-200 bg-white w-full justify-between hover:bg-gray-50 focus:ring-emerald-500", !field.value && "text-gray-400")}
                                disabled={inspectionType === 'ADMCC'}
                              >
                                <span className="truncate">{field.value ? clients?.find(c => c.id === field.value)?.name : "Select a client"}</span>
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                            <Command>
                              <CommandInput placeholder="Search client..." className="h-8 text-xs" />
                              <CommandList>
                                <CommandEmpty className="text-xs py-2 text-center text-gray-500">No client found.</CommandEmpty>
                                <CommandGroup>
                                  {clients?.map(client => (
                                    <CommandItem key={client.id} value={client.name} onSelect={() => { form.setValue("clientId", client.id === field.value ? "" : client.id); setOpenClientPopover(false); }} className="text-xs">
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", client.id === field.value ? "opacity-100" : "opacity-0")} />
                                      {client.name}
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Inspection Site / Title</FormLabel>
                        {inspectionType === 'ADMCC' ? (
                          <Popover open={openAmcPopover} onOpenChange={setOpenAmcPopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button variant="outline" role="combobox" className={cn("h-9 text-xs rounded-lg border-gray-200 bg-white w-full justify-between hover:bg-gray-50 focus:ring-emerald-500", !field.value && "text-gray-400")}>
                                  <span className="truncate">{field.value ? amcs?.find(amc => amc.id === form.getValues('siteId'))?.name : "Select an ADMCC contract"}</span>
                                  <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                              <Command>
                                <CommandInput placeholder="Search contracts..." className="h-8 text-xs" />
                                <CommandList>
                                  <CommandEmpty className="text-xs py-2 text-center text-gray-500">No ADMCC contracts found.</CommandEmpty>
                                  <CommandGroup>
                                    {amcs?.filter(amc => amc.amcType === 'ADMCC').map(amc => (
                                      <CommandItem key={amc.id} value={amc.name} onSelect={() => { form.setValue("title", amc.name); form.setValue("siteId", amc.id); form.setValue("clientId", amc.clientId); setOpenAmcPopover(false); }} className="text-xs">
                                        <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", amc.id === form.getValues('siteId') ? "opacity-100" : "opacity-0")} />
                                        {amc.name}
                                      </CommandItem>
                                    ))}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                        ) : (
                          <FormControl>
                            <Input placeholder="e.g. Quarterly Site Check" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400" />
                          </FormControl>
                        )}
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <FormField
                    control={form.control}
                    name="date"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Inspection Date</FormLabel>
                        <FormControl>
                          <Input type="date" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="status"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Status</FormLabel>
                        <Popover open={openStatusPopover} onOpenChange={setOpenStatusPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button variant="outline" role="combobox" className={cn("h-9 text-xs rounded-lg border-gray-200 bg-white w-full justify-between hover:bg-gray-50 focus:ring-emerald-500", !field.value && "text-gray-400")}>
                                {field.value ? statusOptions.find(o => o.value === field.value)?.label : "Select status"}
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                            <Command>
                              <CommandList>
                                <CommandGroup>
                                  {statusOptions.map(o => (
                                    <CommandItem key={o.value} onSelect={() => { form.setValue("status", o.value as any); setOpenStatusPopover(false); }} className="text-xs">
                                      <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", o.value === field.value ? "opacity-100" : "opacity-0")} />
                                      {o.label}
                                    </CommandItem>
                                  ))}
                                </CommandGroup>
                              </CommandList>
                            </Command>
                          </PopoverContent>
                        </Popover>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  {status === 'Completed' && (
                    <FormField
                      control={form.control}
                      name="result"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold text-gray-700">Inspection Result</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger className="h-9 text-xs rounded-lg border-gray-200 bg-white">
                                <SelectValue placeholder="Select outcome..." />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {inspectionResults.map(r => (
                                <SelectItem key={r} value={r} className="text-xs">{r}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />
                  )}

                  {inspectionType === 'ADMCC' && (
                    <FormField
                      control={form.control}
                      name="mccId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-semibold text-gray-700">Entity No</FormLabel>
                          <Popover open={openMccIdPopover} onOpenChange={setOpenMccIdPopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button variant="outline" role="combobox" className={cn("h-9 text-xs rounded-lg border-gray-200 bg-white w-full justify-between hover:bg-gray-50 focus:ring-emerald-500", !field.value && "text-gray-400")}>
                                  <span className="truncate">{field.value || "Select Entity No"}</span>
                                  <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                              <Command>
                                <CommandInput placeholder="Search Entity No..." className="h-8 text-xs" />
                                <CommandList>
                                  <CommandEmpty className="text-xs py-2 text-center text-gray-500">No Entity No found.</CommandEmpty>
                                  <CommandGroup>
                                    {mccIdOptions.map(id => (
                                      <CommandItem key={id} value={id} onSelect={() => { form.setValue("mccId", id === field.value ? "" : id); setOpenMccIdPopover(false); }} className="text-xs">
                                        <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", id === field.value ? "opacity-100" : "opacity-0")} />
                                        {id}
                                      </CommandItem>
                                    ))}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <FormField
                    control={form.control}
                    name="admccInspectorName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Inspector Name (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="Inspector's Name" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="admccInspectorMobile"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold text-gray-700">Mobile Number (Optional)</FormLabel>
                        <FormControl>
                          <Input placeholder="Inspector's Mobile" {...field} className="h-9 text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400" />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="summary"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-gray-700">Overall Summary &amp; Recommendations</FormLabel>
                      <FormControl>
                        <Textarea rows={3} placeholder="Provide a summary of the visit, observations, and recommendations..." {...field} className="text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400 resize-y" />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />

                {/* Form Actions */}
                <div className="flex items-center justify-end gap-2.5 border-t border-gray-100 pt-4">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => router.back()}
                    className="h-9 px-4 text-xs font-medium rounded-lg border-gray-200 hover:bg-gray-50 text-gray-700 transition-all"
                  >
                    Cancel
                  </Button>

                  <Button
                    type="submit"
                    size="sm"
                    disabled={form.formState.isSubmitting}
                    className="h-9 px-5 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-all flex items-center gap-2"
                  >
                    {form.formState.isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Create Inspection
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Right: Compact Assign Inspectors Card */}
            <Card className="lg:col-span-4 rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
              <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3 px-4 flex flex-row items-center justify-between space-y-0">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                    <Users className="h-4 w-4" />
                  </div>
                  <CardTitle className="text-sm font-bold text-gray-900">Assign Inspectors</CardTitle>
                </div>
                <Badge variant="secondary" className="bg-emerald-50 text-[#2e5b3e] border border-emerald-200/60 text-[11px] font-bold px-2 py-0.5">
                  {memberFields.length}
                </Badge>
              </CardHeader>

              <CardContent className="p-4 space-y-3.5">
                {isManagerOrAdmin && (
                  <div className="space-y-2 p-2.5 rounded-lg border border-gray-100 bg-[#fafcfb]">
                    <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                      <PopoverTrigger asChild>
                        <Button variant="outline" className={cn("w-full h-8 text-xs rounded-lg border-gray-200 bg-white justify-between hover:bg-gray-50 focus:ring-emerald-500", !newMemberId && "text-gray-400")} disabled={isUsersLoading}>
                          <span className="truncate">{newMemberId ? allUsers?.find(u => u.uid === newMemberId)?.displayName : "Select inspector to add..."}</span>
                          <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
                        <Command>
                          <CommandInput placeholder="Search personnel..." className="h-8 text-xs" />
                          <CommandList>
                            <CommandEmpty className="text-xs py-2 text-center text-gray-500">No personnel found.</CommandEmpty>
                            <CommandGroup>
                              {potentialNewMembers.map(u => (
                                <CommandItem key={u.uid} onSelect={() => { setNewMemberId(u.uid); setOpenUserPopover(false); }} className="text-xs">
                                  <Check className={cn("mr-2 h-3.5 w-3.5 text-[#52ab76]", newMemberId === u.uid ? "opacity-100" : "opacity-0")} />
                                  {u.displayName || u.email}
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>

                    <div className="flex items-center gap-2">
                      <Select value={newMemberRole} onValueChange={(v: any) => setNewMemberRole(v)}>
                        <SelectTrigger className="flex-1 h-8 text-xs rounded-lg border-gray-200 bg-white capitalize">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {inspectionRoles.map(role => (
                            <SelectItem key={role} value={role} className="text-xs capitalize">{role}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <Button type="button" onClick={handleAddMember} disabled={!newMemberId} className="h-8 px-3 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white transition-colors gap-1 shrink-0">
                        <UserPlus className="h-3.5 w-3.5" /> Add
                      </Button>
                    </div>
                  </div>
                )}

                {form.formState.errors.members?.message && (
                  <p className="text-[11px] font-medium text-destructive">{form.formState.errors.members.message}</p>
                )}

                <div className="space-y-2">
                  {memberFields.length === 0 ? (
                    <div className="text-center py-6 px-3 rounded-lg border border-dashed border-gray-200 text-xs text-gray-400">
                      No inspectors assigned yet.
                    </div>
                  ) : (
                    memberFields.map((member, index) => {
                      const userProfile = allUsers?.find(u => u.uid === member.uid);
                      return (
                        <div key={member.id} className="flex items-center justify-between gap-2 p-2 rounded-lg border border-gray-100 bg-white hover:bg-gray-50/60 transition-colors">
                          <div className="flex items-center gap-2 min-w-0">
                            <Avatar className="h-7 w-7 text-[10px] bg-emerald-100 text-[#2e5b3e] shrink-0">
                              <AvatarImage src={userProfile?.photoURL || undefined} alt={member.displayName} />
                              <AvatarFallback>{member.displayName?.charAt(0)?.toUpperCase()}</AvatarFallback>
                            </Avatar>
                            <span className="font-medium text-xs text-gray-800 truncate">{member.displayName}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {isManagerOrAdmin ? (
                              <>
                                <Select value={member.role} onValueChange={(v: any) => updateMember(index, { ...member, role: v })}>
                                  <SelectTrigger className="w-[86px] h-7 text-[11px] rounded-md border-gray-200 bg-white capitalize px-2">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {inspectionRoles.map(r => (
                                      <SelectItem key={r} value={r} className="text-xs capitalize">{r}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => removeMember(index)}
                                  disabled={member.uid === profile?.uid}
                                  className="h-7 w-7 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-md shrink-0"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            ) : (
                              <Badge variant="outline" className="text-[10px] capitalize font-semibold border-gray-200 text-gray-600">
                                {member.role}
                              </Badge>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </form>
      </Form>
    </div>
  );
}
