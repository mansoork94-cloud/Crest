import ProjectDashboard from '@/components/projects/project-dashboard';
import { projects } from '@/lib/data';
import { notFound } from 'next/navigation';

export function generateStaticParams() {
  return projects.map((project) => ({
    projectId: project.id,
  }));
}

export default async function ProjectPage({ params }: { params: { projectId: string } }) {
  const project = projects.find(p => p.id === params.projectId);

  if (!project) {
    notFound();
  }

  return <ProjectDashboard project={project} />;
}
