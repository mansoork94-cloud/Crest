'use client';

import { useState, useMemo, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { apiAddDoc, apiUpdateDoc } from '@/lib/api-mutations';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { Client } from '@/lib/types';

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
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import {
  Building2,
  Check,
  ChevronsUpDown,
  Edit,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Plus,
  ShieldCheck,
  User,
  UserCheck,
  X,
} from 'lucide-react';

const clientSchema = z.object({
  name: z.string().min(2, { message: 'Name must be at least 2 characters.' }),
  email: z.string().email({ message: 'Please enter a valid email address.' }).optional().or(z.literal('')),
  companyName: z.string().min(2, { message: 'Company name must be at least 2 characters.' }),
  clientRepresentative: z.string().optional().or(z.literal('')),
  mobileNumber: z.string().min(7, { message: 'Mobile number must be at least 7 digits.' }).optional().or(z.literal('')),
  place: z.string().optional().or(z.literal('')),
  emirates: z.string().optional().or(z.literal('')),
  mapLocation: z.string().url({ message: 'Please enter a valid URL.' }).optional().or(z.literal('')),
  amcType: z.enum(['ADMCC', 'SIRA', 'NONE']).optional(),
  mccId: z.string().optional(),
  status: z.enum(['Open', 'Closed']),
});

const EMIRATES = [
  'Abu Dhabi',
  'Dubai',
  'Sharjah',
  'Ajman',
  'Umm Al Quwain',
  'Ras Al Khaimah',
  'Fujairah',
];

const DEFAULT_VALUES: z.infer<typeof clientSchema> = {
  name: '',
  email: '',
  companyName: '',
  clientRepresentative: '',
  mobileNumber: '',
  place: '',
  emirates: '',
  mapLocation: '',
  amcType: 'NONE',
  mccId: '',
  status: 'Open',
};

interface ClientFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingClient?: Client | null;
  onSaved?: () => void;
}

