'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';

import { useState, useEffect, useMemo } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { Client, ClientStatus, AMC, Ticket, Troubleshooting, GeneralTask, SiteDetail, SiteVisit, Meeting, Appointment } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  PlusCircle, 
  Trash2, 
  Search, 
  ArrowUp, 
  ArrowDown, 
  Columns, 
  ShieldAlert, 
  Users, 
  Building2, 
  FolderKanban, 
  ShieldCheck,
  Pencil,
  Plus,
  CheckCircle2,
  Ban,
  Sparkles,
  ChevronRight
} from 'lucide-react';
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
import { useProjects } from '@/context/projects-context';
import Link from 'next/link';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';
import { format } from 'date-fns';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { ClientFormDialog } from '@/components/clients/client-form-dialog';

export default function ClientsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [showClientDialog, setShowClientDialog] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const { projects, isLoading: isProjectsLoading } = useProjects();
  
  type SortableKey = keyof Client | 'representedProjects';
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'createdAt',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    companyName: true,
    amcType: true,
    representedProjects: true,
    mccId: true,
    status: true,
    createdAt: true,
  });

  const canManage = useMemo(() => profile?.role === 'admin' || profile?.role === 'manager', [profile]);

  useEffect(() => {
    if (!isAuthLoading && !canManage) {
      router.push('/dashboard');
    }
  }, [profile, isAuthLoading, router, canManage]);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  // Fetch all potential dependencies for safety check
  const amcsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'amcs') : null), [firestore]);
  const { data: amcs } = useCollection<AMC>(amcsCollection);

  const siteDetailsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'siteDetails') : null), [firestore]);
  const { data: siteDetails } = useCollection<SiteDetail>(siteDetailsCollection);

  const ticketsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'tickets') : null), [firestore]);
  const { data: tickets } = useCollection<Ticket>(ticketsCollection);

  const troubleshootingsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'troubleshooting') : null), [firestore]);
  const { data: troubleshootings } = useCollection<Troubleshooting>(troubleshootingsCollection);

  const generalTasksCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'generalTasks') : null), [firestore]);
  const { data: generalTasks } = useCollection<GeneralTask>(generalTasksCollection);

  const siteVisitsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'site-visits') : null), [firestore]);
  const { data: siteVisits } = useCollection<SiteVisit>(siteVisitsCollection);

  const meetingsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'meetings') : null), [firestore]);
  const { data: meetings } = useCollection<Meeting>(meetingsCollection);

  const appointmentsCollection = useMemoFirebase(() => (firestore ? collection(firestore, 'appointments') : null), [firestore]);
  const { data: appointments } = useCollection<Appointment>(appointmentsCollection);

  // KPI Metrics
  const stats = useMemo(() => {
    if (!clients) return { total: 0, open: 0, admcc: 0, sira: 0, totalProjects: 0 };
    const total = clients.length;
    const open = clients.filter(c => c.status === 'Open' || !c.status).length;
    const admcc = clients.filter(c => c.amcType === 'ADMCC').length;
    const sira = clients.filter(c => c.amcType === 'SIRA').length;
    const totalProjects = projects.length;
    return { total, open, admcc, sira, totalProjects };
  }, [clients, projects]);

  const sortedClients = useMemo(() => {
    if (!clients) return [];

    let filteredClients = [...clients];
    if (searchTerm) {
        const lowercasedFilter = searchTerm.toLowerCase();
        filteredClients = filteredClients.filter(client => {
          const name = client.name?.toLowerCase() || '';
          const email = client.email?.toLowerCase() || '';
          const company = client.companyName?.toLowerCase() || '';
          const place = client.place?.toLowerCase() || '';
          const mccId = client.mccId?.toLowerCase() || '';
          const type = client.amcType?.toLowerCase() || '';

          return name.includes(lowercasedFilter) ||
                 email.includes(lowercasedFilter) ||
                 company.includes(lowercasedFilter) ||
                 place.includes(lowercasedFilter) ||
                 mccId.includes(lowercasedFilter) ||
                 type.includes(lowercasedFilter);
        });
    }
    
    if (sortConfig !== null) {
      filteredClients.sort((a, b) => {
        if (sortConfig.key === 'representedProjects') {
            const projectCountA = projects.filter(p => p.clientId === a.id).length;
            const projectCountB = projects.filter(p => p.clientId === b.id).length;
             if (projectCountA < projectCountB) {
                return sortConfig.direction === 'ascending' ? -1 : 1;
            }
            if (projectCountA > projectCountB) {
                return sortConfig.direction === 'ascending' ? 1 : -1;
            }
            return 0;
        }

        const key = sortConfig.key as keyof Client;
        const aValue = a[key] || '';
        const bValue = b[key] || '';
        if (aValue < bValue) {
          return sortConfig.direction === 'ascending' ? -1 : 1;
        }
        if (aValue > bValue) {
          return sortConfig.direction === 'ascending' ? 1 : -1;
        }
        return 0;
      });
    }

    return filteredClients;
  }, [clients, searchTerm, sortConfig, projects]);

  const requestSort = (key: SortableKey) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };
  
  const getSortIndicator = (key: SortableKey) => {
    if (!sortConfig || sortConfig.key !== key) {
        return null;
    }
    return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-1 h-3 w-3 text-[#2e5b3e]" /> : <ArrowDown className="ml-1 h-3 w-3 text-[#2e5b3e]" />;
  }

  const isLoading = isClientsLoading || isProjectsLoading || isAuthLoading;
  
  const handleBatchDelete = async () => {
    if (!firestore || selectedClientIds.length === 0) return;

    const clientsWithDependencies: string[] = [];
    const idsToDelete: string[] = [];

    selectedClientIds.forEach(clientId => {
        const clientObj = clients?.find(c => c.id === clientId);
        const name = clientObj?.name || clientId;

        const hasProject = projects.some(p => p.clientId === clientId);
        const hasAmc = amcs?.some(a => a.clientId === clientId);
        const hasSite = siteDetails?.some(s => s.clientId === clientId);
        const hasTicket = tickets?.some(t => t.clientId === clientId);
        const hasTs = troubleshootings?.some(t => t.clientId === clientId);
        const hasGt = generalTasks?.some(t => t.clientId === clientId);
        const hasSv = siteVisits?.some(s => s.clientId === clientId);
        const hasM = meetings?.some(m => m.clientId === clientId);
        const hasA = appointments?.some(a => a.clientId === clientId);

        if (hasProject || hasAmc || hasSite || hasTicket || hasTs || hasGt || hasSv || hasM || hasA) {
            clientsWithDependencies.push(name);
        } else {
            idsToDelete.push(clientId);
        }
    });

    if (clientsWithDependencies.length > 0) {
        toast({
            variant: 'destructive',
            title: 'Deletion Restricted',
            description: `Cannot delete: ${clientsWithDependencies.join(', ')}. These clients have associated records.`,
            duration: 8000,
        });
        
        if (idsToDelete.length === 0) {
            setShowBatchDeleteConfirm(false);
            return;
        }
        setShowBatchDeleteConfirm(false);
        return;
    }

    const batch = writeBatch(firestore);
    idsToDelete.forEach(clientId => {
        const clientDocRef = doc(firestore, 'clients', clientId);
        batch.delete(clientDocRef);
    });

    try {
        await batch.commit();
        toast({
            title: 'Clients Deleted',
            description: `Successfully deleted ${idsToDelete.length} client(s).`,
        });
        setSelectedClientIds([]);
    } catch (error) {
        toast({
            variant: 'destructive',
            title: 'Delete Failed',
            description: 'Could not complete batch delete.',
        });
    } finally {
        setShowBatchDeleteConfirm(false);
    }
  };

  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedClientIds(sortedClients.map((client) => client.id));
    } else {
      setSelectedClientIds([]);
    }
  };

  const handleSelect = (clientId: string, checked: boolean) => {
    setSelectedClientIds((prev) =>
      checked ? [...prev, clientId] : prev.filter((id) => id !== clientId)
    );
  };

  const numSelected = selectedClientIds.length;
  const numClients = sortedClients?.length || 0;
  const allSelected = numClients > 0 && numSelected === numClients;
  const isIndeterminate = numSelected > 0 && numSelected < numClients;

  let colSpan = 3; 
  if (columnVisibility.companyName) colSpan++;
  if (columnVisibility.amcType) colSpan++;
  if (columnVisibility.mccId) colSpan++;
  if (columnVisibility.representedProjects) colSpan++;
  if (columnVisibility.status) colSpan++;
  if (columnVisibility.createdAt) colSpan++;

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-7xl mx-auto p-4 sm:p-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-8 w-44 rounded-xl" />
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}
        </div>
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      {/* Top Header Bar */}
      <PageHeroBanner
        title="Client Directory"
        subtitle="Manage, track, and support enterprise client accounts."
        badge={`${stats.total} Total`}
        icon={<Users className="h-5 w-5" />}
        actions={
          canManage ? (
            <Button
              type="button"
              onClick={() => {
                setEditingClient(null);
                setShowClientDialog(true);
              }}
              className="rounded-xl px-4 h-9 text-xs font-bold bg-white text-[#1d442d] hover:bg-emerald-50 shadow-xs transition-all"
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add Client
            </Button>
          ) : undefined
        }
      />

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Active Clients</p>
              <p className="text-xl font-bold text-gray-900">{stats.open}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-[#52ab76]">
              <Users className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-emerald-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">ADMCC Clients</p>
              <p className="text-xl font-bold text-blue-700">{stats.admcc}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
              <ShieldCheck className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-cyan-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">SIRA Clients</p>
              <p className="text-xl font-bold text-cyan-700">{stats.sira}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-cyan-50 text-cyan-600">
              <Building2 className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border border-gray-100 shadow-2xs hover:border-indigo-200 transition-colors bg-white">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Represented Projects</p>
              <p className="text-xl font-bold text-indigo-700">{stats.totalProjects}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
              <FolderKanban className="h-4.5 w-4.5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Batch Selection Action Bar */}
      {canManage && numSelected > 0 && (
        <div className="flex items-center justify-between p-3 bg-muted/60 border border-border/60 rounded-xl">
          <div className="flex items-center gap-2 pl-2">
            <ShieldAlert className="h-4 w-4 text-[#52ab76]" />
            <span className="text-xs font-semibold">{numSelected} client{numSelected > 1 ? 's' : ''} selected</span>
          </div>
          <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)} className="rounded-lg text-xs font-semibold h-8">
            <Trash2 className="mr-1.5 h-3.5 w-3.5" />
            Delete Selected
          </Button>
        </div>
      )}
      
      {/* Main Table Card Container */}
      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg sm:text-xl font-bold tracking-tight text-gray-900">Client Registry</CardTitle>
              <CardDescription className="text-xs text-gray-500 mt-0.5">Search and filter active accounts.</CardDescription>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-gray-400" />
                <Input
                  placeholder="Search by name, company, ID..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 h-9 rounded-lg text-xs bg-white border-gray-200 focus-visible:ring-emerald-500"
                />
              </div>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-9 rounded-lg text-xs gap-1.5 border-gray-200 font-medium shrink-0">
                    <Columns className="h-3.5 w-3.5" /> Columns
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="rounded-xl">
                  <DropdownMenuLabel className="text-xs font-bold">Toggle columns</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {Object.keys(columnVisibility).map((key) => (
                    <DropdownMenuCheckboxItem
                      key={key}
                      className="capitalize text-xs rounded-lg"
                      checked={columnVisibility[key as keyof typeof columnVisibility]}
                      onCheckedChange={(value) =>
                        setColumnVisibility((prev) => ({ ...prev, [key]: !!value }))
                      }
                    >
                      {key === 'mccId' ? 'Entity ID' : key === 'amcType' ? 'Client Type' : key === 'createdAt' ? 'Created At' : key.replace(/([A-Z])/g, ' $1')}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-[#edf6f0] dark:bg-emerald-950/40 border-b border-emerald-100/80">
                <TableRow className="hover:bg-transparent border-none">
                  {canManage && (
                    <TableHead className="w-[44px] pl-5 h-9">
                      <Checkbox
                        checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                        onCheckedChange={handleSelectAll}
                        aria-label="Select all clients"
                        className="border-emerald-600/70 data-[state=checked]:bg-[#52ab76]"
                      />
                    </TableHead>
                  )}
                  <TableHead className="py-2.5 h-9">
                    <Button variant="ghost" size="sm" onClick={() => requestSort('name')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2">
                      Client Name
                      {getSortIndicator('name')}
                    </Button>
                  </TableHead>

                  {columnVisibility.companyName && (
                    <TableHead className="py-2.5 h-9">
                      <Button variant="ghost" size="sm" onClick={() => requestSort('companyName')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2">
                        Company Name
                        {getSortIndicator('companyName')}
                      </Button>
                    </TableHead>
                  )}

                  {columnVisibility.amcType && (
                    <TableHead className="py-2.5 h-9">
                      <Button variant="ghost" size="sm" onClick={() => requestSort('amcType')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2">
                        Client Type
                        {getSortIndicator('amcType')}
                      </Button>
                    </TableHead>
                  )}

                  {columnVisibility.mccId && (
                    <TableHead className="py-2.5 w-[160px] h-9">
                      <Button variant="ghost" size="sm" onClick={() => requestSort('mccId')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2">
                        Entity ID
                        {getSortIndicator('mccId')}
                      </Button>
                    </TableHead>
                  )}

                  {columnVisibility.representedProjects && (
                    <TableHead className="py-2.5 hidden md:table-cell h-9">
                      <Button variant="ghost" size="sm" onClick={() => requestSort('representedProjects')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2">
                        Projects
                        {getSortIndicator('representedProjects')}
                      </Button>
                    </TableHead>
                  )}

                  {columnVisibility.status && (
                    <TableHead className="py-2.5 h-9">
                      <Button variant="ghost" size="sm" onClick={() => requestSort('status')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2">
                        Status
                        {getSortIndicator('status')}
                      </Button>
                    </TableHead>
                  )}

                  {columnVisibility.createdAt && (
                    <TableHead className="py-2.5 h-9">
                      <Button variant="ghost" size="sm" onClick={() => requestSort('createdAt')} className="-ml-2 hover:bg-emerald-100/50 text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-7 px-2">
                        Created At
                        {getSortIndicator('createdAt')}
                      </Button>
                    </TableHead>
                  )}
                  
                  <TableHead className="py-2.5 pr-5 text-right text-[#2e5b3e] font-bold text-[11px] uppercase tracking-wider h-9">Actions</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {sortedClients && sortedClients.length > 0 ? (
                  sortedClients.map(client => {
                    const clientProjects = projects.filter(p => p.clientId === client.id);
                    const isOpen = client.status === 'Open' || !client.status;
                    const initialLetter = client.name ? client.name.charAt(0).toUpperCase() : 'C';

                    return (
                      <TableRow 
                        key={client.id} 
                        data-state={selectedClientIds.includes(client.id) ? "selected" : ""}
                        onClick={() => {
                          setEditingClient(client);
                          setShowClientDialog(true);
                        }}
                        className="cursor-pointer hover:bg-[#f8fbf9] transition-colors border-b border-gray-100/80 group"
                      >
                        {canManage && (
                          <TableCell className="pl-5 py-3" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={selectedClientIds.includes(client.id)}
                              onCheckedChange={(checked) => handleSelect(client.id, !!checked)}
                              aria-label={`Select client ${client.name}`}
                              className="border-emerald-600/70 data-[state=checked]:bg-[#52ab76]"
                            />
                          </TableCell>
                        )}

                        <TableCell className="py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#52ab76] to-[#2e5b3e] text-white font-bold flex items-center justify-center text-xs shadow-xs shrink-0">
                              {initialLetter}
                            </div>
                            <div>
                              <span className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-[#52ab76] transition-colors block">
                                {client.name}
                              </span>
                              {client.email && (
                                <span className="text-[10px] text-gray-400 block">
                                  {client.email}
                                </span>
                              )}
                            </div>
                          </div>
                        </TableCell>

                        {columnVisibility.companyName && (
                          <TableCell className="py-3 text-xs font-semibold text-gray-800">
                            {client.companyName ? (
                              <div className="flex items-center gap-1.5">
                                <Building2 className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                                <span>{client.companyName}</span>
                              </div>
                            ) : (
                              <span className="text-gray-400">—</span>
                            )}
                          </TableCell>
                        )}

                        {columnVisibility.amcType && (
                          <TableCell className="py-3">
                            {client.amcType ? (
                              <Badge 
                                variant="outline" 
                                className={cn(
                                  "text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md tracking-wider border",
                                  client.amcType === 'ADMCC' ? "bg-blue-50 text-blue-700 border-blue-200/60" :
                                  client.amcType === 'SIRA' ? "bg-cyan-50 text-cyan-700 border-cyan-200/60" :
                                  "bg-gray-100 text-gray-600 border-gray-200"
                                )}
                              >
                                {client.amcType}
                              </Badge>
                            ) : (
                              <span className="text-gray-400 text-xs">—</span>
                            )}
                          </TableCell>
                        )}

                        {columnVisibility.mccId && (
                          <TableCell className="py-3 w-[160px]">
                            {client.mccId ? (
                              <code className="text-[11px] font-mono font-bold bg-gray-100 px-2 py-0.5 rounded-md border border-gray-200/70 text-gray-800">
                                {client.mccId}
                              </code>
                            ) : (
                              <span className="text-gray-400 text-xs">—</span>
                            )}
                          </TableCell>
                        )}

                        {columnVisibility.representedProjects && (
                          <TableCell className="py-3 hidden md:table-cell" onClick={(e) => e.stopPropagation()}>
                            <Badge variant="outline" className="font-bold text-xs rounded-full px-2.5 py-0.5 bg-emerald-50 text-[#2e5b3e] border border-emerald-200/60">
                              {clientProjects.length} {clientProjects.length === 1 ? 'Project' : 'Projects'}
                            </Badge>
                          </TableCell>
                        )}

                        {columnVisibility.status && (
                          <TableCell className="py-3">
                            <Badge 
                              variant="outline"
                              className={cn(
                                "h-5 text-[10px] font-extrabold uppercase px-2.5 gap-1 rounded-full tracking-wider border",
                                isOpen ? "bg-emerald-50 text-[#2e5b3e] border-emerald-200/80" : "bg-red-50 text-red-700 border-red-200/80"
                              )}
                            >
                              <span className={cn("w-1.5 h-1.5 rounded-full", isOpen ? "bg-[#52ab76] animate-pulse" : "bg-red-500")} />
                              {client.status || 'Open'}
                            </Badge>
                          </TableCell>
                        )}

                        {columnVisibility.createdAt && (
                          <TableCell className="py-3 text-xs text-gray-500 font-medium">
                            {client.createdAt ? format(new Date(client.createdAt), 'MMM dd, yyyy') : 'N/A'}
                          </TableCell>
                        )}

                        <TableCell className="py-3 pr-5 text-right" onClick={(e) => e.stopPropagation()}>
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-7.5 w-7.5 rounded-md text-gray-500 hover:bg-emerald-50 hover:text-[#52ab76] transition-all"
                            onClick={() => {
                              setEditingClient(client);
                              setShowClientDialog(true);
                            }}
                            title="Edit Client"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={colSpan} className="text-center py-10">
                      <div className="flex flex-col items-center justify-center space-y-2.5">
                        <div className="p-3 rounded-2xl bg-emerald-50 text-[#52ab76]">
                          <Users className="h-5 w-5" />
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-sm font-bold text-gray-900">No clients found</p>
                          <p className="text-xs text-gray-500">
                            {searchTerm ? 'No clients match your search criteria.' : 'Get started by adding your first enterprise client.'}
                          </p>
                        </div>
                        {!searchTerm && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              setEditingClient(null);
                              setShowClientDialog(true);
                            }}
                            className="rounded-lg text-xs mt-1 bg-[#52ab76] hover:bg-[#439663] text-white"
                          >
                            <Plus className="mr-1 h-3.5 w-3.5" /> Add Client
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
      
      {/* Add / Edit Client Sub-Window */}
      <ClientFormDialog
        open={showClientDialog}
        onOpenChange={(open) => {
          setShowClientDialog(open);
          if (!open) setEditingClient(null);
        }}
        editingClient={editingClient}
      />

      {/* Batch Delete Dialog */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent className="rounded-xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Verify Client Records</AlertDialogTitle>
            <AlertDialogDescription>
              The system will now verify if these {numSelected} clients have any associated projects, AMCs, or technical records.
              Clients with active entries cannot be deleted and must be cleaned up first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-lg">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className={cn(buttonVariants({ variant: "destructive" }), "rounded-lg")}>
              Verify & Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
