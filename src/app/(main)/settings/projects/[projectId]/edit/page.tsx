'use client';

import { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Project, Client, SiteDetail } from '@/lib/types';
import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase, useDoc } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { PlusCircle, ArrowLeft, Check, ChevronsUpDown, Loader2, X, MapPin } from 'lucide-react';
import AddClientDialog from '@/components/clients/add-client-dialog';
import AddSiteDialog from '@/components/site-details/add-site-dialog';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useParams, useRouter } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { MultiSelect, type OptionType } from '@/components/ui/multi-select';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';

export default function EditProjectPage() {
  const { projects, updateProject } = useProjects();
  const firestore = useFirestore();
  const { toast } = useToast();
  const router = useRouter();
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [startDate, setStartDate] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [selectedSiteIds, setSelectedSiteIds] = useState<string[]>([]);
  const [allowMultipleSites, setAllowMultipleSites] = useState(false);
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);
  const [showAddSiteDialog, setShowAddSiteDialog] = useState(false);
  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  const projectRef = useMemoFirebase(() => {
      if (!firestore || !projectId) return null;
      return doc(firestore, 'projects', projectId);
  }, [firestore, projectId]);
  const { data: project, isLoading: isProjectLoading } = useDoc<Project>(projectRef);
  
  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const siteDetailsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'siteDetails') : null), [firestore]);
  const { data: allSites, isLoading: isSitesLoading } = useCollection<SiteDetail>(siteDetailsCollection);

  const isLoading = isProjectLoading || isClientsLoading || isSitesLoading;

  useEffect(() => {
    if (project) {
      setName(project.name);
      setDescription(project.description);
      setCategory(project.category);
      setStartDate(project.startDate || '');
      setSelectedClientId(project.clientId);
      setSelectedSiteIds(project.siteIds || []);
      setAllowMultipleSites(!!project.allowMultipleSites);
    }
  }, [project]);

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

  const isDirty = useMemo(() => {
    if (!project) return false;
    const siteIdsChanged = (selectedSiteIds || []).length !== (project.siteIds || []).length || selectedSiteIds.some(id => !project.siteIds?.includes(id));
    return (
        name !== project.name ||
        description !== project.description ||
        category !== project.category ||
        startDate !== (project.startDate || '') ||
        selectedClientId !== project.clientId ||
        allowMultipleSites !== !!project.allowMultipleSites ||
        siteIdsChanged
    );
  }, [name, description, category, startDate, selectedClientId, selectedSiteIds, allowMultipleSites, project]);

  useLeavePrompt(isDirty);

  const handleToggleMultipleSites = (checked: boolean) => {
      setAllowMultipleSites(checked);
      if (!checked && selectedSiteIds.length > 1) {
          setSelectedSiteIds([selectedSiteIds[0]]);
      }
  };

  const handleSaveChanges = async () => {
    if (name && selectedClientId && category && project) {
      const selectedClientObj = clients?.find(c => c.id === selectedClientId);
      if (!selectedClientObj) return;

      setIsSaving(true);
      await new Promise(resolve => setTimeout(resolve, 800));

      updateProject({ 
        ...project, 
        name, 
        description, 
        category,
        startDate,
        clientId: selectedClientObj.id,
        clientName: selectedClientObj.name,
        siteIds: selectedSiteIds,
        allowMultipleSites,
      });

      toast({
        title: 'Project Updated',
        description: 'The project details have been saved.',
      });
      setIsSaving(false);
      router.push('/settings/projects');
    }
  };

  const handleSiteAdded = (newSiteId: string) => {
    if (allowMultipleSites) {
      setSelectedSiteIds(prev => [...prev, newSiteId]);
    } else {
      setSelectedSiteIds([newSiteId]);
    }
  };
  
  if (isLoading) {
      return <Skeleton className="h-full w-full" />
  }

  if (!project) {
      return <div>Project not found</div>
  }

  return (
    <>
      <Button variant="ghost" asChild className="mb-6">
        <Link href="/settings/projects">
          <ArrowLeft />
          Back to Projects
        </Link>
      </Button>
      <Card>
        <CardHeader>
          <CardTitle className="font-headline text-2xl">Edit Project</CardTitle>
          <CardDescription>Update details for {project.name}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 py-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="grid gap-2">
                    <Label htmlFor="project-name-edit">Project Name</Label>
                    <Input id="project-name-edit" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Marketing Campaign" />
                </div>
                <div className="grid gap-2">
                    <Label htmlFor="project-category-edit">Project Category</Label>
                    <Input id="project-category-edit" value={category} onChange={e => setCategory(e.target.value)} placeholder="e.g. Web Development" />
                </div>
            </div>
             <div className="grid gap-2">
                <Label htmlFor="project-start-date-edit">Start Date</Label>
                <Input id="project-start-date-edit" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="project-description-edit">Description</Label>
              <Textarea id="project-description-edit" placeholder="Describe your project..." value={description} onChange={e => setDescription(e.target.value)} />
            </div>
              <div className="grid gap-2">
                <Label htmlFor="client-select-edit">Select Client</Label>
                <div className="flex items-center gap-2">
                  <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={openClientPopover}
                        className={cn("flex-1 justify-between", !selectedClientId && "text-muted-foreground")}
                        disabled={isClientsLoading}
                      >
                        {selectedClientId
                          ? clients?.find((client) => client.id === selectedClientId)?.name
                          : isClientsLoading ? "Loading clients..." : "Select a client"}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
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
                                  setSelectedClientId(client.id === selectedClientId ? "" : client.id);
                                  setSelectedSiteIds([]);
                                  setOpenClientPopover(false);
                                }}
                              >
                                <Check
                                  className={cn(
                                    "mr-2 h-4 w-4",
                                    selectedClientId === client.id ? "opacity-100" : "opacity-0"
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
                  <Button variant="outline" size="icon" onClick={() => setShowAddClientDialog(true)}>
                    <PlusCircle className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="p-4 border rounded-lg bg-muted/20 space-y-6">
                <div className="flex flex-row items-center justify-between rounded-lg border p-4 bg-background shadow-sm">
                    <div className="space-y-0.5">
                        <Label className="text-base font-bold" htmlFor="multiple-sites-switch">Enable Multiple Sites</Label>
                        <p className="text-sm text-muted-foreground">
                            Allow this project to be linked to more than one physical location.
                        </p>
                    </div>
                    <Switch
                        id="multiple-sites-switch"
                        checked={allowMultipleSites}
                        onCheckedChange={handleToggleMultipleSites}
                    />
                </div>

                <div className="grid gap-2">
                    <Label>Project Sites {selectedSiteIds.length > 0 && <Badge variant="secondary" className="ml-2 h-5">{selectedSiteIds.length}</Badge>}</Label>
                    <div className="flex items-center gap-2">
                        <div className="flex-1">
                            {allowMultipleSites ? (
                                <MultiSelect
                                    options={siteOptions}
                                    selected={selectedSiteIds}
                                    onChange={setSelectedSiteIds}
                                    placeholder={!selectedClientId ? "Select a client first" : "Link sites to this project"}
                                    disabled={!selectedClientId}
                                    className="w-full"
                                    badgeClassName="bg-primary/10 text-primary border-primary/20 font-bold"
                                />
                            ) : (
                                <Select 
                                    onValueChange={(val) => setSelectedSiteIds([val])} 
                                    value={selectedSiteIds[0] || ''}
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
                        </div>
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
                </div>
              </div>
          </div>
          <div className="flex justify-end pt-4">
            <Button onClick={handleSaveChanges} disabled={!name || !selectedClientId || !category || isSaving}>
                {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {isSaving ? 'Saving Progress...' : 'Save Changes'}
            </Button>
          </div>
        </CardContent>
      </Card>
        <AddClientDialog 
          open={showAddClientDialog} 
          onOpenChange={setShowAddClientDialog}
        />
        <AddSiteDialog
          open={showAddSiteDialog}
          onOpenChange={setShowAddSiteDialog}
          clientId={selectedClientId}
          clientName={selectedClient?.name || ''}
          onSiteAdded={handleSiteAdded}
        />
    </>
  );
}
