'use client';
import {
  createContext,
  useContext,
  ReactNode,
} from 'react';
import type { Project, UserRole } from '@/lib/types';
import {
  useFirestore,
  useUser,
  useCollection,
  useMemoFirebase,
} from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import { updateDocumentNonBlocking, addDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';


interface ProjectsContextType {
  projects: Project[];
  isLoading: boolean;
  addProject: (projectData: Pick<Project, 'name' | 'description'>) => void;
  updateProject: (updatedProject: Project) => void;
  deleteProject: (projectId: string) => void;
}

const ProjectsContext = createContext<ProjectsContextType | undefined>(undefined);

export function ProjectsProvider({ children }: { children: ReactNode }) {
  const firestore = useFirestore();
  const { user } = useUser();

  const projectsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'projects');
  }, [firestore]);

  const userProjectsQuery = useMemoFirebase(() => {
    if (!projectsCollection || !user) return null;
    return query(projectsCollection, where(`members.${user.uid}`, 'in', ['owner', 'editor', 'viewer']));
  }, [projectsCollection, user]);

  const { data: projects, isLoading } = useCollection<Project>(userProjectsQuery);

  const addProject = (projectData: Pick<Project, 'name' | 'description'>) => {
    if (!firestore || !user) return;
    const newProject: Omit<Project, 'id'> = {
      name: projectData.name,
      description: projectData.description,
      category: 'New Project',
      members: {
        [user.uid]: 'owner',
      },
      tasks: [],
    };
    addDocumentNonBlocking(collection(firestore, 'projects'), newProject);
  };
  
  const updateProject = (updatedProject: Project) => {
    if (!firestore) return;
    const projectRef = doc(firestore, 'projects', updatedProject.id);
    updateDocumentNonBlocking(projectRef, updatedProject);
  };
  
  const deleteProject = (projectId: string) => {
    if (!firestore) return;
    const projectRef = doc(firestore, 'projects', projectId);
    deleteDocumentNonBlocking(projectRef);
  };

  const contextValue = {
    projects: projects || [],
    isLoading,
    addProject,
    updateProject,
    deleteProject,
  };

  return (
    <ProjectsContext.Provider value={contextValue}>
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