export function ClientFormDialog({
  open,
  onOpenChange,
  editingClient,
  onSaved,
}: ClientFormDialogProps) {
  const isEditing = Boolean(editingClient);
  const firestore = useFirestore();
  const { toast } = useToast();

  const [openCompanyPopover, setOpenCompanyPopover] = useState(false);
  const [showAddCompanyDialog, setShowAddCompanyDialog] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState('');
  const [companyToEdit, setCompanyToEdit] = useState<{ oldName: string; newName: string } | null>(null);
  const [showWarning, setShowWarning] = useState(false);
  const [pendingData, setPendingData] = useState<z.infer<typeof clientSchema> | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const clientsCollection = useMemoFirebase(
    () => (firestore ? collection(firestore, 'clients') : null),
    [firestore]
  );
  const { data: clients } = useCollection<Client>(clientsCollection);

  const companyNames = useMemo(() => {
    if (!clients) return [];
    return [...new Set(clients.map((c) => c.companyName).filter(Boolean))].sort();
  }, [clients]);

  const form = useForm<z.infer<typeof clientSchema>>({
    resolver: zodResolver(clientSchema),
    defaultValues: DEFAULT_VALUES,
  });

  useEffect(() => {
    if (!open) return;
    if (editingClient) {
      form.reset({
        name: editingClient.name || '',
        email: editingClient.email || '',
        companyName: editingClient.companyName || '',
        clientRepresentative: editingClient.clientRepresentative || '',
        mobileNumber: editingClient.mobileNumber || '',
        place: editingClient.place || '',
        emirates: editingClient.emirates || '',
        mapLocation: editingClient.mapLocation || '',
        amcType: (editingClient.amcType as 'ADMCC' | 'SIRA' | 'NONE') || 'NONE',
        mccId: editingClient.mccId || '',
        status: (editingClient.status as 'Open' | 'Closed') || 'Open',
      });
    } else {
      form.reset(DEFAULT_VALUES);
    }
  }, [open, editingClient, form]);

  const amcType = form.watch('amcType');
  const status = form.watch('status');

  const proceedWithSubmit = async (values: z.infer<typeof clientSchema>) => {
    const isDuplicateName = clients?.some(
      (c) =>
        (!editingClient || c.id !== editingClient.id) &&
        c.name.trim().toLowerCase() === values.name.trim().toLowerCase()
    );
    if (isDuplicateName) {
      toast({
        variant: 'destructive',
        title: 'Duplicate Client',
        description: `A client with the name "${values.name}" already exists.`,
      });
      return;
    }

    setIsSaving(true);
    try {
      const dataToSave: Record<string, any> = {
        ...values,
        name: values.name.trim(),
        companyName: values.companyName.trim(),
        ...(isEditing ? {} : { createdAt: new Date().toISOString() }),
      };
      if (values.amcType !== 'ADMCC') {
        dataToSave.mccId = null;
      }

      if (editingClient?.id) {
        await apiUpdateDoc(`clients/${editingClient.id}`, dataToSave);
        toast({
          title: 'Client Updated',
          description: `${values.name} has been updated.`,
        });
      } else {
        await apiAddDoc('clients', dataToSave);
        toast({
          title: 'Client Added',
          description: `${values.name} has been added to the client list.`,
        });
      }

      form.reset(DEFAULT_VALUES);
      onOpenChange(false);
      onSaved?.();
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: isEditing ? 'Update Failed' : 'Creation Failed',
        description: err?.message || 'Could not save client.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  async function onSubmit(values: z.infer<typeof clientSchema>) {
    if (values.amcType === 'ADMCC' && values.mccId?.trim()) {
      const trimmedId = values.mccId.trim().toLowerCase();
      const isDuplicateId = clients?.some(
        (c) =>
          (!editingClient || c.id !== editingClient.id) &&
          c.amcType === 'ADMCC' &&
          c.mccId?.trim().toLowerCase() === trimmedId
      );
      if (isDuplicateId) {
        toast({
          variant: 'destructive',
          title: 'Duplicate Entity ID',
          description: `The Entity ID "${values.mccId}" is already assigned to another client.`,
        });
        return;
      }
    }

    if (!isEditing) {
      const optionalFields: (keyof z.infer<typeof clientSchema>)[] = [
        'email',
        'clientRepresentative',
        'mobileNumber',
        'place',
        'emirates',
        'mapLocation',
      ];
      const hasEmptyFields = optionalFields.some((f) => !values[f]);
      if (hasEmptyFields) {
        setPendingData(values);
        setShowWarning(true);
        return;
      }
    }

    await proceedWithSubmit(values);
  }

  const handleAddNewCompany = () => {
    if (newCompanyName.trim()) {
      form.setValue('companyName', newCompanyName.trim(), { shouldValidate: true });
      setShowAddCompanyDialog(false);
      setNewCompanyName('');
    }
  };

  const handleUpdateCompanyName = async () => {
    if (!firestore || !companyToEdit || !clients) return;
    if (companyToEdit.newName.trim().length < 2) {
      toast({ variant: 'destructive', title: 'Invalid Name' });
      return;
    }
    const batch = writeBatch(firestore);
    clients
      .filter((c) => c.companyName === companyToEdit.oldName)
      .forEach((client) => {
        batch.update(doc(firestore, 'clients', client.id), {
          companyName: companyToEdit.newName.trim(),
        });
      });
    try {
      await batch.commit();
      if (form.getValues('companyName') === companyToEdit.oldName) {
        form.setValue('companyName', companyToEdit.newName.trim());
      }
      setCompanyToEdit(null);
      toast({ title: 'Company Name Updated' });
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Update Failed', description: error.message });
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-3xl p-0 overflow-visible rounded-2xl border-0 shadow-2xl bg-white flex flex-col gap-0 [&>button]:hidden max-h-[90vh]">
          {/* Forest-Green Gradient Header */}
          <div className="shrink-0 rounded-t-2xl bg-gradient-to-r from-[#1d442d] via-[#2b5e40] to-[#52946c] px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center shrink-0 text-white">
                <Building2 className="h-5 w-5" />
              </div>
              <DialogHeader className="text-left space-y-0.5 m-0 p-0 pr-0 bg-none">
                <DialogTitle className="text-base font-bold text-white leading-tight">
                  {isEditing ? `Edit Client — ${editingClient?.name}` : 'Add New Client'}
                </DialogTitle>
                <DialogDescription className="text-xs text-emerald-100/90 leading-tight">
                  Enter client details, organization profile, and classification.
                </DialogDescription>
              </DialogHeader>
            </div>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors shrink-0"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Scrollable White Body */}
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto px-5 py-4 bg-white space-y-4">
                {/* Section 1: Client & Contact Profile */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="h-5 w-5 rounded-full bg-emerald-100 text-[#1d442d] text-[11px] font-bold flex items-center justify-center">
                      1
                    </span>
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      Client &amp; Contact Profile
                    </h3>
                  </div>
                  <div className="grid grid-cols-12 gap-3">
                    <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem className="col-span-12 sm:col-span-6 space-y-1">
                          <FormLabel className="text-xs font-semibold text-gray-700">
                            Client Name <span className="text-destructive">*</span>
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <User className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                              <Input
                                placeholder="e.g. Jane Smith"
                                className="pl-9 h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                                {...field}
                              />
                            </div>
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem className="col-span-12 sm:col-span-6 space-y-1">
                          <FormLabel className="text-xs font-semibold text-gray-700">
                            Email Address
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                              <Input
                                placeholder="jane.smith@example.com"
                                className="pl-9 h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                                {...field}
                              />
                            </div>
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="mobileNumber"
                      render={({ field }) => (
                        <FormItem className="col-span-12 sm:col-span-6 space-y-1">
                          <FormLabel className="text-xs font-semibold text-gray-700">
                            Mobile Number
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Phone className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                              <Input
                                placeholder="e.g. +971 50 123 4567"
                                className="pl-9 h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                                {...field}
                              />
                            </div>
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="clientRepresentative"
                      render={({ field }) => (
                        <FormItem className="col-span-12 sm:col-span-6 space-y-1">
                          <FormLabel className="text-xs font-semibold text-gray-700">
                            Client Representative
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <UserCheck className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                              <Input
                                placeholder="e.g. John Doe"
                                className="pl-9 h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                                {...field}
                              />
                            </div>
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>

                {/* Section 2: Organization & Location Details */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="h-5 w-5 rounded-full bg-emerald-100 text-[#1d442d] text-[11px] font-bold flex items-center justify-center">
                      2
                    </span>
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      Organization &amp; Location Details
                    </h3>
                  </div>
                  <div className="grid grid-cols-12 gap-3">
                    <FormField
                      control={form.control}
                      name="companyName"
                      render={({ field }) => (
                        <FormItem className="col-span-12 space-y-1">
                          <FormLabel className="text-xs font-semibold text-gray-700">
                            Company Name <span className="text-destructive">*</span>
                          </FormLabel>
                          <div className="flex items-center gap-2">
                            <Popover open={openCompanyPopover} onOpenChange={setOpenCompanyPopover}>
                              <PopoverAnchor asChild>
                                <div className="relative flex-1">
                                  <Building2 className="absolute left-3 top-2.5 h-4 w-4 text-gray-400 pointer-events-none" />
                                  <Input
                                    value={field.value}
                                    onChange={(e) => {
                                      field.onChange(e.target.value);
                                    }}
                                    onFocus={() => setOpenCompanyPopover(true)}
                                    placeholder="Select or type company name..."
                                    className="pl-9 pr-9 h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                                  />
                                  <PopoverTrigger asChild>
                                    <button
                                      type="button"
                                      className="absolute right-2 top-1.5 h-6 w-6 flex items-center justify-center text-gray-500 hover:text-[#1d442d]"
                                      aria-label="Toggle companies"
                                    >
                                      <ChevronsUpDown className="h-3.5 w-3.5" />
                                    </button>
                                  </PopoverTrigger>
                                </div>
                              </PopoverAnchor>
                              <PopoverContent
                                portalled={false}
                                align="start"
                                className="w-[var(--radix-popover-trigger-width)] min-w-[280px] p-0 rounded-xl shadow-xl border-emerald-200/80"
                              >
                                <Command>
                                  <CommandInput placeholder="Search company..." className="h-9 text-xs" />
                                  <CommandList className="max-h-48">
                                    <CommandEmpty className="py-3 text-center text-xs text-gray-400">
                                      No company found. Type directly or click +.
                                    </CommandEmpty>
                                    <CommandGroup>
                                      {companyNames.map((company) => (
                                        <CommandItem
                                          key={company}
                                          value={company}
                                          onSelect={() => {
                                            form.setValue('companyName', company, { shouldValidate: true });
                                            setOpenCompanyPopover(false);
                                          }}
                                          className="flex items-center justify-between text-xs cursor-pointer"
                                        >
                                          <span className="flex items-center gap-2 truncate">
                                            <Check
                                              className={cn(
                                                'h-3.5 w-3.5 shrink-0',
                                                field.value === company ? 'opacity-100 text-[#1d442d]' : 'opacity-0'
                                              )}
                                            />
                                            <span className="truncate">{company}</span>
                                          </span>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setOpenCompanyPopover(false);
                                              setCompanyToEdit({ oldName: company, newName: company });
                                            }}
                                            className="p-1 text-gray-400 hover:text-[#1d442d] rounded"
                                            title="Rename company across all clients"
                                          >
                                            <Edit className="h-3 w-3" />
                                          </button>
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
                              onClick={() => setShowAddCompanyDialog(true)}
                              className="h-9 w-9 rounded-xl border-emerald-200/80 text-[#1d442d] hover:bg-emerald-50 shrink-0"
                              title="Add New Company"
                            >
                              <Plus className="h-4 w-4" />
                            </Button>
                          </div>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="place"
                      render={({ field }) => (
                        <FormItem className="col-span-12 sm:col-span-4 space-y-1">
                          <FormLabel className="text-xs font-semibold text-gray-700">
                            City / District
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                              <Input
                                placeholder="e.g. Business Bay"
                                className="pl-9 h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                                {...field}
                              />
                            </div>
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="emirates"
                      render={({ field }) => (
                        <FormItem className="col-span-12 sm:col-span-4 space-y-1">
                          <FormLabel className="text-xs font-semibold text-gray-700">Emirate</FormLabel>
                          <Select value={field.value || ''} onValueChange={field.onChange}>
                            <FormControl>
                              <SelectTrigger className="h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80">
                                <SelectValue placeholder="Select an Emirate" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {EMIRATES.map((em) => (
                                <SelectItem key={em} value={em} className="text-xs">
                                  {em}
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
                      name="mapLocation"
                      render={({ field }) => (
                        <FormItem className="col-span-12 sm:col-span-4 space-y-1">
                          <FormLabel className="text-xs font-semibold text-gray-700">
                            Map Location URL
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Globe className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                              <Input
                                placeholder="https://maps.google.com/..."
                                className="pl-9 h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
                                {...field}
                              />
                            </div>
                          </FormControl>
                          <FormMessage className="text-[11px]" />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>

                {/* Section 3: Classification & Status */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="h-5 w-5 rounded-full bg-emerald-100 text-[#1d442d] text-[11px] font-bold flex items-center justify-center">
                      3
                    </span>
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      Classification &amp; Status
                    </h3>
                  </div>
                  <div className="grid grid-cols-12 gap-3 items-start">
                    <div className={cn('space-y-1', amcType === 'ADMCC' ? 'col-span-12 sm:col-span-5' : 'col-span-12 sm:col-span-7')}>
                      <Label className="text-xs font-semibold text-gray-700">Client Type</Label>
                      <div className="flex items-center gap-2">
                        {(['NONE', 'ADMCC', 'SIRA'] as const).map((typeOpt) => {
                          const active = (amcType || 'NONE') === typeOpt;
                          return (
                            <button
                              key={typeOpt}
                              type="button"
                              onClick={() => form.setValue('amcType', typeOpt)}
                              className={cn(
                                'flex-1 h-9 rounded-xl text-xs font-bold border transition-colors',
                                active
                                  ? 'bg-[#1d442d] text-white border-[#1d442d] shadow-xs'
                                  : 'bg-[#f8fbf9] text-gray-700 border-emerald-200/80 hover:bg-emerald-50'
                              )}
                            >
                              {typeOpt}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {amcType === 'ADMCC' && (
                      <FormField
                        control={form.control}
                        name="mccId"
                        render={({ field }) => (
                          <FormItem className="col-span-12 sm:col-span-4 space-y-1">
                            <FormLabel className="text-xs font-semibold text-gray-700">
                              Entity / MCC ID
                            </FormLabel>
                            <FormControl>
                              <div className="relative">
                                <ShieldCheck className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
                                <Input
                                  placeholder="e.g. MCC-12345"
                                  className="pl-9 h-9 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80 font-mono"
                                  {...field}
                                />
                              </div>
                            </FormControl>
                            <FormMessage className="text-[11px]" />
                          </FormItem>
                        )}
                      />
                    )}

                    <div className={cn('space-y-1', amcType === 'ADMCC' ? 'col-span-12 sm:col-span-3' : 'col-span-12 sm:col-span-5')}>
                      <Label className="text-xs font-semibold text-gray-700">Account Status</Label>
                      <div className="flex items-center gap-2">
                        {(['Open', 'Closed'] as const).map((st) => {
                          const active = (status || 'Open') === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() => form.setValue('status', st)}
                              className={cn(
                                'flex-1 h-9 rounded-xl text-xs font-bold border transition-colors',
                                active
                                  ? st === 'Open'
                                    ? 'bg-[#1d442d] text-white border-[#1d442d] shadow-xs'
                                    : 'bg-red-600 text-white border-red-600 shadow-xs'
                                  : 'bg-[#f8fbf9] text-gray-700 border-emerald-200/80 hover:bg-emerald-50'
                              )}
                            >
                              {st}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sticky Bottom Footer */}
              <div className="flex items-center justify-end gap-3 px-5 py-3.5 border-t border-gray-100 sticky bottom-0 bg-white rounded-b-2xl">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={isSaving}
                  className="rounded-xl px-6 h-10 border-gray-200 text-gray-700 font-bold text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-xl px-6 h-10 bg-[#1d442d] hover:bg-[#163623] text-white font-bold text-xs shadow-sm"
                >
                  {isSaving && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                  {isEditing ? 'Save Changes' : 'Add Client'}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Add New Company mini-dialog */}
      <Dialog open={showAddCompanyDialog} onOpenChange={setShowAddCompanyDialog}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">Add New Company Name</DialogTitle>
            <DialogDescription className="text-xs">
              Enter the company name to assign to this client.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={newCompanyName}
            onChange={(e) => setNewCompanyName(e.target.value)}
            placeholder="e.g. Infratech Network LLC"
            className="h-9 text-xs rounded-xl"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddNewCompany();
              }
            }}
          />
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setShowAddCompanyDialog(false)} className="rounded-xl text-xs">
              Cancel
            </Button>
            <Button size="sm" onClick={handleAddNewCompany} className="rounded-xl text-xs bg-[#1d442d] hover:bg-[#163623] text-white">
              Use Company
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rename Company mini-dialog */}
      <Dialog open={Boolean(companyToEdit)} onOpenChange={(o) => !o && setCompanyToEdit(null)}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">Rename Company</DialogTitle>
            <DialogDescription className="text-xs">
              Updates the company name for all clients currently assigned to &ldquo;{companyToEdit?.oldName}&rdquo;.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={companyToEdit?.newName || ''}
            onChange={(e) =>
              setCompanyToEdit((prev) => (prev ? { ...prev, newName: e.target.value } : null))
            }
            className="h-9 text-xs rounded-xl"
          />
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setCompanyToEdit(null)} className="rounded-xl text-xs">
              Cancel
            </Button>
            <Button size="sm" onClick={handleUpdateCompanyName} className="rounded-xl text-xs bg-[#1d442d] hover:bg-[#163623] text-white">
              Rename
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Optional Empty Fields Confirmation */}
      <AlertDialog open={showWarning} onOpenChange={setShowWarning}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Incomplete Optional Details</AlertDialogTitle>
            <AlertDialogDescription>
              Some optional contact or location fields are empty. Do you want to save this client anyway?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Go Back</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                setShowWarning(false);
                if (pendingData) {
                  await proceedWithSubmit(pendingData);
                  setPendingData(null);
                }
              }}
              className="rounded-xl bg-[#1d442d] hover:bg-[#163623] text-white"
            >
              Save Anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
