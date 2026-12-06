'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { collection } from 'firebase/firestore';
import {
  Building2,
  Calendar,
  Check,
  ChevronsUpDown,
  FileText,
  FolderKanban,
  Layers,
  Loader2,
  MapPin,
  Network,
  Plus,
  PlusCircle,
  Search,
  X,
} from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import type { Client, Project, SiteDetail } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { MultiSelect, type OptionType } from '@/components/ui/multi-select';
import AddClientDialog from '@/components/clients/add-client-dialog';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

const QUICK_CATEGORIES = [
  'Installation',
  'Upgrade',
  'Maintenance',
  'CCTV',
  'Networking',
  'Temporary',
];

interface CreateProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateProjectDialog({ open, onOpenChange }: CreateProjectDialogProps) {
  const { addProject, projects: existingProjects } = useProjects();
  const firestore = useFirestore();
  const { toast } = useToast();

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Installation');
  const [clientId, setClientId] = useState('');
  const [startDate, setStartDate] = useState(todayStr);
  const [deadlineDate, setDeadlineDate] = useState('');
  const [poNumber, setPoNumber] = useState('');
  const [allowMultipleSites, setAllowMultipleSites] = useState(false);
  const [siteIds, setSiteIds] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [openClientPopover, setOpenClientPopover] = useState(false);
  const [clientSearch, setClientSearch] = useState('');
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);

  const clientsCollection = useMemoFirebase(
    () => (firestore && open ? collection(firestore, 'clients') : null),
    [firestore, open]
  );
  const { data: clients } = useCollection<Client>(clientsCollection);

  const sitesCollection = useMemoFirebase(
    () => (firestore && open ? collection(firestore, 'siteDetails') : null),
    [firestore, open]
  );
  const { data: allSites } = useCollection<SiteDetail>(sitesCollection);

  const selectedClient = useMemo(
    () => clients?.find((c) => c.id === clientId),
    [clients, clientId]
  );

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    const list = (clients || []).slice().sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    if (!q) return list;
    return list.filter((c) => (c.name || '').toLowerCase().includes(q));
  }, [clients, clientSearch]);

  const siteOptions: OptionType[] = useMemo(() => {
    if (!allSites || !clientId) return [];
    return allSites
      .filter((s) => s.clientId === clientId)
      .map((s) => ({ value: s.id, label: s.name }));
  }, [allSites, clientId]);

  useEffect(() => {
    if (!allowMultipleSites && siteIds.length > 1) {
      setSiteIds([siteIds[0]]);
    }
  }, [allowMultipleSites, siteIds]);

  const resetForm = () => {
    setName('');
    setCategory('Installation');
    setClientId('');
    setStartDate(todayStr);
    setDeadlineDate('');
    setPoNumber('');
    setAllowMultipleSites(false);
    setSiteIds([]);
    setDescription('');
  };

  const canSubmit = name.trim().length >= 2 && category.trim().length >= 2 && Boolean(clientId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      toast({
        variant: 'destructive',
        title: 'Missing Required Fields',
        description: 'Please enter project name, category, and select a client.',
      });
      return;
    }

    const isDuplicate = (existingProjects || []).some(
      (p: Project) => p.name.toLowerCase() === name.trim().toLowerCase()
    );
    if (isDuplicate) {
      toast({
        variant: 'destructive',
        title: 'Duplicate Project',
        description: `A project with the name "${name.trim()}" already exists.`,
      });
      return;
    }

    if (!selectedClient) {
      toast({
        variant: 'destructive',
        title: 'Invalid Client',
        description: 'Please select a valid client.',
      });
      return;
    }

    const projectSites = allowMultipleSites
      ? siteIds.map((id) => {
          const siteObj = allSites?.find((s) => s.id === id);
          return {
            id,
            name: siteObj?.name || 'Unnamed Site',
            description: siteObj?.notes || '',
            workScopes: [],
            groupWorkLogs: [],
          };
        })
      : [];

    setIsSubmitting(true);
    try {
      await addProject({
        name: name.trim(),
        category: category.trim(),
        startDate: startDate || undefined,
        deadlineDate: deadlineDate || undefined,
        poNumber: poNumber.trim() || undefined,
        description: description.trim() || '',
        clientId,
        clientName: selectedClient.name,
        allowMultipleSites,
        siteIds,
        projectSites,
      });

      toast({
        title: 'Project Created',
        description: `"${name.trim()}" has been successfully initiated.`,
      });
      resetForm();
      onOpenChange(false);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Creation Failed',
        description: err?.message || 'Unable to create project.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-xl p-0 overflow-hidden rounded-2xl border-0 shadow-2xl [&>button]:hidden">
          {/* Forest-Green Gradient Header */}
          <div className="bg-gradient-to-r from-[#1d442d] via-[#2b5e40] to-[#52946c] px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center shrink-0 text-white">
                <FolderKanban className="h-5 w-5" />
              </div>
              <DialogHeader className="text-left space-y-0.5 m-0 p-0 pr-0 bg-none">
                <DialogTitle className="text-base font-bold text-white leading-tight">
                  Create Project
                </DialogTitle>
                <DialogDescription className="text-xs text-emerald-100/90 leading-tight">
                  Initiate technical project delivery, client &amp; schedule
                </DialogDescription>
              </DialogHeader>
            </div>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors shrink-0"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="px-5 py-4 space-y-4 max-h-[75vh] overflow-y-auto bg-white">
              {/* PROJECT NAME */}
              <div className="space-y-1.5">
                <Label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Project Name *
                </Label>
                <div className="relative">
                  <FolderKanban className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. CCTV Implementation Phase 1"
                    className="pl-9 h-10 rounded-xl border-emerald-200/80 text-xs font-semibold"
                  />
                </div>
              </div>

              {/* CATEGORY QUICK PILLS + INPUT */}
              <div className="space-y-2">
                <Label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Category *
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_CATEGORIES.map((cat) => {
                    const active = category.toLowerCase() === cat.toLowerCase();
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={cn(
                          'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all',
                          active
                            ? 'bg-[#244e34] text-white border-[#244e34] shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40'
                        )}
                      >
                        <Layers className={cn('h-3 w-3', active ? 'text-white' : 'text-[#244e34]')} />
                        {cat}
                      </button>
                    );
                  })}
                </div>
                <Input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Or type custom category..."
                  className="h-9 rounded-xl border-slate-200 text-xs"
                />
              </div>

              {/* CLIENT ASSIGNMENT (Inline searchable dropdown — works reliably inside Dialog) */}
              <div className="space-y-1.5 relative">
                <Label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Client *
                </Label>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setOpenClientPopover((prev) => !prev)}
                    className={cn(
                      'w-full justify-between h-10 rounded-xl border-emerald-200/80 px-3 text-xs font-semibold bg-white',
                      !clientId && 'text-slate-400 font-normal'
                    )}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <Building2 className="h-4 w-4 text-slate-400 shrink-0" />
                      <span className="truncate">
                        {selectedClient ? selectedClient.name : 'Select a client...'}
                      </span>
                    </div>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => setShowAddClientDialog(true)}
                    className="h-10 w-10 rounded-xl border-emerald-200/80 shrink-0 hover:bg-emerald-50"
                    title="Add new client"
                  >
                    <PlusCircle className="h-4 w-4 text-[#244e34]" />
                  </Button>
                </div>

                {openClientPopover && (
                  <div className="mt-1.5 rounded-xl border border-emerald-200 bg-white shadow-lg overflow-hidden">
                    <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100 bg-slate-50/60">
                      <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <input
                        type="text"
                        value={clientSearch}
                        onChange={(e) => setClientSearch(e.target.value)}
                        placeholder="Search client..."
                        autoFocus
                        className="w-full bg-transparent text-xs text-slate-800 placeholder:text-slate-400 outline-none"
                      />
                      {clientSearch && (
                        <button
                          type="button"
                          onClick={() => setClientSearch('')}
                          className="text-slate-400 hover:text-slate-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="max-h-52 overflow-y-auto divide-y divide-slate-50 p-1">
                      {filteredClients.length === 0 ? (
                        <p className="py-4 text-center text-xs text-slate-400">No client found.</p>
                      ) : (
                        filteredClients.map((client) => {
                          const isSelected = client.id === clientId;
                          return (
                            <button
                              key={client.id}
                              type="button"
                              onClick={() => {
                                setClientId(client.id);
                                setSiteIds([]);
                                setClientSearch('');
                                setOpenClientPopover(false);
                              }}
                              className={cn(
                                'w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs transition-colors',
                                isSelected
                                  ? 'bg-emerald-50 text-[#1d442d] font-bold'
                                  : 'text-slate-700 hover:bg-slate-50 font-medium'
                              )}
                            >
                              <Check
                                className={cn(
                                  'h-3.5 w-3.5 shrink-0 text-[#244e34]',
                                  isSelected ? 'opacity-100' : 'opacity-0'
                                )}
                              />
                              <span className="truncate">{client.name}</span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* DATES & PO NUMBER */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-[#244e34]" /> Start Date
                  </Label>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="h-10 rounded-xl border-emerald-200/80 text-xs font-semibold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-[#244e34]" /> Deadline
                  </Label>
                  <Input
                    type="date"
                    value={deadlineDate}
                    min={startDate || undefined}
                    onChange={(e) => setDeadlineDate(e.target.value)}
                    className="h-10 rounded-xl border-emerald-200/80 text-xs font-semibold"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                    <FileText className="h-3 w-3 text-[#244e34]" /> PO Number
                  </Label>
                  <Input
                    value={poNumber}
                    onChange={(e) => setPoNumber(e.target.value)}
                    placeholder="e.g. PO-2026-0891"
                    className="h-10 rounded-xl border-slate-200 text-xs font-semibold"
                  />
                </div>
              </div>

              {/* MULTI-SITE MODE & SITE SELECTION */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Network className="h-4 w-4 text-[#244e34]" />
                    <div>
                      <p className="text-xs font-bold text-slate-800">Multi-Site Architecture</p>
                      <p className="text-[11px] text-slate-500">
                        Enable if this project spans multiple client locations
                      </p>
                    </div>
                  </div>
                  <Switch checked={allowMultipleSites} onCheckedChange={setAllowMultipleSites} />
                </div>

                {clientId && siteOptions.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
                    <Label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-[#244e34]" />
                      {allowMultipleSites ? 'Select Project Sites' : 'Select Primary Site'}
                    </Label>
                    <MultiSelect
                      options={siteOptions}
                      selected={siteIds}
                      onChange={(vals) => {
                        setSiteIds(allowMultipleSites ? vals : vals.slice(-1));
                      }}
                      placeholder="Choose site(s)..."
                    />
                  </div>
                )}
              </div>

              {/* DESCRIPTION */}
              <div className="space-y-1.5">
                <Label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Description / Scope Notes
                </Label>
                <Textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Write project scope, deliverables, or special notes..."
                  className="rounded-xl border-slate-200 focus:border-emerald-400 text-xs resize-none"
                />
              </div>
            </div>

            {/* FOOTER */}
            <div className="px-5 py-3.5 bg-white border-t border-slate-100 grid grid-cols-2 gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                className="h-11 rounded-xl font-semibold text-slate-700 border-slate-200 hover:bg-slate-50"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || !canSubmit}
                className="h-11 rounded-xl font-bold bg-[#244e34] hover:bg-[#1b3c27] text-white disabled:bg-slate-200 disabled:text-slate-400"
              >
                {isSubmitting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="mr-2 h-4 w-4" />
                )}
                Create Project
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AddClientDialog
        open={showAddClientDialog}
        onOpenChange={setShowAddClientDialog}
      />
    </>
  );
}
