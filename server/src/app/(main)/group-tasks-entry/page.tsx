'use client';

import { PageHeroBanner } from '@/components/layout/page-hero-banner';

import { useProjects } from '@/context/projects-context';
import { useSearchParams } from 'next/navigation';
import GroupTaskForm from '@/components/projects/group-task-form';
import { Skeleton } from '@/components/ui/skeleton';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Loader2, ListChecks } from 'lucide-react';
import { useMemo, useState, Suspense } from 'react';
import { Card } from '@/components/ui/card';
import type { Project } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';

function GroupTasksEntryContent() {
  const searchParams = useSearchParams();
  const { projects, isLoading, updateProject } = useProjects();
  const { toast } = useToast();
  
  const initialDate = searchParams.get('date');
  const projectIds = useMemo(() => searchParams.get('projectIds')?.split(',') || [], [searchParams]);
  const userIds = useMemo(() => searchParams.get('userIds')?.split(',') || [], [searchParams]);

  const [savingProjectId, setSavingProjectId] = useState<string | null>(null);

  const selectedProjects = useMemo(() => {
    const items: (Project & { isSite?: boolean, parentProjectId?: string })[] = [];
    projects.forEach(p => {
        // Top-level project check
        if (projectIds.includes(p.id)) {
            items.push({ ...p, isSite: false });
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
                    isSite: true,
                    parentProjectId: p.id
                } as any);
            }
        });
    });
    return items;
  }, [projects, projectIds]);

  const handleSave = async (updatedItemAsProject: Project) => {
    const item = selectedProjects.find(p => p.id === updatedItemAsProject.id);
    if (!item) return;

    setSavingProjectId(updatedItemAsProject.id);

    try {
        if (item.isSite && item.parentProjectId) {
            // Finding the actual top-level project to update
            const parentProject = projects.find(p => p.id === item.parentProjectId);
            if (!parentProject) throw new Error("Parent project not found");

            const updatedSite = {
                id: item.id,
                name: item.name,
                description: item.description || '',
                workScopes: updatedItemAsProject.workScopes,
                groupWorkLogs: updatedItemAsProject.groupWorkLogs || [],
            };

            const updatedSites = (parentProject.projectSites || []).map(s => 
                s.id === item.id ? updatedSite : s
            );

            await updateProject({
                ...parentProject,
                projectSites: updatedSites,
                updatedAt: new Date().toISOString()
            });
        } else {
            // Standard top-level project
            await updateProject({
                ...updatedItemAsProject,
                updatedAt: new Date().toISOString()
            });
        }
        toast({ title: "Progress Saved Successfully" });
    } catch (e: any) {
        console.error("Failed to save progress:", e);
        toast({
            variant: "destructive",
            title: "Save Failed",
            description: e.message || "Could not save daily log. Please try again."
        });
    } finally {
        setSavingProjectId(null);
    }
  };

  if (isLoading) {
    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-96 w-full rounded-xl" />
            <Skeleton className="h-96 w-full rounded-xl" />
        </div>
    );
  }
  
  if (!isLoading && selectedProjects.length === 0) {
    return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
            <PageHeroBanner
                title="Daily Task Entry"
                subtitle="No active projects found for the selected IDs."
                icon={<ListChecks className="h-5 w-5" />}
                actions={
                    <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
                    >
                        <Link href="/schedule">
                            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                            Back to Schedule
                        </Link>
                    </Button>
                }
            />
            <Card className="rounded-xl border border-gray-100 shadow-sm bg-white p-12 text-center">
                <p className="text-xs text-gray-500">No active projects found for the selected IDs.</p>
                <Button variant="link" asChild className="mt-2 text-[#2e5b3e]">
                    <Link href="/schedule">Return to Schedule</Link>
                </Button>
            </Card>
        </div>
    );
  }

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <PageHeroBanner
            title="Daily Task Entry"
            subtitle={`Logging work for ${initialDate || 'today'} across ${selectedProjects.length} active site(s)/project(s).`}
            badge={`${selectedProjects.length} Active`}
            icon={<ListChecks className="h-5 w-5" />}
            actions={
                <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="rounded-xl h-9 px-3.5 text-xs font-bold bg-white/10 hover:bg-white/20 text-white hover:text-white border-white/20"
                >
                    <Link href="/schedule">
                        <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                        Back to Schedule
                    </Link>
                </Button>
            }
        />

        <Accordion type="multiple" defaultValue={projectIds.length > 0 ? [projectIds[0]] : []} className="w-full space-y-5">
            {selectedProjects.map(project => (
                <AccordionItem value={project.id} key={project.id} className="border border-gray-100 rounded-xl bg-white shadow-sm overflow-hidden">
                    <AccordionTrigger className="p-5 sm:p-6 w-full text-left hover:no-underline bg-[#fafcfb] [&[data-state=open]]:border-b border-gray-100">
                        <div className="flex items-center justify-between w-full pr-4">
                            <div>
                                <div className="font-bold text-base sm:text-lg text-gray-900">{project.name}</div>
                                <p className="text-[11px] text-gray-500 uppercase font-bold tracking-wider mt-1">
                                    {project.isSite ? 'Site Level Entry' : 'Project Level Entry'} • {project.clientName}
                                </p>
                            </div>
                            {savingProjectId === project.id && (
                                <Badge variant="secondary" className="animate-pulse">
                                    <Loader2 className="h-3 w-3 animate-spin mr-1" /> Saving...
                                </Badge>
                            )}
                        </div>
                    </AccordionTrigger>
                    <AccordionContent className="p-5 sm:p-6 bg-white">
                        <GroupTaskForm 
                            project={project} 
                            initialDate={initialDate || undefined} 
                            isEmbedded={true} 
                            initialUserIds={userIds}
                            onSave={handleSave}
                        />
                    </AccordionContent>
                </AccordionItem>
            ))}
        </Accordion>
    </div>
  );
}

export default function GroupTasksEntryPage() {
  return (
    <Suspense fallback={<div className="p-6 text-center">Loading entry page...</div>}>
      <GroupTasksEntryContent />
    </Suspense>
  );
}

