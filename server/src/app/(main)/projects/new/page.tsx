'use client';

import { useState, useMemo, useEffect } from 'react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase, useAuth } from '@/firebase';
import { collection } from 'firebase/firestore';
import { 
  PlusCircle, 
  Check, 
  ChevronsUpDown, 
  ArrowLeft, 
  Loader2,
  FolderKanban,
  Layers,
  Building2,
  Calendar,
  MapPin,
  FileText,
  Network
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { MultiSelect, type OptionType } from '@/components/ui/multi-select';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { usePermissionMatrix } from '@/hooks/use-permission-matrix';
import type { Client, Project, SiteDetail } from '@/lib/types';
import AddClientDialog from '@/components/clients/add-client-dialog';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';

const projectSchema = z.object({
  name: z.string().min(2, { message: 'Project name must be at least 2 characters.' }),
  category: z.string().min(2, { message: 'Category must be at least 2 characters.' }),
  startDate: z.string().optional(),
  deadlineDate: z.string().optional(),
  poNumber: z.string().optional(),
  description: z.string().optional().or(z.literal('')),
  clientId: z.string().min(1, { message: 'Please select a client.' }),
  allowMultipleSites: z.boolean().default(false),
  siteIds: z.array(z.string()).default([]),
});

export default function NewProjectPage() {
  const { addProject } = useProjects();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const { hasAccess, isLoading: isPermissionsLoading } = usePermissionMatrix();
  const canCreateProject = hasAccess('projects_create');
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);

  const projectsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'projects') : null), [firestore]);
  const { data: existingProjects } = useCollection<Project>(projectsCollection);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const sitesCollection = useMemoFirebase(() => {
      if (!firestore) return null;
      return collection(firestore, 'siteDetails');
  }, [firestore]);
  const { data: allSites, isLoading: isSitesLoading } = useCollection<SiteDetail>(sitesCollection);

  const form = useForm<z.infer<typeof projectSchema>>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      name: '',
      category: '',
      startDate: new Date().toISOString().split('T')[0],
      deadlineDate: '',
      poNumber: '',
      description: '',
      clientId: '',
      allowMultipleSites: false,
      siteIds: [],
    },
  });

  useLeavePrompt(form.formState.isDirty);

  const selectedClientId = form.watch('clientId');
  const allowMultipleSites = form.watch('allowMultipleSites');
  const selectedClient = useMemo(() => clients?.find(c => c.id === selectedClientId), [clients, selectedClientId]);

  // Handle mode switch: ensure only one site if switched to single
  useEffect(() => {
    const currentIds = form.getValues('siteIds') || [];
    if (!allowMultipleSites && currentIds.length > 1) {
      form.setValue('siteIds', [currentIds[0]], { shouldDirty: true });
    }
  }, [allowMultipleSites, form]);

  const siteOptions: OptionType[] = useMemo(() => {
      if (!allSites || !selectedClientId) return [];
      return allSites
          .filter(s => s.clientId === selectedClientId)
          .map(s => ({
              value: s.id,
              label: s.name,
          }));
  }, [allSites, selectedClientId]);

  useEffect(() => {
    if (!isAuthLoading && !isPermissionsLoading && profile && !canCreateProject) {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'You do not have permission to create new projects.',
      });
      router.back();
    }
  }, [profile, isAuthLoading, isPermissionsLoading, canCreateProject, router, toast]);

  async function onSubmit(values: z.infer<typeof projectSchema>) {
    const isDuplicate = existingProjects?.some(
      (p) => p.name.toLowerCase() === values.name.toLowerCase()
    );

    if (isDuplicate) {
      toast({
        variant: 'destructive',
        title: 'Duplicate Project',
        description: `A project with the name "${values.name}" already exists.`,
      });
      return;
    }

    if (!selectedClient) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Invalid client selected.',
      });
      return;
    }


    const initialProjectSites = (values.allowMultipleSites && values.siteIds && values.siteIds.length > 0)
      ? values.siteIds.map(sid => {
          const matchedSite = allSites?.find(s => s.id === sid);
          return {
            id: sid,
            name: matchedSite?.name || 'Site',
            description: matchedSite?.address || '',
            workScopes: [],
            groupWorkLogs: [],
          };
        })
      : [];

    addProject({
      ...values,
      projectSites: initialProjectSites,
      clientName: selectedClient.name,
    });

    toast({
      title: 'Project Created',
      description: `"${values.name}" has been successfully initiated.`,
    });
    form.reset();
    router.back();
  }

  const isLoading = isAuthLoading || isPermissionsLoading || isClientsLoading || isSitesLoading;

  if (isLoading || (profile && !canCreateProject)) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
          <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-64 mt-1.5" />
          </CardHeader>
          <CardContent className="space-y-5 p-6">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Initiate New Project"
        subtitle="Enter primary project specifications, client assignment, and scope details."
        icon={<FolderKanban className="h-5 w-5" />}
        actions={
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.back()}
            className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Button>
        }
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          {/* Card 1: Primary Information */}
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
                  <FolderKanban className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold text-gray-900">Project Identity & Classification</CardTitle>
                  <CardDescription className="text-xs text-gray-500">Primary project credentials and client assignment.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-foreground/90">Project Name <span className="text-destructive">*</span></FormLabel>
                      <FormControl>
                        <div className="relative">
                          <FolderKanban className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input placeholder="e.g. CCTV Implementation Phase 1" className="pl-9 rounded-xl h-10" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-foreground/90">Category <span className="text-destructive">*</span></FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Layers className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input placeholder="e.g. Installation, Upgrade, Maintenance" className="pl-9 rounded-xl h-10" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="clientId"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel className="text-xs font-semibold text-foreground/90">Client Assignment <span className="text-destructive">*</span></FormLabel>
                    <div className="flex items-center gap-2">
                      <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                        <PopoverTrigger asChild>
                          <FormControl>
                            <Button
                              variant="outline"
                              role="combobox"
                              className={cn("w-full justify-between h-10 rounded-xl px-3 font-normal", !field.value && "text-muted-foreground")}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
                                <span className="truncate">
                                  {field.value
                                    ? clients?.find((client) => client.id === field.value)?.name
                                    : "Select a client"}
                                </span>
                              </div>
                              <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                          </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
                          <Command>
                            <CommandInput placeholder="Search client..." />
                            <CommandList>
                              <CommandEmpty>No client found.</CommandEmpty>
                              <CommandGroup>
                                {clients?.map((client) => (
                                  <CommandItem
                                    key={client.id}
                                    value={client.name}
                                    onSelect={() => {
                                      form.setValue("clientId", client.id === field.value ? "" : client.id, { shouldDirty: true });
                                      setOpenClientPopover(false);
                                    }}
                                  >
                                    <Check
                                      className={cn(
                                        "mr-2 h-4 w-4 text-primary",
                                        field.value === client.id ? "opacity-100" : "opacity-0"
                                      )}
                                    />
                                    {client.name}
                                  </CommandItem>
                                ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                      <Button 
                        variant="outline" 
                        size="icon" 
                        onClick={() => setShowAddClientDialog(true)} 
                        type="button" 
                        className="h-10 w-10 rounded-xl shrink-0"
                        title="Add new client"
                      >
                        <PlusCircle className="h-4 w-4" />
                      </Button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <FormField
                  control={form.control}
                  name="startDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-foreground/90">Start Date</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Calendar className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input type="date" className="pl-9 rounded-xl h-10" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="deadlineDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-foreground/90">Deadline Date</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Calendar className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input type="date" className="pl-9 rounded-xl h-10" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="poNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold text-foreground/90">PO Number</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <FileText className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                          <Input placeholder="e.g. PO-2026-0891" className="pl-9 rounded-xl h-10" {...field} />
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Architecture & Site Inventory */}
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                  <Network className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold text-gray-900">Architecture & Site Inventory</CardTitle>
                  <CardDescription className="text-xs text-gray-500">Configure site allocation and multi-site partitioning behavior.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              <FormField
                control={form.control}
                name="allowMultipleSites"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-xl border border-border/70 p-4 bg-muted/20">
                    <div className="space-y-0.5">
                      <FormLabel className="text-sm font-semibold">Multiple Site</FormLabel>
                      <FormDescription className="text-xs text-muted-foreground">
                        Enable this if the project spans multiple distinct sites or phases with individual tasks.
                      </FormDescription>
                    </div>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />

              {selectedClientId ? (
                <FormField
                  control={form.control}
                  name="siteIds"
                  render={({ field }) => (
                    <FormItem className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <FormLabel className="text-xs font-semibold text-foreground/90">
                          {allowMultipleSites ? "Associate Site Inventory (Multiple)" : "Primary Site Location"}
                          {field.value && field.value.length > 0 && (
                            <Badge variant="secondary" className="ml-2 h-5 text-[10px]">
                              {field.value.length} selected
                            </Badge>
                          )}
                          <span className="text-muted-foreground font-normal ml-1">(Optional)</span>
                        </FormLabel>
                      </div>
                      <FormControl>
                        {allowMultipleSites ? (
                          <MultiSelect
                            options={siteOptions}
                            selected={field.value || []}
                            onChange={field.onChange}
                            placeholder={siteOptions.length === 0 ? "No sites found for this client" : "Link multiple sites to this project..."}
                            className="w-full rounded-xl"
                          />
                        ) : (
                          <Select
                            value={field.value?.[0] || '__none__'}
                            onValueChange={(val) => {
                              if (val === '__none__') {
                                field.onChange([]);
                              } else {
                                field.onChange([val]);
                              }
                            }}
                          >
                            <SelectTrigger className="w-full h-10 rounded-xl">
                              <SelectValue placeholder={siteOptions.length === 0 ? "No sites found for this client" : "Select primary site"} />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                              <SelectItem value="__none__">None (No site assigned)</SelectItem>
                              {siteOptions.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </FormControl>
                      <FormDescription className="text-xs text-muted-foreground">
                        {allowMultipleSites
                          ? "Link multiple physical locations to this project. Each site can have individual work scopes and progress."
                          : "Link this project to a single primary location."}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : (
                <div className="p-3 rounded-xl bg-muted/40 border border-dashed border-border text-xs text-muted-foreground text-center">
                  Select a client above to view and assign sites.
                </div>
              )}
            </CardContent>
          </Card>

          {/* Card 3: Scope Description */}
          <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
            <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold text-gray-900">Description & Objectives</CardTitle>
                  <CardDescription className="text-xs text-gray-500">Provide technical details and project objectives.</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-semibold text-foreground/90">Project Description <span className="text-muted-foreground font-normal">(Optional)</span></FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Provide a high-level overview of the project objectives..."
                        className="rounded-xl min-h-[120px] resize-y"
                        {...field}
                        rows={5}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </CardContent>

            {/* Footer Action Buttons */}
            <CardFooter className="bg-[#fafcfb] border-t border-gray-100 py-3.5 px-4 sm:px-5 flex items-center justify-between">
              <Button 
                type="button" 
                variant="ghost" 
                onClick={() => router.back()} 
                className="rounded-xl text-xs font-semibold text-gray-600 hover:text-gray-900"
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                disabled={form.formState.isSubmitting}
                className="rounded-xl px-6 h-10 text-xs font-bold bg-[#52ab76] hover:bg-[#439663] text-white shadow-sm transition-all"
              >
                {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {form.formState.isSubmitting ? 'Saving Progress...' : 'Create Project'}
              </Button>
            </CardFooter>
          </Card>
        </form>
      </Form>

      <AddClientDialog 
        open={showAddClientDialog} 
        onOpenChange={setShowAddClientDialog}
      />
    </div>
  );
}
