'use client';

import { useState, useEffect, useMemo } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { useFirestore, useCollection, useMemoFirebase, useAuth } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { Client } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { PlusCircle, Trash2, Search, ArrowUp, ArrowDown } from 'lucide-react';
import AddClientDialog from '@/components/clients/add-client-dialog';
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

export default function ClientsPage() {
  const firestore = useFirestore();
  const router = useRouter();
  const { toast } = useToast();
  const { profile, isLoading: isAuthLoading } = useAuth();
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const { projects, isLoading: isProjectsLoading } = useProjects();
  
  type SortableKey = keyof Client | 'representedProjects';
  const [sortConfig, setSortConfig] = useState<{ key: SortableKey; direction: 'ascending' | 'descending' } | null>(null);

  useEffect(() => {
    if (!isAuthLoading && profile && profile.role !== 'admin' && profile.role !== 'manager') {
      router.push('/dashboard');
    }
  }, [profile, isAuthLoading, router]);

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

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

          return name.includes(lowercasedFilter) ||
                 email.includes(lowercasedFilter) ||
                 company.includes(lowercasedFilter) ||
                 place.includes(lowercasedFilter);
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
        if (a[key]! < b[key]!) {
          return sortConfig.direction === 'ascending' ? -1 : 1;
        }
        if (a[key]! > b[key]!) {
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
  
  const canManage = profile?.role === 'admin' || profile?.role === 'manager';

  const handleBatchDelete = async () => {
    if (!firestore || selectedClientIds.length === 0) return;

    const batch = writeBatch(firestore);
    selectedClientIds.forEach(clientId => {
        const clientDocRef = doc(firestore, 'clients', clientId);
        batch.delete(clientDocRef);
    });

    try {
        await batch.commit();
        toast({
            title: 'Batch Delete Successful',
            description: `${selectedClientIds.length} client(s) have been deleted.`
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
        <Button onClick={() => setShowAddClientDialog(true)}>
            <PlusCircle />
            Add New Client
        </Button>
      </div>

      {numSelected > 0 && (
        <div className="flex items-center justify-between mb-4 bg-muted p-2 rounded-md border">
            <span className="text-sm font-medium pl-2">{numSelected} client{numSelected > 1 ? 's' : ''} selected</span>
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
                placeholder="Search by name, email, company..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                  <TableHead className="w-[50px] px-4">
                  <Checkbox
                    checked={allSelected ? true : isIndeterminate ? 'indeterminate' : false}
                    onCheckedChange={handleSelectAll}
                    aria-label="Select all clients"
                  />
                </TableHead>
                <TableHead>
                    <Button variant="ghost" onClick={() => requestSort('name')}>
                        Name
                        {getSortIndicator('name')}
                    </Button>
                </TableHead>
                <TableHead>
                    <Button variant="ghost" onClick={() => requestSort('representedProjects')}>
                        Represented Projects
                        {getSortIndicator('representedProjects')}
                    </Button>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedClients && sortedClients.length > 0 ? (
                sortedClients.map(client => {
                  const clientProjects = projects.filter(p => p.clientId === client.id);
                  return (
                    <TableRow 
                      key={client.id} 
                      data-state={selectedClientIds.includes(client.id) ? "selected" : ""}
                      onClick={() => router.push(`/clients/${client.id}/edit`)}
                      className="cursor-pointer"
                    >
                      <TableCell className="px-4" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          checked={selectedClientIds.includes(client.id)}
                          onCheckedChange={(checked) => handleSelect(client.id, !!checked)}
                          aria-label={`Select client ${client.name}`}
                        />
                      </TableCell>
                      <TableCell className="font-medium">{client.name}</TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        {clientProjects.length > 0 ? (
                          clientProjects.map((p, index) => (
                            <span key={p.id}>
                              <Link href={`/projects/${p.id}`} className="hover:underline text-primary">
                                {p.name}
                              </Link>
                              {index < clientProjects.length - 1 ? ', ' : ''}
                            </span>
                          ))
                        ) : (
                          'No projects'
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={3} className="text-center">
                    {searchTerm ? 'No clients match your search.' : 'No clients found.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      
      <AddClientDialog 
          open={showAddClientDialog} 
          onOpenChange={setShowAddClientDialog}
      />

      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the {numSelected} selected clients. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete} className={buttonVariants({ variant: "destructive" })}>
              Delete Clients
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}
