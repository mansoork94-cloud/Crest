'use client';

import ProjectDashboard from '@/components/projects/project-dashboard';
import { useProjects } from '@/context/projects-context';
import { notFound, useParams } from 'next/navigation';

export default function ProjectPage() {
  const params = useParams<{ projectId: string }>();
  const { projects, setProjects, isLoading } = useProjects();
  
  if (isLoading) {
    // You can return a loading skeleton here
    return (
        <div className="flex h-full w-full items-center justify-center p-8">
            <p>Loading project...</p>
        </div>
    );
  }
  
  const project = projects.find(p => p.id === params.projectId);

  if (!project) {
    notFound();
  }

  return <ProjectDashboard project={project} setProjects={setProjects} />;
}
