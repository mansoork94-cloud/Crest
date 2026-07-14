'use client';

import { useState, useMemo, useEffect } from 'react';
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
import { PlusCircle, Check, ChevronsUpDown, ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import type { Client, Project, SiteDetail } from '@/lib/types';
import AddClientDialog from '@/components/clients/add-client-dialog';
import AddSiteDialog from '@/components/site-details/add-site-dialog';
import { MultiSelect, type OptionType } from '@/components/ui/multi-select';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';

const projectSchema = z.object({
  name: z.string().min(2, { message: 'Project name must be at least 2 characters.' }),
  category: z.string().min(2, { message: 'Category must be at least 2 characters.' }),
  startDate: z.string().optional(),
  description: z.string().min(10, { message: 'Description must be at least 10 characters.' }),
  clientId: z.string().min(1, { message: 'Please select a client.' }),
  allowMultipleSites: z.boolean().default(false),
  siteIds: z.array(z.string()).optional(),
});

export default function NewProjectPage() {
  const { addProject } = useProjects();
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);
  const [showAddSiteDialog, setShowAddSiteDialog] = useState(false);

  const projectsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'projects') : null), [firestore]);
  const { data: existingProjects } = useCollection<Project>(projectsCollection);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const siteDetailsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'siteDetails') : null), [firestore]);
  const { data: allSites, isLoading: isSitesLoading } = useCollection<SiteDetail>(siteDetailsCollection);

  const form = useForm<z.infer<typeof projectSchema>>({
    resolver: zodResolver(projectSchema),
    defaultValues: {
      name: '',
      category: '',
      startDate: new Date().toISOString().split('T')[0],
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

  const availableSites = useMemo(() => {
      if (!selectedClientId || !allSites) return [];
      return allSites.filter(s => s.clientId === selectedClientId);
  }, [allSites, selectedClientId]);

  const siteOptions: OptionType[] = useMemo(() => {
      return availableSites.map(s => ({
          value: s.id,
          label: s.name,
      }));
  }, [availableSites]);

  useEffect(() => {
    if (!isAuthLoading && profile?.role !== 'admin') {
      toast({
        variant: 'destructive',
        title: 'Permission Denied',
        description: 'Only administrators can create new projects.',
      });
      router.push('/projects');
    }
  }, [profile, isAuthLoading, router, toast]);

  useEffect(() => {
      const currentIds = form.getValues('siteIds') || [];
      if (!allowMultipleSites && currentIds.length > 1) {
          form.setValue('siteIds', [currentIds[0]], { shouldDirty: true });
      }
  }, [allowMultipleSites, form]);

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

    await new Promise(resolve => setTimeout(resolve, 800));

    addProject({
      ...values,
      clientName: selectedClient.name,
    });

    toast({
      title: 'Project Created',
      description: `"${values.name}" has been successfully initiated.`,
    });
    form.reset();
    router.push('/projects');
  }

  const handleSiteAdded = (newSiteId: string) => {
    const currentSiteIds = form.getValues('siteIds') || [];
    if (allowMultipleSites) {
      form.setValue('siteIds', [...currentSiteIds, newSiteId], { shouldDirty: true });
    } else {
      form.setValue('siteIds', [newSiteId], { shouldDirty: true });
    }
  };

  const isLoading = isAuthLoading || isClientsLoading || isSitesLoading;

  if (isLoading || profile?.role !== 'admin') {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48" />
        <Card>
          <CardHeader>
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-64 mt-2" />
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-32 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <Button variant="ghost" asChild className="mb-6">
        <Link href="/projects">
          <ArrowLeft />
          Back to Projects
        </Link>
      </Button>

      <Card>
        <CardHeader>
          <CardTitle className="font-headline text-2xl">Initiate New Project</CardTitle>
          <CardDescription>
            Enter the primary details to start a new project.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6 pt-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Project Name</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. CCTV Implementation Phase 1" {...field} />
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
                      <FormLabel>Category</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Installation, Upgrade, Maintenance" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="clientId"
                  render={({ field }) => (
                    <FormItem className="flex flex-col">
                      <FormLabel>Client</FormLabel>
                      <div className="flex items-center gap-2">
                        <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                          <PopoverTrigger asChild>
                            <FormControl>
                              <Button
                                variant="outline"
                                role="combobox"
                                aria-expanded={openClientPopover}
                                className={cn("w-full justify-between h-10 px-3 font-normal", !field.value && "text-muted-foreground")}
                              >
                                {field.value
                                  ? clients?.find((client) => client.id === field.value)?.name
                                  : "Select a client"}
                                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                              </Button>
                            </FormControl>
                          </PopoverTrigger>
                          <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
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
                                        form.setValue("siteIds", [], { shouldDirty: true });
                                        setOpenClientPopover(false);
                                      }}
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-4 w-4",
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
                        <Button variant="outline" size="icon" onClick={() => setShowAddClientDialog(true)} type="button" className="h-10 w-10 shrink-0">
                          <PlusCircle className="h-4 w-4" />
                        </Button>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="startDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Start Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="p-4 border rounded-lg bg-muted/20 space-y-6">
                <FormField
                    control={form.control}
                    name="allowMultipleSites"
                    render={({ field }) => (
                    <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4 bg-background shadow-sm">
                        <div className="space-y-0.5">
                            <FormLabel className="text-base font-bold">Enable Multiple Sites</FormLabel>
                            <FormDescription>
                                Allow this project to be linked to more than one physical location.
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

                <FormField
                    control={form.control}
                    name="siteIds"
                    render={({ field }) => (
                    <FormItem className="flex flex-col">
                        <FormLabel>Project Sites {field.value && field.value.length > 0 && <Badge variant="secondary" className="ml-2 h-5">{field.value.length}</Badge>}</FormLabel>
                        <div className="flex items-center gap-2">
                            <FormControl>
                                {allowMultipleSites ? (
                                    <MultiSelect
                                        options={siteOptions}
                                        selected={field.value || []}
                                        onChange={field.onChange}
                                        placeholder={!selectedClientId ? "Select a client first" : "Select one or more sites"}
                                        disabled={!selectedClientId}
                                        className="w-full"
                                        badgeClassName="bg-primary/10 text-primary border-primary/20 font-bold"
                                    />
                                ) : (
                                    <Select 
                                        onValueChange={(val) => field.onChange([val])} 
                                        value={field.value?.[0] || ''}
                                        disabled={!selectedClientId}
                                    >
                                        <SelectTrigger className="h-10">
                                            <SelectValue placeholder={!selectedClientId ? "Select a client first" : "Select the primary site"} />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {siteOptions.map(opt => (
                                                <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                )}
                            </FormControl>
                            <Button 
                                variant="outline" 
                                size="icon" 
                                type="button" 
                                className="h-10 w-10 shrink-0"
                                onClick={() => setShowAddSiteDialog(true)}
                                disabled={!selectedClientId}
                            >
                                <PlusCircle className="h-4 w-4" />
                            </Button>
                        </div>
                        <FormDescription>
                            {allowMultipleSites 
                                ? "Link multiple physical locations to this project." 
                                : "Link this project to a single primary location."}
                        </FormDescription>
                        <FormMessage />
                    </FormItem>
                    )}
                />
              </div>

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Provide a high-level overview of the project objectives..."
                        {...field}
                        rows={5}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="flex justify-end pt-4">
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {form.formState.isSubmitting ? 'Saving Progress...' : 'Create Project'}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
      <AddClientDialog 
        open={showAddClientDialog} 
        onOpenChange={setOpenClientPopover}
      />
      <AddSiteDialog
        open={showAddSiteDialog}
        onOpenChange={setShowAddSiteDialog}
        clientId={selectedClientId}
        clientName={selectedClient?.name || ''}
        onSiteAdded={handleSiteAdded}
      />
    </div>
  );
}
