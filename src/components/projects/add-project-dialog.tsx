'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useProjects } from '@/context/projects-context';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import type { Client } from '@/lib/types';
import { collection } from 'firebase/firestore';
import { PlusCircle, Check, ChevronsUpDown } from 'lucide-react';
import { useAuth } from '@/firebase/auth/auth-provider';
import Link from 'next/link';
import { useLeavePrompt } from '@/hooks/use-leave-prompt';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { cn } from '@/lib/utils';

interface AddProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function AddProjectDialog({ open, onOpenChange }: AddProjectDialogProps) {
  const { addProject } = useProjects();
  const firestore = useFirestore();
  const { user, profile } = useAuth();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [startDate, setStartDate] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [openClientPopover, setOpenClientPopover] = useState(false);
  
  const isDirty = !!name || !!description || !!category || !!startDate || !!selectedClientId;
  useLeavePrompt(isDirty && open);


  const clientsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'clients');
  }, [firestore]);
  const { data: clients, isLoading: clientsIsLoading } = useCollection<Client>(clientsCollection);
  
  useEffect(() => {
    if (!open) {
      setName('');
      setDescription('');
      setCategory('');
      setStartDate('');
      setSelectedClientId('');
    }
  }, [open]);
  
  const handleAddProject = () => {
    if (name && selectedClientId && category && user && profile) {
        const selectedClient = clients?.find(c => c.id === selectedClientId);
        if (!selectedClient) return;

      const projectData = {
        name,
        description,
        category,
        startDate,
        clientId: selectedClient.id,
        clientName: selectedClient.name,
      };

      addProject(projectData);
      onOpenChange(false);
    }
  };
  
  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-headline text-2xl">Create New Project</DialogTitle>
          </DialogHeader>
          <div className="grid gap-6 py-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="grid gap-2">
                <Label htmlFor="project-name">Project Name</Label>
                <Input id="project-name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Marketing Campaign" />
                </div>
                <div className="grid gap-2">
                <Label htmlFor="project-category">Project Category</Label>
                <Input id="project-category" value={category} onChange={e => setCategory(e.target.value)} placeholder="e.g. Web Development" />
                </div>
            </div>
            <div className="grid gap-2">
                <Label htmlFor="project-start-date">Start Date</Label>
                <Input id="project-start-date" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="project-description">Description</Label>
              <Textarea id="project-description" placeholder="Describe your new project..." value={description} onChange={e => setDescription(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="client-select">Select Client</Label>
              <div className="flex items-center gap-2">
                <Popover open={openClientPopover} onOpenChange={setOpenClientPopover}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      role="combobox"
                      aria-expanded={openClientPopover}
                      className={cn("flex-1 justify-between", !selectedClientId && "text-muted-foreground")}
                      disabled={clientsIsLoading}
                    >
                      {selectedClientId
                        ? clients?.find((client) => client.id === selectedClientId)?.name
                        : clientsIsLoading ? "Loading clients..." : "Select a client"}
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
                <Button variant="outline" size="icon" asChild type="button">
                  <Link href="/clients/new">
                    <PlusCircle className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <Button onClick={handleAddProject} disabled={!name || !selectedClientId || !category}>Create Project</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
