'use client';

import { useProjects } from '@/context/projects-context';
import { notFound, useParams, useRouter, useSearchParams } from 'next/navigation';
import GroupTaskForm from '@/components/projects/group-task-form';
import { Skeleton } from '@/components/ui/skeleton';
import { Suspense } from 'react';
import { PageHeroBanner } from '@/components/layout/page-hero-banner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, ClipboardList } from 'lucide-react';
import type { Project } from '@/lib/types';

function DailyTasksContent() {
  const params = useParams<{ projectId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { projects, isLoading, updateProject } = useProjects();
  
  const initialDate = searchParams.get('date');

  if (isLoading) {
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }
  
  const project = projects.find(p => p.id === params.projectId);

  if (!project) {
    notFound();
  }

  const handleSave = async (updatedProject: Project) => {
    await updateProject(updatedProject);
    router.push(`/projects/${project.id}`);
  };

  return (
    <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
      <PageHeroBanner
        title="Daily Task Entry"
        subtitle={`${project.name}${project.clientName ? ` • ${project.clientName}` : ''}`}
        badge={project.category || 'Project'}
        icon={<ClipboardList className="h-5 w-5" />}
        actions={
          <Button
            type="button"
            variant="ghost"
            onClick={() => router.back()}
            className="rounded-xl px-3.5 h-9 text-xs font-bold bg-white/15 hover:bg-white/25 text-white border border-white/20 shadow-xs gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Dashboard
          </Button>
        }
      />

      <Card className="rounded-xl border border-gray-100 shadow-sm overflow-hidden bg-white">
        <CardHeader className="bg-[#fafcfb] border-b border-gray-100 py-3.5 px-4 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#edf6f0] text-[#2e5b3e]">
              <ClipboardList className="h-4 w-4" />
            </div>
            <div>
              <CardTitle className="text-base font-bold text-gray-900">Log Daily Work & Quantities</CardTitle>
              <CardDescription className="text-xs text-gray-500">
                Record hours, assigned technical staff, and completed task quantities.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          <GroupTaskForm
            project={project}
            initialDate={initialDate || undefined}
            isEmbedded={true}
            onSave={handleSave}
          />
        </CardContent>
      </Card>
    </div>
  );
}

export default function DailyTasksPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      }
    >
      <DailyTasksContent />
    </Suspense>
  );
}

