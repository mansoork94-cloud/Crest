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
import { PlusCircle, ArrowLeft, Check, ChevronsUpDown, Loader2, Info } from 'lucide-react';
import AddClientDialog from '@/components/clients/add-client-dialog';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { useParams, useRouter } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Badge } from '@/components/ui/badge';
import { MultiSelect, type OptionType } from '@/components/ui/multi-select';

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
  const [siteIds, setSiteIds] = useState<string[]>([]);
  const [allowMultipleSites, setAllowMultipleSites] = useState(false);
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);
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

  const sitesCollection = useMemoFirebase(() => {
      if (!firestore) return null;
      return collection(firestore, 'siteDetails');
  }, [firestore]);
  const { data: allSites, isLoading: isSitesLoading } = useCollection<SiteDetail>(sitesCollection);

  const isLoading = isProjectLoading || isClientsLoading || isSitesLoading;

  useEffect(() => {
    if (project) {
      setName(project.name);
      setDescription(project.description);
      setCategory(project.category);
      setStartDate(project.startDate || '');
      setSelectedClientId(project.clientId);
      setAllowMultipleSites(!!project.allowMultipleSites);
      setSiteIds(project.siteIds || []);
    }
  }, [project]);

  const siteOptions: OptionType[] = useMemo(() => {
      if (!allSites || !selectedClientId) return [];
      return allSites
          .filter(s => s.clientId === selectedClientId)
          .map(s => ({
              value: s.id,
              label: s.name,
          }));
  }, [allSites, selectedClientId]);

  const isDirty = useMemo(() => {
    if (!project) return false;
    
    const initialSiteIds = project.siteIds || [];
    const siteIdsChanged = siteIds.length !== initialSiteIds.length || siteIds.some(id => !initialSiteIds.includes(id));

    return (
        name !== project.name ||
        description !== project.description ||
        category !== project.category ||
        startDate !== (project.startDate || '') ||
        selectedClientId !== project.clientId ||
        allowMultipleSites !== !!project.allowMultipleSites ||
        siteIdsChanged
    );
  }, [name, description, category, startDate, selectedClientId, allowMultipleSites, siteIds, project]);

  useLeavePrompt(isDirty);

  const hasSites = useMemo(() => {
    return project?.projectSites && project.projectSites.length > 0;
  }, [project]);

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
        allowMultipleSites,
        siteIds,
      });

      toast({
        title: 'Project Updated',
        description: 'The project details have been saved.',
      });
      setIsSaving(false);
      router.push(`/projects/${projectId}`);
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
        <Link href={`/projects/${projectId}`}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Project Dashboard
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

              {selectedClientId && (
                  <div className="grid gap-2">
                      <Label>Associate Site Inventory (Optional)</Label>
                      <MultiSelect
                          options={siteOptions}
                          selected={siteIds}
                          onChange={setSiteIds}
                          placeholder="Link existing sites to this project..."
                          className="w-full"
                      />
                      <p className="text-[10px] text-muted-foreground uppercase font-black tracking-widest mt-1">Linking sites allows for precise daily staffing deployment.</p>
                  </div>
              )}

              <div className="p-4 border rounded-lg bg-muted/20">
                <div className="flex flex-row items-center justify-between rounded-lg border p-4 bg-background shadow-sm">
                    <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                            <Label className="text-base font-bold" htmlFor="multiple-sites-switch">Partition by Site</Label>
                            {hasSites && <Badge variant="outline" className="text-[8px] h-4 uppercase bg-muted/30">Locked</Badge>}
                        </div>
                        <p className="text-sm text-muted-foreground">
                            Allow this project to be partitioned into multiple sub-sites, each with its own work scopes.
                        </p>
                        {hasSites && (
                            <p className="text-[10px] text-destructive font-bold flex items-center gap-1 mt-1">
                                <Info className="h-3 w-3" /> Cannot disable: this project already contains sub-sites.
                            </p>
                        )}
                    </div>
                    <Switch
                        id="multiple-sites-switch"
                        checked={allowMultipleSites}
                        onCheckedChange={setAllowMultipleSites}
                        disabled={hasSites}
                    />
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
    </>
  );
}
