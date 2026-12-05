'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';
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
import { PlusCircle, ArrowLeft, Check, ChevronsUpDown, Loader2, Info, FolderKanban, Save } from 'lucide-react';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const tryParse = (val: any) => {
  try {
    return typeof val === 'string' ? JSON.parse(val) : val;
  } catch {
    return [];
  }
};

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
  const [deadlineDate, setDeadlineDate] = useState('');
  const [poNumber, setPoNumber] = useState('');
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
      setDeadlineDate(project.deadlineDate || '');
      setPoNumber(project.poNumber || '');
      setSelectedClientId(project.clientId);
      setAllowMultipleSites(!!project.allowMultipleSites);
      setSiteIds(project.siteIds || []);
    }
  }, [project]);

  const handleToggleMultipleSites = (checked: boolean) => {
    if (hasSites && !checked) {
      toast({
        variant: 'destructive',
        title: 'Action blocked',
        description: 'Cannot disable multiple sites while sub-sites exist. Delete all sub-sites first.',
      });
      return;
    }
    setAllowMultipleSites(checked);
    if (!checked && siteIds.length > 1) {
      setSiteIds([siteIds[0]]);
    }
  };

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
        deadlineDate !== (project.deadlineDate || '') ||
        poNumber !== (project.poNumber || '') ||
        selectedClientId !== project.clientId ||
        allowMultipleSites !== !!project.allowMultipleSites ||
        siteIdsChanged
    );
  }, [name, description, category, startDate, deadlineDate, poNumber, selectedClientId, allowMultipleSites, siteIds, project]);

  useLeavePrompt(isDirty);

  const hasSites = useMemo(() => {
    return project?.projectSites && project.projectSites.length > 0;
  }, [project]);

  const handleSaveChanges = async () => {
    if (name && selectedClientId && category && project) {
      const selectedClientObj = clients?.find(c => c.id === selectedClientId);
      if (!selectedClientObj) return;

      setIsSaving(true);

      const currentMembers = Array.isArray(project.members)
        ? project.members
        : (typeof project.members === 'string' ? (tryParse(project.members) || []) : []);

      const currentMemberUids = Array.isArray(project.memberUids)
        ? project.memberUids
        : (typeof project.memberUids === 'string' ? (tryParse(project.memberUids) || []) : []);

      updateProject({ 
        ...project, 
        name, 
        description, 
        category,
        startDate,
        deadlineDate,
        poNumber,
        clientId: selectedClientObj.id,
        clientName: selectedClientObj.name,
        allowMultipleSites,
        siteIds,
        members: currentMembers,
        memberUids: currentMemberUids,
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
      return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-[420px] w-full rounded-xl" />
        </div>
      );
  }

  if (!project) {
      return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5 text-center">
          <p className="text-sm font-bold text-gray-700">Project not found.</p>
        </div>
      );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Edit Project"
        subtitle={`Update details and site partitioning for ${project.name}`}
        badge={project.category || 'Project'}
        icon={<FolderKanban className="h-5 w-5" />}
        actions={
          <>
            <Button
              variant="outline"
              asChild
              className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 text-white border-white/20 hover:bg-white/20 hover:text-white"
            >
              <Link href={`/projects/${projectId}`}>
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Back to Project Dashboard
              </Link>
            </Button>
            <Button
              onClick={handleSaveChanges}
              disabled={!name || !selectedClientId || !category || isSaving}
              className="rounded-xl h-9 px-4 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs"
            >
              {isSaving ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Save className="mr-1.5 h-3.5 w-3.5" />}
              {isSaving ? 'Saving...' : 'Save Changes'}
            </Button>
          </>
        }
      />

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <CardTitle className="text-base font-bold text-[#2e5b3e]">Project Configuration</CardTitle>
          <CardDescription className="text-xs text-gray-500 mt-0.5">Update schedule, client, and site associations for {project.name}</CardDescription>
        </CardHeader>

        <CardContent className="p-5 sm:p-6 space-y-5">
          <div className="grid gap-5">
            {/* Row 1: Name & Category */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="grid gap-1.5">
                    <Label htmlFor="project-name-edit" className="text-xs font-bold text-gray-800">Project Name</Label>
                    <Input 
                      id="project-name-edit" 
                      value={name} 
                      onChange={e => setName(e.target.value)} 
                      placeholder="e.g. Marketing Campaign" 
                      className="rounded-lg text-xs bg-white h-9 border-gray-200 focus-visible:ring-emerald-500" 
                    />
                </div>
                <div className="grid gap-1.5">
                    <Label htmlFor="project-category-edit" className="text-xs font-bold text-gray-800">Project Category</Label>
                    <Input 
                      id="project-category-edit" 
                      value={category} 
                      onChange={e => setCategory(e.target.value)} 
                      placeholder="e.g. Additional camera" 
                      className="rounded-lg text-xs bg-white h-9 border-gray-200 focus-visible:ring-emerald-500" 
                    />
                </div>
            </div>

            {/* Row 2: Start Date, Deadline Date, PO Number */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="grid gap-1.5">
                  <Label htmlFor="project-start-date-edit" className="text-xs font-bold text-gray-800">Start Date</Label>
                  <Input 
                    id="project-start-date-edit" 
                    type="date" 
                    value={startDate} 
                    onChange={e => setStartDate(e.target.value)} 
                    className="rounded-lg text-xs bg-white h-9 border-gray-200 focus-visible:ring-emerald-500" 
                  />
              </div>
              <div className="grid gap-1.5">
                  <Label htmlFor="project-deadline-date-edit" className="text-xs font-bold text-gray-800">Deadline Date</Label>
                  <Input 
                    id="project-deadline-date-edit" 
                    type="date" 
                    value={deadlineDate} 
                    onChange={e => setDeadlineDate(e.target.value)} 
                    className="rounded-lg text-xs bg-white h-9 border-gray-200 focus-visible:ring-emerald-500" 
                  />
              </div>
              <div className="grid gap-1.5">
                  <Label htmlFor="project-po-number-edit" className="text-xs font-bold text-gray-800">PO Number</Label>
                  <Input 
                    id="project-po-number-edit" 
                    value={poNumber} 
                    onChange={e => setPoNumber(e.target.value)} 
                    placeholder="e.g. PO-2026-0891" 
                    className="rounded-lg text-xs bg-white h-9 border-gray-200 focus-visible:ring-emerald-500" 
                  />
              </div>
            </div>

            {/* Description */}
            <div className="grid gap-1.5">
              <Label htmlFor="project-description-edit" className="text-xs font-bold text-gray-800">Description <span className="text-gray-400 font-normal">(Optional)</span></Label>
              <Textarea 
                id="project-description-edit" 
                placeholder="Describe your project..." 
                value={description} 
                onChange={e => setDescription(e.target.value)} 
                className="rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500 min-h-[90px] resize-y" 
              />
            </div>

            {/* Select Client */}
            <div className="grid gap-1.5">
              <Label htmlFor="client-select-edit" className="text-xs font-bold text-gray-800">Select Client</Label>
              <div className="flex items-center gap-2">
                <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      aria-expanded={openClientPopover}
                      className={cn("flex-1 justify-between h-9 rounded-lg text-xs font-semibold bg-white border-gray-200", !selectedClientId && "text-gray-400")}
                      disabled={isClientsLoading}
                    >
                      {selectedClientId
                        ? clients?.find((client) => client.id === selectedClientId)?.name
                        : isClientsLoading ? "Loading clients..." : "Select a client"}
                      <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[--radix-popover-trigger-width] p-0 rounded-xl">
                    <Command>
                      <CommandInput placeholder="Search client..." className="text-xs" />
                      <CommandList>
                        <CommandEmpty className="text-xs p-2 text-gray-500">No client found.</CommandEmpty>
                        <CommandGroup>
                          {clients?.map((client) => (
                            <CommandItem
                              key={client.id}
                              value={client.name}
                              onSelect={() => {
                                setSelectedClientId(client.id === selectedClientId ? "" : client.id);
                                setOpenClientPopover(false);
                              }}
                              className="text-xs rounded-lg"
                            >
                              <Check
                                className={cn(
                                  "mr-2 h-3.5 w-3.5 text-[#52ab76]",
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
                <Button variant="outline" size="icon" className="h-9 w-9 shrink-0 rounded-lg border-gray-200 hover:bg-emerald-50 hover:text-[#52ab76]" onClick={() => setShowAddClientDialog(true)}>
                  <PlusCircle className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Multiple Site Card */}
            <div className="rounded-xl border border-emerald-100 bg-[#f9fbf9] p-4">
              <div className="flex flex-row items-center justify-between">
                  <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                          <Label className="text-sm font-bold text-gray-900" htmlFor="multiple-sites-switch">Multiple Site</Label>
                          {hasSites && <Badge variant="outline" className="text-[9px] h-4 uppercase bg-gray-100 text-gray-600 border-gray-200">Locked</Badge>}
                      </div>
                      <p className="text-xs text-gray-500">
                          Allow this project to be partitioned into multiple sub-sites, each with its own work scopes.
                      </p>
                      {hasSites && (
                          <p className="text-[10px] text-red-600 font-bold flex items-center gap-1 mt-1">
                              <Info className="h-3 w-3" /> Cannot disable: this project already contains sub-sites.
                          </p>
                      )}
                  </div>
                  <Switch
                      id="multiple-sites-switch"
                      checked={allowMultipleSites}
                      onCheckedChange={handleToggleMultipleSites}
                      disabled={hasSites}
                      className="data-[state=checked]:bg-[#52ab76]"
                  />
              </div>
            </div>

            {selectedClientId ? (
                <div className="grid gap-1.5">
                    <div className="flex items-center justify-between">
                        <Label className="text-xs font-bold text-gray-800">
                            {allowMultipleSites ? "Associate Site Inventory (Multiple)" : "Primary Site Location"}
                            {siteIds.length > 0 && <Badge variant="secondary" className="ml-2 h-4 text-[9px]">{siteIds.length} selected</Badge>}
                            <span className="text-gray-400 font-normal ml-1">(Optional)</span>
                        </Label>
                    </div>
                    {allowMultipleSites ? (
                        <MultiSelect
                            options={siteOptions}
                            selected={siteIds}
                            onChange={setSiteIds}
                            placeholder={siteOptions.length === 0 ? "No sites found for this client" : "Link existing sites to this project..."}
                            className="w-full rounded-lg text-xs"
                        />
                    ) : (
                        <Select 
                            value={siteIds[0] || '__none__'}
                            onValueChange={(val) => {
                                if (val === '__none__') {
                                    setSiteIds([]);
                                } else {
                                    setSiteIds([val]);
                                }
                            }}
                        >
                            <SelectTrigger className="w-full h-9 rounded-lg text-xs bg-white border-gray-200">
                                <SelectValue placeholder={siteOptions.length === 0 ? "No sites found for this client" : "Select primary site"} />
                            </SelectTrigger>
                            <SelectContent className="rounded-xl">
                                <SelectItem value="__none__">None (No site assigned)</SelectItem>
                                {siteOptions.map(opt => (
                                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mt-0.5">
                        {allowMultipleSites ? "LINKING MULTIPLE SITES ALLOWS FOR PRECISE DAILY STAFFING DEPLOYMENT ACROSS LOCATIONS." : "LINKING A PRIMARY SITE ALLOWS FOR STREAMLINED STAFFING AND TASK ASSIGNMENTS."}
                    </p>
                </div>
            ) : null}
          </div>

          <div className="flex justify-end pt-5 border-t border-gray-100 mt-5">
            <Button 
              onClick={handleSaveChanges} 
              disabled={!name || !selectedClientId || !category || isSaving} 
              className="w-full sm:w-auto rounded-lg text-xs font-bold px-6 h-9 bg-[#52ab76] hover:bg-[#439663] text-white shadow-xs transition-colors"
            >
                {isSaving && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
                {isSaving ? 'Saving Progress...' : 'Save Changes'}
            </Button>
          </div>
        </CardContent>
      </Card>
      
      <AddClientDialog 
        open={showAddClientDialog} 
        onOpenChange={setShowAddClientDialog}
      />
    </div>
  );
}
