'use client';

import ProjectDashboard from '@/components/projects/project-dashboard';
import { useProjects } from '@/context/projects-context';
import { notFound } from 'next/navigation';

export default function ProjectPage({ params }: { params: { projectId: string } }) {
  const { projects, setProjects } = useProjects();
  const project = projects.find(p => p.id === params.projectId);

  if (!project) {
    // Timeout to allow projects to load
    setTimeout(() => {
      if (!projects.find(p => p.id === params.projectId)) {
         notFound();
      }
    }, 1000);
  }

  if (!project) {
    return null; // Or a loading spinner
  }

  return <ProjectDashboard project={project} setProjects={setProjects} />;
}
