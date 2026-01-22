'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useFirestore, useUser, useDoc, useCollection, useMemoFirebase, deleteDocumentNonBlocking } from '@/firebase';
import { collection, doc } from 'firebase/firestore';
import type { Client, UserProfile } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { PlusCircle, MoreHorizontal, Edit, Trash2 } from 'lucide-react';
import AddClientDialog from '@/components/clients/add-client-dialog';
import EditClientDialog from '@/components/clients/edit-client-dialog';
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
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { useProjects } from '@/context/projects-context';
import Link from 'next/link';

export default function ClientsPage() {
  const firestore = useFirestore();
  const { user } = useUser();
  const [showAddClientDialog, setShowAddClientDialog] = useState(false);
  const [clientToEdit, setClientToEdit] = useState<Client | null>(null);
  const { toast } = useToast();
  const { projects, isLoading: isProjectsLoading } = useProjects();


  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile, isLoading: isUserLoading } = useDoc<UserProfile>(userProfileRef);
  const isAdmin = userProfile?.role === 'admin';

  const clientsCollection = useMemoFirebase(() => {
    if (!firestore || !isAdmin) return null;
    return collection(firestore, 'clients');
  }, [firestore, isAdmin]);
  const { data: clients, isLoading: isClientsLoading } = useCollection<Client>(clientsCollection);

  const isLoading = isUserLoading || (isAdmin && isClientsLoading) || isProjectsLoading;

  const handleDeleteClient = (clientId: string) => {
    if (!firestore) return;
    const clientDocRef = doc(firestore, 'clients', clientId);
    deleteDocumentNonBlocking(clientDocRef);
    toast({
      variant: 'destructive',
      title: 'Client Deleted',
      description: 'The client has been permanently deleted.',
    });
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Manage Clients</h1>
        {isAdmin && (
            <Button onClick={() => setShowAddClientDialog(true)}>
                <PlusCircle />
                Add New Client
            </Button>
        )}
      </div>
      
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
                      <TableRow key={client.id}>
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
                              <Button variant="ghost" size="icon">
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => setClientToEdit(client)}>
                                <Edit className="mr-2 h-4 w-4" />
                                Edit
                              </DropdownMenuItem>
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-destructive focus:text-destructive">
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Delete
                                  </DropdownMenuItem>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      This will permanently delete the client "{client.name}". This action cannot be undone.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => handleDeleteClient(client.id)}>
                                      Delete
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center">
                      {isAdmin ? 'No clients found.' : 'You do not have permission to view clients.'}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      
      {isAdmin && (
        <AddClientDialog 
            open={showAddClientDialog} 
            onOpenChange={setShowAddClientDialog}
        />
      )}

      {clientToEdit && (
        <EditClientDialog
            open={!!clientToEdit}
            onOpenChange={() => setClientToEdit(null)}
            client={clientToEdit}
        />
      )}
    </div>
  );
}
