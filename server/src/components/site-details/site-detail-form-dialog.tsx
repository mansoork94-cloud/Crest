'use client';

import { useState, useMemo, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { collection } from 'firebase/firestore';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { useProjects } from '@/context/projects-context';
import { apiAddDoc, apiUpdateDoc } from '@/lib/api-mutations';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { Client, SiteDetailType, AMCType, AMC, SiteDetail } from '@/lib/types';
import { ClientFormDialog } from '@/components/clients/client-form-dialog';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Building2, Check, ChevronsUpDown, Loader2, Lock, MapPin, Plus, X } from 'lucide-react';

const siteDetailSchema = z.object({
  name: z.string().min(1, { message: 'Please enter a site name.' }),
  clientId: z.string().min(1, { message: 'Please select a client.' }),
  projectId: z.string().optional().nullable().or(z.literal('')),
  siteType: z.enum(['CCTV', 'Networking', 'Both']).optional().nullable().or(z.literal('')),
  amcType: z.enum(['ADMCC', 'SIRA', 'NONE']).optional().nullable().or(z.literal('')),
  entityStatus: z.string().optional().nullable(),
  verificationStatus: z.enum(['Verified', 'Unverified']).default('Unverified'),
  operationalStatus: z.enum(['Open', 'Closed']).default('Open'),
  address: z.string().optional().nullable(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  contactPerson: z.string().optional().nullable(),
  contactPhone: z.string().optional().nullable(),
  notes: z.string().optional().nullable(),
  mccId: z.string().optional().nullable(),
  totalCameras: z.coerce.number().min(0).optional(),
  totalNvrs: z.coerce.number().min(0).optional(),
});

const siteTypes: SiteDetailType[] = ['CCTV', 'Networking', 'Both'];
const amcTypes: AMCType[] = ['ADMCC', 'SIRA', 'NONE'];

const DEFAULT_VALUES: z.infer<typeof siteDetailSchema> = {
  name: '',
  clientId: '',
  projectId: '',
  address: '',
  latitude: undefined,
  longitude: undefined,
  contactPerson: '',
  contactPhone: '',
  notes: '',
  mccId: '',
  totalCameras: 0,
  totalNvrs: 0,
  siteType: undefined,
  amcType: undefined,
  entityStatus: '',
  verificationStatus: 'Unverified',
  operationalStatus: 'Open',
};

interface SiteDetailFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingSiteDetail?: SiteDetail | null;
  onSaved?: () => void;
}

