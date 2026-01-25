'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { WorkScope, Project } from '@/lib/types';
import { useProjects } from '@/context/projects-context';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';


export default function EditWorkScopePage() {
  const router = useRouter();
  const params = useParams<{ projectId: string; workScopeId: string }>();
  const { projectId, workScopeId } = params;
  
  const { projects, isLoading, updateProject } = useProjects();
  const { toast } = useToast();
  
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [project, setProject] = useState<Project | null>(null);
  const [workScope, setWorkScope] = useState<WorkScope | null>(null);

  useEffect(() => {
    if (projects.length > 0) {
      const currentProject = projects.find(p => p.id === projectId);
      if (currentProject) {
        setProject(currentProject);
        const currentWorkScope = currentProject.workScopes.find(ws => ws.id === workScopeId);
        if (currentWorkScope) {
          setWorkScope(currentWorkScope);
          setName(currentWorkScope.name);
          setDescription(currentWorkScope.description);
        }
      }
    }
  }, [projects, projectId, workScopeId]);

  const handleSaveChanges = () => {
    if (name && project && workScope) {
      const updatedWorkScope = { ...workScope, name, description };
      const newWorkScopes = project.workScopes.map(ws => ws.id === updatedWorkScope.id ? updatedWorkScope : ws);
      const updatedProject = { ...project, workScopes: newWorkScopes };
      updateProject(updatedProject);
      toast({
        title: "Work Scope Updated",
        description: "The work scope has been saved."
      })
      router.push(`/projects/${projectId}`);
      window.location.reload();
    }
  };
  
  if (isLoading) {
      return <Skeleton className="h-full w-full" />
  }

  if (!project || !workScope) {
      return <div>Work scope not found.</div>
  }

  return (
    <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href={`/projects/${projectId}`}>
                <ArrowLeft />
                Back to {project.name}
            </Link>
        </Button>
        <Card>
            <CardHeader>
                <CardTitle className="font-headline text-2xl">Edit Work Scope</CardTitle>
                <CardDescription>Update details for {workScope.name}</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4 py-4">
                    <div className="grid gap-2">
                        <Label htmlFor="ws-name">Work Scope Name</Label>
                        <Input id="ws-name" value={name} onChange={e => setName(e.target.value)} />
                    </div>
                    <div className="grid gap-2">
                        <Label htmlFor="ws-description">Description</Label>
                        <Textarea id="ws-description" value={description} onChange={e => setDescription(e.target.value)} />
                    </div>
                    <div className="flex justify-end pt-4">
                        <Button onClick={handleSaveChanges} disabled={!name}>Save Changes</Button>
                    </div>
                </div>
            </CardContent>
        </Card>
    </div>
  );
}
