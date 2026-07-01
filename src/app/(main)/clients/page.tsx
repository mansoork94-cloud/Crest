
'use client';

import { useState, useEffect, useMemo } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { Client, ClientStatus, AMC, Ticket, Troubleshooting, GeneralTask, SiteDetail, SiteVisit, Meeting, Appointment } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { PlusCircle, Trash2, Search, ArrowUp, ArrowDown, Columns, ShieldAlert } from 'lucide-react';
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

export default function ClientsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const { projects, isLoading: isProjectsLoading } = useProjects();
  
  type SortableKey = keyof Client | 'representedProjects';
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>({
    key: 'createdAt',
    direction: 'descending'
  });

  const [columnVisibility, setColumnVisibility] = useState({
    companyName: true,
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

          return name.includes(lowercasedFilter) ||
                 email.includes(lowercasedFilter) ||
                 company.includes(lowercasedFilter) ||
                 place.includes(lowercasedFilter) ||
                 mccId.includes(lowercasedFilter);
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
    return sortConfig.direction === 'ascending' ? <ArrowUp className="ml-2 h-4 w-4" /> : <ArrowDown className="ml-2 h-4 w-4" />;
  }

  const isLoading = isClientsLoading || isProjectsLoading || isAuthLoading;
  
  const handleBatchDelete = async () => {
    if (!firestore || selectedClientIds.length === 0) return;

    // Verify dependencies for each selected client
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
            description: `Cannot delete: ${clientsWithDependencies.join(', ')}. These clients have associated projects, AMCs, or operational records. Please remove dependencies first.`,
            duration: 8000,
        });
        
        // Only proceed if there are also clients with NO dependencies
        if (idsToDelete.length === 0) {
            setShowBatchDeleteConfirm(false);
            return;
        }
        
        // If we reach here, we have some clients with dependencies and some without.
        // For safety, we block the whole batch if the user selected a mix, to avoid accidental partial deletion.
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
            title: 'Batch Delete Successful',
            description: `${idsToDelete.length} client(s) have been deleted.`
        });
        setSelectedClientIds([]);
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Batch Delete Failed',
            description: error.message,
        });
    }
    setShowBatchDeleteConfirm(false);
  };

  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedClientIds(sortedClients?.map(c => c.id) || []);
    } else {
      setSelectedClientIds([]);
    }
  };

  const handleSelect = (clientId: string, checked: boolean) => {
    setSelectedClientIds(prev =>
      checked ? [...prev, clientId] : prev.filter(id => id !== clientId)
    );
  };
  
  const numSelected = selectedClientIds.length;
  const allSelected = sortedClients && sortedClients.length > 0 && numSelected === sortedClients.length;
  const isIndeterminate = numSelected > 0 && numSelected < (sortedClients?.length || 0);

  const visibleColumns = Object.keys(columnVisibility).filter(key => columnVisibility[key as keyof typeof columnVisibility]);
  const colSpan = (canManage ? 1 : 0) + 1 + visibleColumns.length;
  
  if (isLoading || !canManage) {
    return (
      <div>
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-headline font-bold">Manage Clients</h1>
          <Skeleton className="h-10 w-36" />
        </div>
        <Card>
          <CardHeader>
            <CardTitle><Skeleton className="h-7 w-36" /></CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Manage Clients</h1>
        <Button asChild>
          <Link href="/clients/new">
            <PlusCircle />
            Add New Client
          </Link>
        </Button>
      </div>

      {canManage && numSelected > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <div className="flex items-center gap-2 pl-2">
                <ShieldAlert className="h-4 w-4 text-primary" />
                <span className="text-sm font-medium">{numSelected} client{numSelected > 1 ? 's' : ''} selected</span>
            </div>
            <Button variant="destructive" size="sm" onClick={() => setShowBatchDeleteConfirm(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                Delete Selected
            </Button>
        </div>
      )}
      
      <Card>
        <CardHeader>
          <CardTitle>Client List</CardTitle>
          <CardDescription>View, search, and manage your clients.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center py-4">
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, email, company, entity ID..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="ml-auto">
                  <Columns className="mr-2 h-4 w-4" /> Columns
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {Object.keys(columnVisibility).map((key) => (
                  <DropdownMenuCheckboxItem
                    key={key}
                    className="capitalize"
                    checked={columnVisibility[key as keyof typeof columnVisibility]}
                    onCheckedChange={(value) =>
                      setColumnVisibility((prev) => ({ ...prev, [key]: !!value }))
                    }
                  >
                    {key === 'mccId' ? 'Entity ID' : key === 'createdAt' ? 'Created At' : key.replace(/([A-Z])/g, ' $1')}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                {canManage && (
                    <TableHead className="w-[50px] px-4">
                    <Checkbox
                        checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                        onCheckedChange={handleSelectAll}
                        aria-label="Select all clients"
                    />
                    </TableHead>
                )}
                <TableHead>
                    <Button variant="ghost" onClick={() => requestSort('name')} className="-ml-4 hover:bg-transparent font-bold">
                        Client Name
                        {getSortIndicator('name')}
                    </Button>
                </TableHead>
                {columnVisibility.companyName && (
                  <TableHead>
                    <Button variant="ghost" onClick={() => requestSort('companyName')} className="-ml-4 hover:bg-transparent font-bold">
                        Company Name
                        {getSortIndicator('companyName')}
                    </Button>
                  </TableHead>
                )}
                {columnVisibility.mccId && (
                  <TableHead className="w-[180px]">
                    <Button variant="ghost" onClick={() => requestSort('mccId')} className="-ml-4 hover:bg-transparent font-bold">
                        Entity ID
                        {getSortIndicator('mccId')}
                    </Button>
                  </TableHead>
                )}
                {columnVisibility.representedProjects && 
                  <TableHead className="hidden md:table-cell">
                      <Button variant="ghost" onClick={() => requestSort('representedProjects')} className="-ml-4 hover:bg-transparent font-bold">
                          Projects
                          {getSortIndicator('representedProjects')}
                      </Button>
                  </TableHead>
                }
                {columnVisibility.status && (
                  <TableHead>
                    <Button variant="ghost" onClick={() => requestSort('status')} className="-ml-4 hover:bg-transparent font-bold">
                        Status
                        {getSortIndicator('status')}
                    </Button>
                  </TableHead>
                )}
                {columnVisibility.createdAt && (
                  <TableHead>
                    <Button variant="ghost" onClick={() => requestSort('createdAt')} className="-ml-4 hover:bg-transparent font-bold">
                        Created At
                        {getSortIndicator('createdAt')}
                    </Button>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedClients && sortedClients.length > 0 ? (
                sortedClients.map(client => {
                  const clientProjects = projects.filter(p => p.clientId === client.id);
                  const isOpen = client.status === 'Open' || !client.status;
                  return (
                    <TableRow 
                      key={client.id} 
                      data-state={selectedClientIds.includes(client.id) ? "selected" : ""}
                      onClick={() => router.push(`/clients/${client.id}/edit`)}
                      className="cursor-pointer"
                    >
                      {canManage && (
                          <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                              checked={selectedClientIds.includes(client.id)}
                              onCheckedChange={(checked) => handleSelect(client.id, !!checked)}
                              aria-label={`Select client ${client.name}`}
                          />
                          </TableCell>
                      )}
                      <TableCell className="font-medium">{client.name}</TableCell>
                      {columnVisibility.companyName && (
                        <TableCell>{client.companyName || 'N/A'}</TableCell>
                      )}
                      {columnVisibility.mccId && (
                        <TableCell className="w-[180px] font-mono">{client.mccId || 'N/A'}</TableCell>
                      )}
                      {columnVisibility.representedProjects && 
                        <TableCell className="hidden md:table-cell" onClick={(e) => e.stopPropagation()}>
                          <Badge variant="secondary" className="font-bold">{clientProjects.length}</Badge>
                        </TableCell>
                      }
                      {columnVisibility.status && (
                        <TableCell>
                          <Badge variant={isOpen ? 'default' : 'destructive'} className="h-5 text-[10px] font-black uppercase">
                            {client.status || 'Open'}
                          </Badge>
                        </TableCell>
                      )}
                      {columnVisibility.createdAt && (
                        <TableCell className="text-sm">
                          {client.createdAt ? format(new Date(client.createdAt), 'MMM dd, yyyy') : 'N/A'}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={colSpan} className="text-center">
                    {searchTerm ? 'No clients match your search.' : 'No clients found.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Verify Client Records</AlertDialogTitle>
            <AlertDialogDescription>
              The system will now verify if these {numSelected} clients have any associated projects, AMCs, or technical records.
              Clients with active entries cannot be deleted and must be archived or cleaned up first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className={buttonVariants({ variant: "destructive" })}>
              Verify & Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}