export function SiteDetailFormDialog({
  open,
  onOpenChange,
  editingSiteDetail,
  onSaved,
}: SiteDetailFormDialogProps) {
  const firestore = useFirestore();
  const { toast } = useToast();
  const { profile } = useAuth();
  const { projects } = useProjects();

  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [openProjectPopover, setOpenProjectPopover] = useState(false);
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEditMode = Boolean(editingSiteDetail);
  const canVerify = profile?.role === 'admin' || profile?.role === 'manager';

  const siteDetailsCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'siteDetails') : null),
    [firestore]
  );
  const { data: existingSites } = useCollection<SiteDetail>(siteDetailsCollection);

  const clientsCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'clients') : null),
    [firestore]
  );
  const { data: clients } = useCollection<Client>(clientsCollection);

  const amcsCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'amcs') : null),
    [firestore]
  );
  const { data: amcs } = useCollection<AMC>(amcsCollection);

  const projectClients = useMemo(() => {
    if (!clients || !projects) return [];
    const projectClientIds = new Set(
      projects.map((p) => p.clientId).filter((id): id is string => Boolean(id))
    );
    if (editingSiteDetail?.clientId) {
      projectClientIds.add(editingSiteDetail.clientId);
    }
    return clients
      .filter((c) => projectClientIds.has(c.id))
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' }));
  }, [clients, projects, editingSiteDetail?.clientId]);

  const form = useForm<z.infer<typeof siteDetailSchema>>({
    resolver: zodResolver(siteDetailSchema),
    defaultValues: DEFAULT_VALUES,
  });

  useEffect(() => {
    if (!open) return;
    if (editingSiteDetail) {
      const rawAmc = editingSiteDetail.amcType as string | undefined;
      const normalizedAmc: AMCType | undefined =
        rawAmc === 'non ADMCC'
          ? 'NONE'
          : rawAmc === 'ADMCC' || rawAmc === 'SIRA' || rawAmc === 'NONE'
            ? rawAmc
            : undefined;
      const rawSiteType = editingSiteDetail.siteType as SiteDetailType | undefined;
      const normalizedSiteType =
        rawSiteType === 'CCTV' || rawSiteType === 'Networking' || rawSiteType === 'Both'
          ? rawSiteType
          : undefined;

      form.reset({
        name: editingSiteDetail.name || '',
        clientId: editingSiteDetail.clientId || '',
        projectId: editingSiteDetail.projectId || '',
        siteType: normalizedSiteType,
        amcType: normalizedAmc,
        entityStatus: editingSiteDetail.entityStatus || '',
        verificationStatus: editingSiteDetail.verificationStatus || 'Unverified',
        operationalStatus: editingSiteDetail.operationalStatus || 'Open',
        address: editingSiteDetail.address || '',
        latitude:
          editingSiteDetail.latitude !== undefined && editingSiteDetail.latitude !== null
            ? Number(editingSiteDetail.latitude)
            : undefined,
        longitude:
          editingSiteDetail.longitude !== undefined && editingSiteDetail.longitude !== null
            ? Number(editingSiteDetail.longitude)
            : undefined,
        contactPerson: editingSiteDetail.contactPerson || '',
        contactPhone: editingSiteDetail.contactPhone || '',
        notes: editingSiteDetail.notes || '',
        mccId: editingSiteDetail.mccId || '',
        totalCameras: editingSiteDetail.totalCameras ?? 0,
        totalNvrs: editingSiteDetail.totalNvrs ?? 0,
      });
    } else {
      form.reset(DEFAULT_VALUES);
    }
  }, [open, editingSiteDetail, form]);

  const selectedClientId = form.watch('clientId');
  const siteType = form.watch('siteType');
  const amcType = form.watch('amcType');
  const verificationStatus = form.watch('verificationStatus');
  const latitude = form.watch('latitude');
  const longitude = form.watch('longitude');

  const isLocked = isEditMode && verificationStatus === 'Verified';

  // Autofill ADMCC defaults when picking a client in Add mode
  useEffect(() => {
    if (!open || isEditMode || !selectedClientId || !clients) return;
    const client = clients.find((c) => c.id === selectedClientId);
    if (client?.amcType === 'ADMCC') {
      form.setValue('siteType', 'CCTV');
      form.setValue('amcType', 'ADMCC');
      if (client.mccId) {
        form.setValue('mccId', client.mccId);
      }
      if (amcs) {
        const associatedAmc = amcs.find((a) => a.clientId === selectedClientId);
        form.setValue('entityStatus', associatedAmc?.entityStatus || '');
      }
    } else {
      form.setValue('entityStatus', '');
    }
  }, [open, isEditMode, selectedClientId, clients, amcs, form]);

  const clientProjects = useMemo(() => {
    if (!selectedClientId || !projects) return [];
    return projects.filter((p) => p.clientId === selectedClientId);
  }, [projects, selectedClientId]);

  useEffect(() => {
    const currentProjId = form.getValues('projectId');
    if (selectedClientId && currentProjId && !clientProjects.some((p) => p.id === currentProjId)) {
      form.setValue('projectId', '');
    }
  }, [selectedClientId, clientProjects, form]);

  const handlePinLocation = () => {
    if (!navigator.geolocation) {
      toast({
        variant: 'destructive',
        title: 'Geolocation not supported',
        description: 'Your browser does not support geolocation.',
      });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        form.setValue('latitude', position.coords.latitude, { shouldDirty: true });
        form.setValue('longitude', position.coords.longitude, { shouldDirty: true });
        toast({
          title: 'Location Pinned',
          description: 'Current GPS coordinates attached to the site detail.',
        });
      },
      (error) => {
        toast({
          variant: 'destructive',
          title: 'Location Error',
          description: error.message || 'Could not get current location.',
        });
      }
    );
  };

  const handleClose = () => {
    onOpenChange(false);
    setOpenClientPopover(false);
    setOpenProjectPopover(false);
  };

  const onSubmit = async (values: z.infer<typeof siteDetailSchema>) => {
    if (!firestore || isSubmitting) return;
    const trimmedName = values.name.trim();

    const isDuplicate = (existingSites || []).some(
      (s) =>
        s.id !== editingSiteDetail?.id &&
        (s.name || '').trim().toLowerCase() === trimmedName.toLowerCase() &&
        s.clientId === values.clientId
    );
    if (isDuplicate) {
      toast({
        variant: 'destructive',
        title: 'Duplicate Site',
        description: `A site named "${trimmedName}" already exists for this client.`,
      });
      return;
    }

    const selectedClient = clients?.find((c) => c.id === values.clientId);
    const clientName = selectedClient?.name || editingSiteDetail?.clientName || '';
    if (!clientName) {
      toast({ variant: 'destructive', title: 'Error', description: 'Invalid client selected.' });
      return;
    }
    const selectedProject = projects?.find((p) => p.id === values.projectId);

    setIsSubmitting(true);
    try {
      const payload: Record<string, any> = {
        name: trimmedName,
        clientId: values.clientId,
        clientName,
        projectId: values.projectId || '',
        projectName: selectedProject?.name || (editingSiteDetail && editingSiteDetail.projectId === values.projectId ? editingSiteDetail.projectName : '') || '',
        siteType: values.siteType || null,
        amcType: values.siteType === 'CCTV' || values.siteType === 'Both' ? values.amcType || null : null,
        entityStatus: values.entityStatus || '',
        verificationStatus: values.verificationStatus || 'Unverified',
        operationalStatus: values.operationalStatus || 'Open',
        address: values.address || '',
        contactPerson: values.contactPerson || '',
        contactPhone: values.contactPhone || '',
        notes: values.notes || '',
        mccId: values.mccId || '',
        totalCameras: values.totalCameras ?? 0,
        totalNvrs: values.totalNvrs ?? 0,
      };
      if (values.latitude !== undefined) payload.latitude = values.latitude;
      if (values.longitude !== undefined) payload.longitude = values.longitude;

      if (editingSiteDetail) {
        payload.updatedAt = new Date().toISOString();
        await apiUpdateDoc(`siteDetails/${editingSiteDetail.id}`, payload);
        toast({
          title: 'Site Detail Updated',
          description: `"${trimmedName}" has been updated.`,
        });
      } else {
        payload.createdAt = new Date().toISOString();
        Object.keys(payload).forEach((k) => {
          if (payload[k] === undefined || payload[k] === null) delete payload[k];
        });
        await apiAddDoc('siteDetails', payload);
        toast({
          title: 'Site Detail Created',
          description: `A new site detail for ${clientName} has been created.`,
        });
      }

      onSaved?.();
      handleClose();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: isEditMode ? 'Update Failed' : 'Creation Failed',
        description: error?.message || 'Could not save site detail.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => !next && handleClose()}>
        <DialogContent className="sm:max-w-3xl p-0 overflow-hidden rounded-2xl border-0 shadow-2xl bg-white flex flex-col gap-0 [&>button]:hidden max-h-[90vh]">
          {/* Forest-Green Gradient Header */}
          <div className="shrink-0 bg-gradient-to-r from-[#1d442d] via-[#2b5e40] to-[#52946c] px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center shrink-0 text-white">
                {isLocked ? <Lock className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
              </div>
              <DialogHeader className="text-left space-y-0.5 m-0 p-0 pr-0 bg-none">
                <DialogTitle className="text-base font-bold text-white leading-tight">
                  {isEditMode
                    ? isLocked
                      ? `Site Detail (Verified & Locked) — ${editingSiteDetail?.name}`
                      : `Edit Site Detail — ${editingSiteDetail?.name}`
                    : 'Create New Site Detail'}
                </DialogTitle>
                <DialogDescription className="text-xs text-emerald-100/90 leading-tight">
                  {isLocked
                    ? 'This site is Verified. Toggle Verification off to unlock editing.'
                    : 'Configure client, project, site type, technical parameters, and geolocation.'}
                </DialogDescription>
              </DialogHeader>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Scrollable White Body */}
          <Form {...form}>
            <form
              onSubmit={form.handleSubmit(onSubmit)}
              className="flex-1 overflow-y-auto px-5 py-4 bg-white space-y-4"
            >
              {/* Status Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#f8fbf9] border border-emerald-200/70">
                <FormField
                  control={form.control}
                  name="operationalStatus"
                  render={({ field }) => (
                    <FormItem className="space-y-0 flex items-center gap-2">
                      <FormLabel className="text-xs font-semibold text-gray-700">Ops Status:</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value} disabled={isLocked}>
                        <FormControl>
                          <SelectTrigger className="h-8 text-xs rounded-lg border-emerald-200/80 w-28 bg-white">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className="rounded-xl">
                          <SelectItem value="Open" className="text-xs">Open</SelectItem>
                          <SelectItem value="Closed" className="text-xs">Closed</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />

                {canVerify && (
                  <FormField
                    control={form.control}
                    name="verificationStatus"
                    render={({ field }) => (
                      <FormItem className="space-y-0 flex items-center gap-2">
                        <FormLabel
                          className={cn(
                            'text-xs font-bold uppercase',
                            field.value === 'Verified' ? 'text-[#1d442d]' : 'text-gray-500'
                          )}
                        >
                          {field.value}
                        </FormLabel>
                        <FormControl>
                          <Switch
                            checked={field.value === 'Verified'}
                            onCheckedChange={(checked) =>
                              field.onChange(checked ? 'Verified' : 'Unverified')
                            }
                            className="data-[state=checked]:bg-[#1d442d]"
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />
                )}
              </div>

              {/* Section 1: General Information */}
              <div className="space-y-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  General Information
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-6">
                        <FormLabel className="text-xs font-semibold text-gray-700">Site Name *</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="e.g. Downtown Office"
                            {...field}
                            disabled={isLocked}
                            className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                          />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="clientId"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-6">
                        <FormLabel className="text-xs font-semibold text-gray-700">Client *</FormLabel>
                        <div className="flex items-center gap-1.5">
                          <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  type="button"
                                  variant="outline"
                                  role="combobox"
                                  disabled={isLocked}
                                  className={cn(
                                    'w-full justify-between h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 font-normal',
                                    !field.value && 'text-muted-foreground'
                                  )}
                                >
                                  <span className="truncate">
                                    {field.value
                                      ? projectClients.find((c) => c.id === field.value)?.name ||
                                        clients?.find((c) => c.id === field.value)?.name ||
                                        editingSiteDetail?.clientName ||
                                        'Select a project client'
                                      : 'Select a project client'}
                                  </span>
                                  <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[300px] p-0 rounded-xl" align="start">
                              <Command>
                                <CommandInput placeholder="Search project clients..." className="text-xs" />
                                <CommandList>
                                  <CommandEmpty className="py-3 text-center text-xs text-gray-500">
                                    No project client found.
                                  </CommandEmpty>
                                  <CommandGroup>
                                    {projectClients.map((client) => (
                                      <CommandItem
                                        key={client.id}
                                        value={`${client.name} ${client.companyName || ''} ${client.id}`}
                                        className="text-xs cursor-pointer"
                                        onSelect={() => {
                                          form.setValue(
                                            'clientId',
                                            client.id === field.value ? '' : client.id,
                                            { shouldValidate: true, shouldDirty: true }
                                          );
                                          setOpenClientPopover(false);
                                        }}
                                      >
                                        <Check
                                          className={cn(
                                            'mr-2 h-3.5 w-3.5 text-[#52ab76]',
                                            client.id === field.value ? 'opacity-100' : 'opacity-0'
                                          )}
                                        />
                                        <span className="truncate">{client.name}</span>
                                      </CommandItem>
                                    ))}
                                  </CommandGroup>
                                </CommandList>
                              </Command>
                            </PopoverContent>
                          </Popover>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            disabled={isLocked}
                            onClick={() => setShowAddClientDialog(true)}
                            className="h-9 w-9 shrink-0 rounded-xl border-emerald-200/80 hover:bg-emerald-50"
                            title="Add new client"
                          >
                            <Plus className="h-4 w-4 text-[#1d442d]" />
                          </Button>
                        </div>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="siteType"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-6">
                        <FormLabel className="text-xs font-semibold text-gray-700">
                          Site Type (Optional)
                        </FormLabel>
                        <div className="flex items-center gap-1.5">
                          {siteTypes.map((st) => {
                            const active = field.value === st;
                            return (
                              <button
                                key={st}
                                type="button"
                                disabled={isLocked}
                                onClick={() => field.onChange(active ? undefined : st)}
                                className={cn(
                                  'flex-1 h-9 rounded-xl text-xs font-bold border transition-colors disabled:opacity-50',
                                  active
                                    ? 'bg-[#1d442d] text-white border-[#1d442d] shadow-xs'
                                    : 'bg-[#f8fbf9] text-gray-700 border-emerald-200/80 hover:bg-emerald-50'
                                )}
                              >
                                {st}
                              </button>
                            );
                          })}
                        </div>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="projectId"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-6">
                        <FormLabel className="text-xs font-semibold text-gray-700">
                          Project (Optional)
                        </FormLabel>
                        <Popover open={openProjectPopover} onOpenChange={setOpenProjectPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                type="button"
                                variant="outline"
                                role="combobox"
                                disabled={isLocked || !selectedClientId}
                                className={cn(
                                  'w-full justify-between h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 font-normal',
                                  !field.value && 'text-muted-foreground'
                                )}
                              >
                                <span className="truncate">
                                  {field.value
                                    ? clientProjects.find((p) => p.id === field.value)?.name ||
                                      editingSiteDetail?.projectName ||
                                      'Select a project'
                                    : !selectedClientId
                                      ? 'Select a client first'
                                      : 'Select a project'}
                                </span>
                                <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[300px] p-0 rounded-xl" align="start">
                            <Command>
                              <CommandInput placeholder="Search projects..." className="text-xs" />
                              <CommandList>
                                <CommandEmpty className="py-3 text-center text-xs text-gray-500">
                                  No projects found for this client.
                                </CommandEmpty>
                                <CommandGroup>
                                  {clientProjects.map((project) => (
                                    <CommandItem
                                      key={project.id}
                                      value={`${project.name} ${project.id}`}
                                      className="text-xs cursor-pointer"
                                      onSelect={() => {
                                        form.setValue(
                                          'projectId',
                                          project.id === field.value ? '' : project.id,
                                          { shouldDirty: true }
                                        );
                                        setOpenProjectPopover(false);
                                      }}
                                    >
                                      <Check
                                        className={cn(
                                          'mr-2 h-3.5 w-3.5 text-[#52ab76]',
                                          project.id === field.value ? 'opacity-100' : 'opacity-0'
                                        )}
                                      />
                                      <span className="truncate">{project.name}</span>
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
                    name="contactPerson"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-6">
                        <FormLabel className="text-xs font-semibold text-gray-700">
                          On-site Contact (Optional)
                        </FormLabel>
                        <FormControl>
                          <Input
                            placeholder="John Doe"
                            {...field}
                            value={field.value ?? ''}
                            disabled={isLocked}
                            className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="contactPhone"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-6">
                        <FormLabel className="text-xs font-semibold text-gray-700">
                          Contact Phone (Optional)
                        </FormLabel>
                        <FormControl>
                          <Input
                            placeholder="+971 50 123 4567"
                            {...field}
                            value={field.value ?? ''}
                            disabled={isLocked}
                            className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="address"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-7">
                        <FormLabel className="text-xs font-semibold text-gray-700">
                          Address (Optional)
                        </FormLabel>
                        <FormControl>
                          <Input
                            placeholder="123 Main St, Dubai, UAE"
                            {...field}
                            value={field.value ?? ''}
                            disabled={isLocked}
                            className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                          />
                        </FormControl>
                      </FormItem>
                    )}
                  />

                  <div className="sm:col-span-5 space-y-2">
                    <FormLabel className="text-xs font-semibold text-gray-700 block">
                      GPS Location (Optional)
                    </FormLabel>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isLocked}
                        onClick={handlePinLocation}
                        className="h-9 flex-1 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 hover:bg-emerald-50 text-[#1d442d] font-semibold"
                      >
                        <MapPin className="mr-1.5 h-3.5 w-3.5" />
                        {latitude && longitude ? 'Update Pin' : 'Pin Current Location'}
                      </Button>
                      {latitude && longitude && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={isLocked}
                          onClick={() => {
                            form.setValue('latitude', undefined, { shouldDirty: true });
                            form.setValue('longitude', undefined, { shouldDirty: true });
                          }}
                          className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                          title="Clear pinned GPS"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Technical & CCTV Details */}
              {(siteType === 'CCTV' || siteType === 'Both') && (
                <div className="space-y-3 pt-2 border-t border-gray-100">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                    Technical &amp; CCTV Details
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <FormField
                      control={form.control}
                      name="amcType"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-6">
                          <FormLabel className="text-xs font-semibold text-gray-700">CCTV Type</FormLabel>
                          <div className="flex items-center gap-1.5">
                            {amcTypes.map((type) => {
                              const active = field.value === type;
                              return (
                                <button
                                  key={type}
                                  type="button"
                                  disabled={isLocked}
                                  onClick={() => field.onChange(active ? undefined : type)}
                                  className={cn(
                                    'flex-1 h-9 rounded-xl text-xs font-bold border transition-colors disabled:opacity-50',
                                    active
                                      ? 'bg-[#1d442d] text-white border-[#1d442d] shadow-xs'
                                      : 'bg-[#f8fbf9] text-gray-700 border-emerald-200/80 hover:bg-emerald-50'
                                  )}
                                >
                                  {type}
                                </button>
                              );
                            })}
                          </div>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="mccId"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-3">
                          <FormLabel className="text-xs font-semibold text-gray-700">Entity ID</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="MCC ID"
                              {...field}
                              value={field.value ?? ''}
                              readOnly={amcType === 'ADMCC'}
                              disabled={isLocked}
                              className={cn(
                                'h-9 text-xs rounded-xl border-emerald-200/80 font-mono',
                                amcType === 'ADMCC' ? 'bg-gray-50 text-gray-500' : 'bg-[#f8fbf9]'
                              )}
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="entityStatus"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-3">
                          <FormLabel className="text-xs font-semibold text-gray-700">Entity Status</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="From AMC"
                              {...field}
                              value={field.value ?? ''}
                              readOnly
                              className="h-9 text-xs rounded-xl border-emerald-200/80 bg-gray-50 text-gray-500 capitalize"
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="totalCameras"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-6">
                          <FormLabel className="text-xs font-semibold text-gray-700">Total Cameras</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={0}
                              value={field.value ?? 0}
                              readOnly
                              className="h-9 text-xs rounded-xl border-emerald-200/80 bg-gray-50 text-gray-500"
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="totalNvrs"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-6">
                          <FormLabel className="text-xs font-semibold text-gray-700">Total NVRs</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={0}
                              value={field.value ?? 0}
                              onChange={field.onChange}
                              disabled={isLocked}
                              className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>
                </div>
              )}

              {/* Section 3: Additional Notes */}
              <div className="space-y-2 pt-2 border-t border-gray-100">
                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                        Additional Notes (Optional)
                      </FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Enter access codes, rack location, or site instructions..."
                          {...field}
                          value={field.value ?? ''}
                          disabled={isLocked}
                          className="min-h-[70px] text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>

              {/* Sticky Bottom Footer */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 sticky bottom-0 bg-white">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleClose}
                  className="rounded-xl px-6 h-10 border-gray-200 text-gray-700 font-bold text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting || (isLocked && !canVerify)}
                  className="rounded-xl px-6 h-10 bg-[#1d442d] hover:bg-[#163623] text-white font-bold text-xs shadow-sm"
                >
                  {isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                  {isEditMode ? 'Save Changes' : 'Create Site Detail'}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <ClientFormDialog open={showAddClientDialog} onOpenChange={setShowAddClientDialog} />
    </>
  );
}
