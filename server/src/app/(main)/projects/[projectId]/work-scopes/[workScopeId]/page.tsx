'use client';

import WorkScopeDashboard from '@/components/work-scopes/work-scope-dashboard';
import { useProjects } from '@/context/projects-context';
import { Skeleton } from '@/components/ui/skeleton';
import { notFound, useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/firebase';
import { useEffect, useMemo } from 'react';

function getSafeWorkScopes(wsData: any): any[] {
  if (!wsData) return [];
  if (Array.isArray(wsData)) return wsData;
  if (typeof wsData === 'string') {
    try {
      const parsed = JSON.parse(wsData);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export default function WorkScopePage() {
  const params = useParams<{ projectId: string; workScopeId: string }>();
  const { projects, isLoading } = useProjects();
  const { profile } = useAuth();
  const router = useRouter();
  
  const isClient = profile?.role === 'client';

  useEffect(() => {
    if (isClient && !isLoading) {
        router.replace(`/projects/${params.projectId}`);
    }
  }, [isClient, isLoading, router, params.projectId]);

  const project = useMemo(() => projects.find(p => p.id === params.projectId), [projects, params.projectId]);
  const workScopes = useMemo(() => getSafeWorkScopes(project?.workScopes), [project?.workScopes]);
  const workScope = useMemo(() => workScopes.find(ws => ws.id === params.workScopeId), [workScopes, params.workScopeId]);

  if (!project) {
    if (!isLoading) notFound();
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  if (!workScope) {
    if (!isLoading) notFound();
    return (
      <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  return <WorkScopeDashboard project={project} workScope={workScope} />;
}
