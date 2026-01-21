'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { PlusCircle } from 'lucide-react';
import { useProjects } from '@/context/projects-context';
import type { Project } from '@/lib/types';
import AddProjectDialog from '@/components/projects/add-project-dialog';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { ArrowRight } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

export default function ProjectsPage() {
  const { projects, setProjects, isLoading } = useProjects();
  const [showAddProjectDialog, setShowAddProjectDialog] = useState(false);

  const handleAddProject = (projectData: Pick<Project, 'name' | 'description'>) => {
    const newProject: Project = {
      id: `proj-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
      category: 'New Project',
      team: [],
      tasks: [],
      ...projectData,
    };
    setProjects(prevProjects => [...prevProjects, newProject]);
  };

  if (isLoading) {
    return (
      <div className="p-4 sm:p-6">
        <div className="flex justify-between items-center mb-6">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-10 w-36" />
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-48 rounded-lg" />
          <Skeleton className="h-48 rounded-lg" />
          <Skeleton className="h-48 rounded-lg" />
        </div>
      </div>
    )
  }

  if (projects.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed shadow-sm m-6">
        <div className="flex flex-col items-center gap-1 text-center p-4">
          <h3 className="text-2xl font-bold tracking-tight font-headline">
            You have no projects
          </h3>
          <p className="text-sm text-muted-foreground">
            Get started by creating a new project.
          </p>
          <Button className="mt-4" onClick={() => setShowAddProjectDialog(true)}>
            <PlusCircle />
            Create Project
          </Button>
          <AddProjectDialog 
            open={showAddProjectDialog} 
            onOpenChange={setShowAddProjectDialog} 
            onAddProject={handleAddProject} 
          />
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-headline font-bold">Projects</h1>
        <Button onClick={() => setShowAddProjectDialog(true)}>
          <PlusCircle />
          Create Project
        </Button>
        <AddProjectDialog 
          open={showAddProjectDialog} 
          onOpenChange={setShowAddProjectDialog} 
          onAddProject={handleAddProject} 
        />
      </div>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {projects.map(project => (
          <Card key={project.id}>
            <CardHeader>
              <CardTitle className="font-headline">{project.name}</CardTitle>
              <CardDescription>{project.category}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4 line-clamp-2 h-10">{project.description}</p>
              <Button asChild variant="outline" className="w-full">
                <Link href={`/projects/${project.id}`}>
                  View Project
                  <ArrowRight className="ml-2" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
