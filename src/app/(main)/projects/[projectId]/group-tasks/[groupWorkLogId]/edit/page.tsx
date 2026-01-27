'use client';

import { useProjects } from '@/context/projects-context';
import { notFound, useParams } from 'next/navigation';
import GroupTaskForm from '@/components/projects/group-task-form';
import { Skeleton } from '@/components/ui/skeleton';

export default function EditDailyTaskLogPage() {
  const params = useParams<{ projectId: string; groupWorkLogId: string }>();
  const { projects, isLoading } = useProjects();
  
  if (isLoading) {
    return (
        <div className="space-y-4">
            <Skeleton className="h-10 w-48" />
            <Skeleton className="h-96 w-full" />
        </div>
    );
  }
  
  const project = projects.find(p => p.id === params.projectId);
  if (!project) notFound();

  const groupWorkLog = project.groupWorkLogs?.find(gwl => gwl.id === params.groupWorkLogId);
  if (!groupWorkLog) notFound();

  return <GroupTaskForm project={project} groupWorkLog={groupWorkLog} />;
}
