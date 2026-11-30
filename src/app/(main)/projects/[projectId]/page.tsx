'use client';

import ProjectDashboard from '@/components/projects/project-dashboard';
import { useProjects } from '@/context/projects-context';
import { notFound, useParams } from 'next/navigation';

export default function ProjectPage() {
  const params = useParams<{ projectId: string }>();
  const { projects, isLoading } = useProjects();
  
  const project = projects.find(p => p.id === params.projectId);

  if (!project) {
    if (isLoading) {
      return (
        <div className="flex h-full w-full items-center justify-center p-8">
          <p>Loading project...</p>
        </div>
      );
    }
    notFound();
  }

  return <ProjectDashboard project={project} />;
}
