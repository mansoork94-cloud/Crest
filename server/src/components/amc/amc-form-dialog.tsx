'use client';

import { useState, useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { collection } from 'firebase/firestore';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { apiAddDoc, apiUpdateDoc } from '@/lib/api-mutations';
import { generatePpmSchedules } from '@/lib/amc-utils';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { AMC, AMCType, AMCEntityStatus, AMCStatus, Client, SiteDetailType } from '@/lib/types';
import { ClientFormDialog } from '@/components/clients/client-form-dialog';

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
import { Check, ChevronsUpDown, Loader2, Plus, Wrench, X } from 'lucide-react';

const amcSchema = z
  .object({
    name: z.string().min(1, { message: 'Please enter an AMC name.' }),
    clientId: z.string().min(1, { message: 'Please select a client.' }),
    amcType: z.enum(['ADMCC', 'SIRA', 'NONE'], { required_error: 'Please select an AMC type.' }),
    siteType: z.enum(['CCTV', 'Networking', 'Both']).optional(),
    mccId: z.string().optional(),
    totalCamera: z.coerce.number().min(0).optional(),
    totalNVR: z.coerce.number().min(0).optional(),
    startDate: z.string().min(1, { message: 'Please select a start date.' }),
    endDate: z.string().min(1, { message: 'Please select an end date.' }),
    contractValue: z.coerce.number().min(0, { message: 'Contract value must be non-negative.' }),
    details: z.string().optional(),
    entityStatus: z.enum(['comply', 'non comply']).optional(),
    ppmFrequency: z.coerce.number().int().min(0, { message: 'PPM Frequency must be non-negative.' }),
    status: z.enum(['active', 'expired', 'cancelled']),
  })
  .refine(
    (data) => {
      if (data.amcType === 'ADMCC') {
        return !!data.mccId && data.mccId.trim().length > 0;
      }
      return true;
    },
    {
      message: 'Entity ID is required for ADMCC type.',
      path: ['mccId'],
    }
  );

const amcTypes: AMCType[] = ['ADMCC', 'SIRA', 'NONE'];
const siteTypes: SiteDetailType[] = ['CCTV', 'Networking', 'Both'];
const entityStatuses: AMCEntityStatus[] = ['comply', 'non comply'];
const amcStatuses: AMCStatus[] = ['active', 'expired', 'cancelled'];

const DEFAULT_VALUES: z.infer<typeof amcSchema> = {
  name: '',
  clientId: '',
  amcType: 'ADMCC',
  siteType: 'CCTV',
  mccId: '',
  totalCamera: 0,
  totalNVR: 0,
  startDate: '',
  endDate: '',
  contractValue: 0,
  details: '',
  entityStatus: undefined,
  ppmFrequency: 4,
  status: 'active',
};

interface AmcFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingAmc?: AMC | null;
  onSaved?: () => void;
}

