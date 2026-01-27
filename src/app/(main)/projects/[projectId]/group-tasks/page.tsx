'use client';

import { useProjects } from '@/context/projects-context';
import { notFound, useParams, useSearchParams } from 'next/navigation';
import GroupTaskForm from '@/components/projects/group-task-form';
import { Skeleton } from '@/components/ui/skeleton';

export default function DailyTasksPage() {
  const params = useParams<{ projectId: string }>();
  const searchParams = useSearchParams();
  const { projects, isLoading } = useProjects();
  
  const initialDate = searchParams.get('date');

  if (isLoading) {
    return (
        <div className="space-y-4">
            <Skeleton className="h-10 w-48" />
            <Skeleton className="h-96 w-full" />
        </div>
    );
  }
  
  const project = projects.find(p => p.id === params.projectId);

  if (!project) {
    notFound();
  }

  return <GroupTaskForm project={project} initialDate={initialDate || undefined} />;
}
