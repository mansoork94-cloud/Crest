'use client';

import WorkScopeDashboard from '@/components/work-scopes/work-scope-dashboard';
import { useProjects } from '@/context/projects-context';
import { Skeleton } from '@/components/ui/skeleton';
import { notFound, useParams } from 'next/navigation';

export default function WorkScopePage() {
  const params = useParams<{ projectId: string; workScopeId: string }>();
  const { projects, isLoading } = useProjects();
  
  if (isLoading) {
    return (
        <div className="flex h-screen w-screen items-center justify-center">
            <div className="flex flex-col items-center gap-4">
                <Skeleton className="h-12 w-12 rounded-full" />
                <div className="space-y-2">
                    <Skeleton className="h-4 w-[250px]" />
                    <Skeleton className="h-4 w-[200px]" />
                </div>
            </div>
        </div>
    );
  }
  
  const project = projects.find(p => p.id === params.projectId);

  if (!project) {
    if (!isLoading) notFound();
    return <div>Loading...</div>
  }

  const workScope = project.workScopes.find(ws => ws.id === params.workScopeId);

  if (!workScope) {
    if (!isLoading) notFound();
    return <div>Loading...</div>
  }

  return <WorkScopeDashboard project={project} workScope={workScope} />;
}
