'use client';

import ProjectDashboard from '@/components/projects/project-dashboard';
import { useProjects } from '@/context/projects-context';
import { notFound, useParams } from 'next/navigation';

export default function ProjectPage() {
  const params = useParams<{ projectId: string }>();
  const { projects, isLoading } = useProjects();
  
  if (isLoading) {
    return (
        <div className="flex h-full w-full items-center justify-center p-8">
            <p>Loading project...</p>
        </div>
    );
  }
  
  const project = projects.find(p => p.id === params.projectId);

  if (!project) {
    // It might take a moment for the real-time data to arrive.
    // You could show a more specific "Project not found or you don't have access" message.
    if (!isLoading) {
      notFound();
    }
    return (
        <div className="flex h-full w-full items-center justify-center p-8">
            <p>Loading project...</p>
        </div>
    );
  }

  return <ProjectDashboard project={project} />;
}
