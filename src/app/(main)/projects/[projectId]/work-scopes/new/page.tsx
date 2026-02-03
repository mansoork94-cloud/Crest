'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { WorkScope } from '@/lib/types';
import { useProjects } from '@/context/projects-context';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';


export default function NewWorkScopePage() {
  const router = useRouter();
  const params = useParams<{ projectId: string }>();
  const { projectId } = params;
  
  const { projects, updateProject } = useProjects();
  const project = projects.find(p => p.id === projectId);
  const { toast } = useToast();
  
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  
  const handleAdd = () => {
    if (name && project) {
      const newWorkScope: WorkScope = {
        id: `ws-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        name,
        description,
        tasks: [],
      };
      const updatedWorkScopes = [...(project.workScopes || []), newWorkScope];
      updateProject({ ...project, workScopes: updatedWorkScopes });
      toast({
        title: "Work Scope Added",
        description: "The new work scope has been added to the project."
      })
      router.push(`/projects/${projectId}`);
    }
  };

  return (
    <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href={`/projects/${projectId}`}>
                <ArrowLeft />
                Back to Project
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Create New Work Scope</CardTitle>
                <CardDescription>Add a new work scope to your project.</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4 py-4">
                    <div className="grid gap-2">
                      <Label htmlFor="ws-name">Work Scope Name</Label>
                      <Input id="ws-name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Electrical Works"/>
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="ws-description">Description</Label>
                        <Textarea id="ws-description" placeholder="Describe this scope of work..." value={description} onChange={e => setDescription(e.target.value)} />
                    </div>
                    <div className="flex justify-end pt-4">
                        <Button onClick={handleAdd} disabled={!name}>Create Work Scope</Button>
                    </div>
                </div>
            </CardContent>
        </Card>
    </div>
  );
}
