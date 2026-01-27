'use client';

import { useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { useFirestore, useCollection, useMemoFirebase, deleteDocumentNonBlocking } from '@/firebase';
import { collection, doc, writeBatch } from 'firebase/firestore';
import type { Client } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { PlusCircle, MoreHorizontal, Edit, Trash2 } from 'lucide-react';
import AddClientDialog from '@/components/clients/add-client-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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

export default function ClientsPage() {
  const firestore = useFirestore();
  const { toast } = useToast();
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<Client | null>(null);
  const [selectedClientIds, setSelectedClientIds] = useState<string[]>([]);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);
  const { projects, isLoading: isProjectsLoading } = useProjects();

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const isLoading = isClientsLoading || isProjectsLoading;

  const handleDeleteClient = () => {
    if (!firestore || !clientToDelete) return;
    const clientDocRef = doc(firestore, 'clients', clientToDelete.id);
    deleteDocumentNonBlocking(clientDocRef);
    setClientToDelete(null);
  };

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
      setSelectedClientIds(clients?.map(c => c.id) || []);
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
  const allSelected = clients && clients.length > 0 && numSelected === clients.length;
  const isIndeterminate = numSelected > 0 && numSelected < (clients?.length || 0);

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
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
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
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>Mobile Number</TableHead>
                  <TableHead>Represented Projects</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {clients && clients.length > 0 ? (
                  clients.map(client => {
                    const clientProjects = projects.filter(p => p.clientId === client.id);
                    return (
                      <TableRow key={client.id} data-state={selectedClientIds.includes(client.id) ? "selected" : ""}>
                        <TableCell className="px-4">
                          <Checkbox
                            checked={selectedClientIds.includes(client.id)}
                            onCheckedChange={(checked) => handleSelect(client.id, !!checked)}
                            aria-label={`Select client ${client.name}`}
                          />
                        </TableCell>
                        <TableCell className="font-medium">{client.name}</TableCell>
                        <TableCell>{client.email}</TableCell>
                        <TableCell>{client.companyName}</TableCell>
                        <TableCell>{client.mobileNumber}</TableCell>
                        <TableCell>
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
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" disabled={numSelected > 0}>
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem asChild>
                                <Link href={`/clients/${client.id}/edit`}>
                                  <Edit className="mr-2 h-4 w-4" />
                                  Edit
                                </Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setClientToDelete(client)} className="text-destructive focus:text-destructive">
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center">
                      No clients found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
      <AddClientDialog 
          open={showAddClientDialog} 
          onOpenChange={setShowAddClientDialog}
      />

      <AlertDialog open={!!clientToDelete} onOpenChange={() => setClientToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the client "{clientToDelete?.name}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteClient}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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