export function AmcFormDialog({ open, onOpenChange, editingAmc, onSaved }: AmcFormDialogProps) {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEditMode = Boolean(editingAmc);

  const amcsCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'amcs') : null),
    [firestore]
  );
  const { data: existingAmcs } = useCollection<AMC>(amcsCollection);

  const clientsCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'clients') : null),
    [firestore]
  );
  const { data: clients } = useCollection<Client>(clientsCollection);

  const sortedClients = useMemo(
    () =>
      [...(clients || [])].sort((a, b) =>
        (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' })
      ),
    [clients]
  );

  const form = useForm<z.infer<typeof amcSchema>>({
    resolver: zodResolver(amcSchema),
    defaultValues: DEFAULT_VALUES,
  });

  useEffect(() => {
    if (!open) return;
    if (editingAmc) {
      const normalizedAmcType: AMCType =
        editingAmc.amcType === 'ADMCC' || editingAmc.amcType === 'SIRA' || editingAmc.amcType === 'NONE'
          ? editingAmc.amcType
          : 'NONE';
      const normalizedSiteType: SiteDetailType | undefined =
        editingAmc.siteType === 'CCTV' || editingAmc.siteType === 'Networking' || editingAmc.siteType === 'Both'
          ? editingAmc.siteType
          : undefined;
      const normalizedEntityStatus: AMCEntityStatus | undefined =
        editingAmc.entityStatus === 'comply' || editingAmc.entityStatus === 'non comply'
          ? editingAmc.entityStatus
          : undefined;
      const normalizedStatus: AMCStatus =
        editingAmc.status === 'active' || editingAmc.status === 'expired' || editingAmc.status === 'cancelled'
          ? editingAmc.status
          : 'active';

      form.reset({
        name: editingAmc.name || '',
        clientId: editingAmc.clientId || '',
        amcType: normalizedAmcType,
        siteType: normalizedSiteType,
        mccId: editingAmc.mccId || '',
        totalCamera: editingAmc.totalCamera ?? 0,
        totalNVR: editingAmc.totalNVR ?? 0,
        startDate: editingAmc.startDate ? String(editingAmc.startDate).slice(0, 10) : '',
        endDate: editingAmc.endDate ? String(editingAmc.endDate).slice(0, 10) : '',
        contractValue: editingAmc.contractValue ?? 0,
        details: editingAmc.details || '',
        entityStatus: normalizedEntityStatus,
        ppmFrequency: editingAmc.ppmFrequency ?? 0,
        status: normalizedStatus,
      });
    } else {
      form.reset(DEFAULT_VALUES);
    }
  }, [open, editingAmc, form]);

  const amcType = form.watch('amcType');
  const selectedClientId = form.watch('clientId');

  // Autofill ADMCC defaults when picking a client in Add mode
  useEffect(() => {
    if (!open || isEditMode || !selectedClientId || !clients) return;
    const client = clients.find((c) => c.id === selectedClientId);
    if (client?.amcType === 'ADMCC') {
      form.setValue('amcType', 'ADMCC');
      form.setValue('siteType', 'CCTV');
      if (client.mccId) {
        form.setValue('mccId', client.mccId);
      }
    }
  }, [open, isEditMode, selectedClientId, clients, form]);

  const handleClose = () => {
    onOpenChange(false);
    setOpenClientPopover(false);
  };

  const onSubmit = async (values: z.infer<typeof amcSchema>) => {
    if (!firestore || isSubmitting) return;

    const trimmedName = values.name.trim();
    const trimmedMccId = (values.mccId || '').trim();

    // Duplicate checks (excluding current record when editing)
    const isDuplicateName = (existingAmcs || []).some(
      (a) =>
        a.id !== editingAmc?.id &&
        (a.name || '').trim().toLowerCase() === trimmedName.toLowerCase() &&
        a.clientId === values.clientId
    );
    if (isDuplicateName) {
      toast({
        variant: 'destructive',
        title: 'Duplicate AMC',
        description: `An AMC named "${trimmedName}" already exists for this client.`,
      });
      return;
    }

    if (values.amcType === 'ADMCC' && trimmedMccId) {
      const isDuplicateMcc = (existingAmcs || []).some(
        (a) =>
          a.id !== editingAmc?.id &&
          a.amcType === 'ADMCC' &&
          (a.mccId || '').trim().toLowerCase() === trimmedMccId.toLowerCase()
      );
      if (isDuplicateMcc) {
        toast({
          variant: 'destructive',
          title: 'Duplicate Entity ID',
          description: `The Entity ID "${trimmedMccId}" is already registered in another AMC.`,
        });
        return;
      }
    }

    const selectedClient = clients?.find((c) => c.id === values.clientId);
    const clientName = selectedClient?.name || editingAmc?.clientName || '';
    if (!clientName) {
      toast({ variant: 'destructive', title: 'Error', description: 'Invalid client selected.' });
      return;
    }

    setIsSubmitting(true);
    try {
      if (editingAmc) {
        const oldStart = editingAmc.startDate ? String(editingAmc.startDate).slice(0, 10) : '';
        const oldEnd = editingAmc.endDate ? String(editingAmc.endDate).slice(0, 10) : '';
        const hasScheduleChanged =
          oldStart !== values.startDate ||
          oldEnd !== values.endDate ||
          (editingAmc.ppmFrequency ?? 0) !== values.ppmFrequency;

        let ppmVisits = editingAmc.ppmVisits || [];
        if (hasScheduleChanged) {
          const existingCompletedVisits = (editingAmc.ppmVisits || []).filter(
            (v) => v.status !== 'Scheduled'
          );
          const newScheduledVisits = generatePpmSchedules(
            values.startDate,
            values.endDate,
            values.ppmFrequency
          ).map((visit) => ({
            ...visit,
            id: `ppm-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
          }));
          ppmVisits = [...existingCompletedVisits, ...newScheduledVisits];
        }

        const allMemberUids = ppmVisits.flatMap((v) => v.members?.map((m) => m.uid) || []);
        const memberUids = [...new Set(allMemberUids)];

        const updatedData: Record<string, any> = {
          ...values,
          name: trimmedName,
          mccId: values.amcType === 'ADMCC' ? trimmedMccId : '',
          clientName,
          ppmVisits,
          memberUids,
          updatedAt: new Date().toISOString(),
        };
        Object.keys(updatedData).forEach((k) => {
          if (updatedData[k] === undefined) delete updatedData[k];
        });

        await apiUpdateDoc(`amcs/${editingAmc.id}`, updatedData);
        toast({
          title: 'AMC Updated',
          description: `"${trimmedName}" for ${clientName} has been updated.`,
        });
      } else {
        const ppmVisits = generatePpmSchedules(
          values.startDate,
          values.endDate,
          values.ppmFrequency
        ).map((visit) => ({
          ...visit,
          id: `ppm-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        }));

        const newAmcData: Record<string, any> = {
          ...values,
          name: trimmedName,
          mccId: values.amcType === 'ADMCC' ? trimmedMccId : '',
          clientName,
          createdAt: new Date().toISOString(),
          ppmVisits,
          memberUids: [],
        };
        Object.keys(newAmcData).forEach((k) => {
          if (newAmcData[k] === undefined) delete newAmcData[k];
        });

        await apiAddDoc('amcs', newAmcData);
        toast({
          title: 'AMC Created',
          description: `A new AMC for ${clientName} has been created.`,
        });
      }

      onSaved?.();
      handleClose();
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: isEditMode ? 'Update Failed' : 'Creation Failed',
        description: error?.message || 'Could not save AMC contract.',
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
                <Wrench className="h-5 w-5" />
              </div>
              <DialogHeader className="text-left space-y-0.5 m-0 p-0 pr-0 bg-none">
                <DialogTitle className="text-base font-bold text-white leading-tight">
                  {isEditMode ? `Edit AMC — ${editingAmc?.name}` : 'Create New AMC'}
                </DialogTitle>
                <DialogDescription className="text-xs text-emerald-100/90 leading-tight">
                  {isEditMode
                    ? 'Update contract details, compliance status, and PPM schedule.'
                    : 'Configure Annual Maintenance Contract terms, compliance ID, and PPM visits.'}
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
              {/* Section 1: Contract Identity */}
              <div className="space-y-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  Contract Identity
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-5">
                        <FormLabel className="text-xs font-semibold text-gray-700">AMC Name *</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="e.g. Annual CCTV Maintenance 2026"
                            {...field}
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
                      <FormItem className="sm:col-span-5">
                        <FormLabel className="text-xs font-semibold text-gray-700">Client *</FormLabel>
                        <div className="flex items-center gap-1.5">
                          <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                            <PopoverTrigger asChild>
                              <FormControl>
                                <Button
                                  type="button"
                                  variant="outline"
                                  role="combobox"
                                  className={cn(
                                    'w-full justify-between h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 font-normal',
                                    !field.value && 'text-muted-foreground'
                                  )}
                                >
                                  <span className="truncate">
                                    {field.value
                                      ? sortedClients.find((c) => c.id === field.value)?.name ||
                                        editingAmc?.clientName ||
                                        'Select client'
                                      : 'Select client'}
                                  </span>
                                  <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                                </Button>
                              </FormControl>
                            </PopoverTrigger>
                            <PopoverContent className="w-[300px] p-0 rounded-xl" align="start">
                              <Command>
                                <CommandInput placeholder="Search clients..." className="text-xs" />
                                <CommandList>
                                  <CommandEmpty className="py-3 text-center text-xs text-gray-500">
                                    No client found.
                                  </CommandEmpty>
                                  <CommandGroup>
                                    {sortedClients.map((client) => (
                                      <CommandItem
                                        key={client.id}
                                        value={`${client.name} ${client.companyName || ''} ${client.id}`}
                                        className="text-xs cursor-pointer"
                                        onSelect={() => {
                                          form.setValue('clientId', client.id, {
                                            shouldValidate: true,
                                            shouldDirty: true,
                                          });
                                          setOpenClientPopover(false);
                                        }}
                                      >
                                        <Check
                                          className={cn(
                                            'mr-2 h-3.5 w-3.5 text-[#52ab76]',
                                            field.value === client.id ? 'opacity-100' : 'opacity-0'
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
                    name="status"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2">
                        <FormLabel className="text-xs font-semibold text-gray-700">Status</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 capitalize">
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="rounded-xl">
                            {amcStatuses.map((s) => (
                              <SelectItem key={s} value={s} className="text-xs capitalize">
                                {s}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              {/* Section 2: AMC Type & Technical Specs */}
              <div className="space-y-3 pt-1 border-t border-gray-100">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500 pt-2">
                  Classification &amp; Technical
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <FormField
                    control={form.control}
                    name="amcType"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-6">
                        <FormLabel className="text-xs font-semibold text-gray-700">AMC Type *</FormLabel>
                        <div className="flex items-center gap-1.5">
                          {amcTypes.map((t) => {
                            const active = field.value === t;
                            return (
                              <button
                                key={t}
                                type="button"
                                onClick={() => field.onChange(t)}
                                className={cn(
                                  'flex-1 h-9 rounded-xl text-xs font-bold border transition-colors',
                                  active
                                    ? 'bg-[#1d442d] text-white border-[#1d442d] shadow-xs'
                                    : 'bg-[#f8fbf9] text-gray-700 border-emerald-200/80 hover:bg-emerald-50'
                                )}
                              >
                                {t}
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
                    name="siteType"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-6">
                        <FormLabel className="text-xs font-semibold text-gray-700">Site Type</FormLabel>
                        <div className="flex items-center gap-1.5">
                          {siteTypes.map((st) => {
                            const active = field.value === st;
                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() => field.onChange(active ? undefined : st)}
                                className={cn(
                                  'flex-1 h-9 rounded-xl text-xs font-bold border transition-colors',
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
                </div>

                {amcType === 'ADMCC' && (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-3 rounded-xl bg-emerald-50/50 border border-emerald-200/70">
                    <FormField
                      control={form.control}
                      name="mccId"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-4">
                          <FormLabel className="text-xs font-semibold text-gray-700">
                            Entity ID (MCC) *
                          </FormLabel>
                          <FormControl>
                            <Input
                              placeholder="e.g. MCC-12345"
                              {...field}
                              className="h-9 text-xs rounded-xl bg-white border-emerald-200/80 font-mono"
                            />
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="entityStatus"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-4">
                          <FormLabel className="text-xs font-semibold text-gray-700">
                            Entity Status
                          </FormLabel>
                          <Select onValueChange={field.onChange} value={field.value || ''}>
                            <FormControl>
                              <SelectTrigger className="h-9 text-xs rounded-xl bg-white border-emerald-200/80 capitalize">
                                <SelectValue placeholder="Select status" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent className="rounded-xl">
                              {entityStatuses.map((es) => (
                                <SelectItem key={es} value={es} className="text-xs capitalize">
                                  {es}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="totalCamera"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-2">
                          <FormLabel className="text-xs font-semibold text-gray-700">Cameras</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={0}
                              {...field}
                              className="h-9 text-xs rounded-xl bg-white border-emerald-200/80"
                            />
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="totalNVR"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-2">
                          <FormLabel className="text-xs font-semibold text-gray-700">NVRs</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min={0}
                              {...field}
                              className="h-9 text-xs rounded-xl bg-white border-emerald-200/80"
                            />
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />
                  </div>
                )}
              </div>

              {/* Section 3: Schedule & Value */}
              <div className="space-y-3 pt-1 border-t border-gray-100">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-500 pt-2">
                  Contract Period, Value &amp; PPM Schedule
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <FormField
                    control={form.control}
                    name="startDate"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-3">
                        <FormLabel className="text-xs font-semibold text-gray-700">Start Date *</FormLabel>
                        <FormControl>
                          <Input
                            type="date"
                            {...field}
                            className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                          />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="endDate"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-3">
                        <FormLabel className="text-xs font-semibold text-gray-700">End Date *</FormLabel>
                        <FormControl>
                          <Input
                            type="date"
                            {...field}
                            className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                          />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="contractValue"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-3">
                        <FormLabel className="text-xs font-semibold text-gray-700">
                          Contract Value (AED)
                        </FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min={0}
                            step="any"
                            {...field}
                            className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                          />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="ppmFrequency"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-3">
                        <FormLabel className="text-xs font-semibold text-gray-700">
                          PPM Visits / Year
                        </FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min={0}
                            {...field}
                            className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                          />
                        </FormControl>
                        <FormMessage className="text-[11px]" />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="details"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-gray-700">
                        Contract Details / Notes (Optional)
                      </FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Scope of maintenance, SLA terms, special remarks..."
                          {...field}
                          className="min-h-[70px] text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                        />
                      </FormControl>
                      <FormMessage className="text-[11px]" />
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
                  disabled={isSubmitting}
                  className="rounded-xl px-6 h-10 bg-[#1d442d] hover:bg-[#163623] text-white font-bold text-xs shadow-sm"
                >
                  {isSubmitting && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                  {isEditMode ? 'Save Changes' : 'Create AMC'}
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
