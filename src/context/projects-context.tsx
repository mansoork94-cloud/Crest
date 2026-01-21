'use client';
import { createContext, useContext, useState, ReactNode, Dispatch, SetStateAction, useEffect } from 'react';
import { Project } from '@/lib/types';
import { projects as initialProjects } from '@/lib/data';

interface ProjectsContextType {
  projects: Project[];
  setProjects: Dispatch<SetStateAction<Project[]>>;
  isLoading: boolean;
}

const ProjectsContext = createContext<ProjectsContextType | undefined>(undefined);

export function ProjectsProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // We can only access localStorage on the client
    try {
      const storedProjects = localStorage.getItem('daylight-projects');
      if (storedProjects) {
        setProjects(JSON.parse(storedProjects));
      } else {
        setProjects(initialProjects);
      }
    } catch (error) {
      console.error("Failed to load projects from localStorage", error);
      setProjects(initialProjects);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    // Don't save to localStorage on initial load
    if (!isLoading) {
      try {
        localStorage.setItem('daylight-projects', JSON.stringify(projects));
      } catch (error) {
        console.error("Failed to save projects to localStorage", error);
      }
    }
  }, [projects, isLoading]);


  return (
    <ProjectsContext.Provider value={{ projects, setProjects, isLoading }}>
      {children}
    </ProjectsContext.Provider>
  );
}

export function useProjects() {
  const context = useContext(ProjectsContext);
  if (context === undefined) {
    throw new Error('useProjects must be used within a ProjectsProvider');
  }
  return context;
}
