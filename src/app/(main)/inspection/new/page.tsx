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
import { ArrowLeft, Check, ChevronsUpDown, Trash2, UserPlus, Loader2, ShieldCheck } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile, InspectionStatus, AMCType, AMC, InspectionRole, Client, InspectionResult } from '@/lib/types';
import { useMemo, useState, useEffect } from 'react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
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
      <div className="max-w-4xl mx-auto p-3 sm:p-5 space-y-5">
        <Button variant="ghost" size="sm" onClick={() => router.back()} className="text-gray-600 hover:text-[#52ab76] font-semibold gap-1.5 hover:bg-emerald-50 rounded-lg h-8 px-2.5 transition-colors mb-2">
            <ArrowLeft className="h-4 w-4" />
            Back
        </Button>
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5 p-3 sm:p-5 pb-12">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => router.back()}
        className="text-gray-600 hover:text-[#52ab76] font-semibold gap-1.5 hover:bg-emerald-50 rounded-lg h-8 px-2.5 transition-colors mb-2"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </Button>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)}>
          <Card className="rounded-xl border border-gray-100 shadow-sm bg-white overflow-hidden">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-4 px-5 sm:px-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-emerald-50 text-[#52ab76]">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-lg font-bold text-gray-900">New Inspection</CardTitle>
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
                          className="flex items-center space-x-3 bg-white p-1.5 rounded-lg border border-gray-200/80"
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

            <CardContent className="p-5 sm:p-6 space-y-6">
              {/* Section 1: General Information */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2 mb-4">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">1</span>
                  General Information
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                                {field.value ? clients?.find(c => c.id === field.value)?.name : "Select a client"}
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
                                  {field.value ? amcs?.find(amc => amc.id === form.getValues('siteId'))?.name : "Select an ADMCC contract"}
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
                                  {field.value || "Select Entity No"}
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
              </div>

              {/* Section 2: Summary */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2 mb-4">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">2</span>
                  Inspection Summary
                </h3>

                <FormField
                  control={form.control}
                  name="summary"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-gray-700">Overall Summary &amp; Recommendations</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Provide a summary of the visit, observations, and recommendations..." {...field} className="text-xs rounded-lg border-gray-200 focus-visible:ring-emerald-500 bg-white placeholder:text-gray-400 min-h-[120px] resize-y" />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
                    </FormItem>
                  )}
                />
              </div>

              {/* Section 3: Team Assignment */}
              {isManagerOrAdmin && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#2e5b3e] flex items-center gap-2 border-b border-gray-100 pb-2 mb-4">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] text-[#2e5b3e] font-bold">3</span>
                    Assign Inspectors
                  </h3>

                  <div className="flex items-center gap-2 mb-4 p-3 rounded-lg border border-gray-100 bg-[#fafcfb]">
                    <Popover open={openUserPopover} onOpenChange={setOpenUserPopover}>
                      <PopoverTrigger asChild>
                        <Button variant="outline" className={cn("flex-1 h-9 text-xs rounded-lg border-gray-200 bg-white justify-between hover:bg-gray-50 focus:ring-emerald-500", !newMemberId && "text-gray-400")} disabled={isUsersLoading}>
                          {newMemberId ? allUsers?.find(u => u.uid === newMemberId)?.displayName : "Select inspector to add..."}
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

                    <Select value={newMemberRole} onValueChange={(v: any) => setNewMemberRole(v)}>
                      <SelectTrigger className="w-[120px] h-9 text-xs rounded-lg border-gray-200 bg-white capitalize">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {inspectionRoles.map(role => (
                          <SelectItem key={role} value={role} className="text-xs capitalize">{role}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Button type="button" onClick={handleAddMember} disabled={!newMemberId} className="h-9 px-4 text-xs font-bold rounded-lg bg-[#52ab76] hover:bg-[#439663] text-white transition-colors gap-1.5 shrink-0">
                      <UserPlus className="h-3.5 w-3.5" /> Add Inspector
                    </Button>
                  </div>

                  <div className="rounded-lg border border-gray-200/80 overflow-hidden bg-white">
                    <Table>
                      <TableHeader className="bg-gray-50/80">
                        <TableRow className="border-b border-gray-200/80 hover:bg-transparent">
                          <TableHead className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider h-8">User</TableHead>
                          <TableHead className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider h-8">Role</TableHead>
                          <TableHead className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider h-8 text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {memberFields.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={3} className="text-center py-4 text-xs text-gray-400">
                              No inspectors assigned yet.
                            </TableCell>
                          </TableRow>
                        ) : (
                          memberFields.map((member, index) => (
                            <TableRow key={member.id} className="border-b border-gray-100 last:border-0 hover:bg-gray-50/50">
                              <TableCell className="py-2">
                                <div className="flex items-center gap-2">
                                  <Avatar className="h-7 w-7 text-[10px] bg-emerald-100 text-[#2e5b3e]">
                                    <AvatarFallback>{member.displayName?.charAt(0)}</AvatarFallback>
                                  </Avatar>
                                  <span className="font-medium text-xs text-gray-800">{member.displayName}</span>
                                </div>
                              </TableCell>
                              <TableCell className="py-2">
                                <Select value={member.role} onValueChange={(v: any) => updateMember(index, { ...member, role: v })}>
                                  <SelectTrigger className="w-[110px] h-7 text-xs rounded-md border-gray-200 bg-white capitalize">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {inspectionRoles.map(r => (
                                      <SelectItem key={r} value={r} className="text-xs capitalize">{r}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </TableCell>
                              <TableCell className="py-2 text-right">
                                <Button type="button" variant="ghost" size="icon" onClick={() => removeMember(index)} disabled={member.uid === profile?.uid} className="h-7 w-7 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-md">
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              {/* Form Actions */}
              <div className="flex items-center justify-end gap-3 border-t border-gray-100 pt-5 mt-6">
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
        </form>
      </Form>
    </div>
  );
}
