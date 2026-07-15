'use client';

import { useProjects } from '@/context/projects-context';
import { useSearchParams } from 'next/navigation';
import GroupTaskForm from '@/components/projects/group-task-form';
import { Skeleton } from '@/components/ui/skeleton';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { useMemo } from 'react';
import { Card } from '@/components/ui/card';
import type { Project } from '@/lib/types';

export default function GroupTasksEntryPage() {
  const searchParams = useSearchParams();
  const { projects, isLoading } = useProjects();
  
  const initialDate = searchParams.get('date');
  const projectIds = useMemo(() => searchParams.get('projectIds')?.split(',') || [], [searchParams]);
  const userIds = useMemo(() => searchParams.get('userIds')?.split(',') || [], [searchParams]);

  const selectedProjects = useMemo(() => {
    const items: Project[] = [];
    projects.forEach(p => {
        // Top-level project check
        if (projectIds.includes(p.id)) {
            items.push(p);
        }
        // Sub-site check
        p.projectSites?.forEach(site => {
            if (projectIds.includes(site.id)) {
                items.push({
                    ...p,
                    id: site.id,
                    name: site.name,
                    workScopes: site.workScopes || [],
                    groupWorkLogs: site.groupWorkLogs || [],
                } as Project);
            }
        });
    });
    return items;
  }, [projects, projectIds]);


  if (isLoading) {
    return (
        <div className="space-y-4">
            <Skeleton className="h-10 w-48" />
            <Skeleton className="h-96 w-full" />
            <Skeleton className="h-96 w-full" />
        </div>
    );
  }
  
  if (!isLoading && selectedProjects.length === 0) {
    return (
        <div>
             <Button variant="ghost" asChild className="mb-6">
                <Link href="/schedule">
                    <ArrowLeft />
                    Back to Schedule
                </Link>
            </Button>
            <p>No projects found for the provided IDs, or projects are still loading. Please try again.</p>
        </div>
    );
  }


  return (
    <div>
        <Button variant="ghost" asChild className="mb-6">
            <Link href="/schedule">
                <ArrowLeft />
                Back to Schedule
            </Link>
        </Button>
        <h1 className="text-3xl font-headline font-bold mb-2">Log Daily Work</h1>
        <p className="text-muted-foreground mb-6">Logging work for {initialDate}. You have selected {selectedProjects.length} project(s).</p>
        <Accordion type="multiple" defaultValue={projectIds.length > 0 ? [projectIds[0]] : []} className="w-full space-y-4">
            {selectedProjects.map(project => (
                <AccordionItem value={project.id} key={project.id} className="border-none">
                     <Card>
                        <AccordionTrigger className="p-6 w-full text-left hover:no-underline [&[data-state=open]]:border-b">
                            <div className="font-headline text-xl">{project.name}</div>
                        </AccordionTrigger>
                        <AccordionContent className="p-6">
                           <GroupTaskForm project={project} initialDate={initialDate || undefined} isEmbedded initialUserIds={userIds} />
                        </AccordionContent>
                    </Card>
                </AccordionItem>
            ))}
        </Accordion>
    </div>
  );
}
