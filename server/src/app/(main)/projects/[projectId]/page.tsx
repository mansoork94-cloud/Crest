'use client';

import ProjectDashboard from '@/components/projects/project-dashboard';
import { useProjects } from '@/context/projects-context';
import { Skeleton } from '@/components/ui/skeleton';
import { notFound, useParams } from 'next/navigation';

export default function ProjectPage() {
  const params = useParams<{ projectId: string }>();
  const { projects, isLoading } = useProjects();
  
  const project = projects.find(p => p.id === params.projectId);

  if (!project) {
    if (isLoading) {
      return (
        <div className="space-y-5 pb-12 max-w-7xl mx-auto p-3 sm:p-5">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-20 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      );
    }
    notFound();
  }

  return <ProjectDashboard project={project} />;
}
