'use client';
import {
  createContext,
  useContext,
  ReactNode,
} from 'react';
import type { Project, UserProfile, UserRole } from '@/lib/types';
import {
  useFirestore,
  useUser,
  useCollection,
  useMemoFirebase,
  useDoc,
} from '@/firebase';
import { collection, query, where, doc } from 'firebase/firestore';
import { updateDocumentNonBlocking, addDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';


interface ProjectsContextType {
  projects: Project[];
  isLoading: boolean;
  addProject: (projectData: { name: string, description: string, category: string, members: Record<string, UserRole>, clientId: string, clientName: string }) => void;
  updateProject: (updatedProject: Project) => void;
  deleteProject: (projectId: string) => void;
}

const ProjectsContext = createContext<ProjectsContextType | undefined>(undefined);

export function ProjectsProvider({ children }: { children: ReactNode }) {
  const firestore = useFirestore();
  const { user } = useUser();

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: userProfile, isLoading: isUserLoading } = useDoc<UserProfile>(userProfileRef);

  const isAdmin = userProfile?.role === 'admin';

  const projectsCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'projects');
  }, [firestore]);

  const userProjectsQuery = useMemoFirebase(() => {
    if (!projectsCollection || !user) return null;
    
    // Wait for user profile to load before deciding on query
    if (isUserLoading) return null;

    if (isAdmin) {
      return projectsCollection;
    }

    return query(projectsCollection, where(`members.${user.uid}`, 'in', ['owner', 'editor', 'viewer']));
  }, [projectsCollection, user, isAdmin, isUserLoading]);

  const { data: projects, isLoading: isProjectsLoading } = useCollection<Project>(userProjectsQuery);

  const addProject = (projectData: { name: string, description: string, category: string, members: Record<string, UserRole>, clientId: string, clientName: string }) => {
    if (!firestore || !user) return;
    
    const newProject: Omit<Project, 'id'> = {
      name: projectData.name,
      description: projectData.description,
      category: projectData.category,
      members: projectData.members,
      workScopes: [],
      clientId: projectData.clientId,
      clientName: projectData.clientName,
      updatedAt: new Date().toISOString(),
    };
    
    addDocumentNonBlocking(collection(firestore, 'projects'), newProject);
  };
  
  const updateProject = (updatedProject: Project) => {
    if (!firestore) return;
    const projectRef = doc(firestore, 'projects', updatedProject.id);
    const { id, ...dataToUpdate } = updatedProject;
    updateDocumentNonBlocking(projectRef, {
      ...dataToUpdate,
      updatedAt: new Date().toISOString(),
    });
  };
  
  const deleteProject = (projectId: string) => {
    if (!firestore) return;
    const projectRef = doc(firestore, 'projects', projectId);
    deleteDocumentNonBlocking(projectRef);
  };

  const contextValue = {
    projects: projects || [],
    isLoading: isUserLoading || isProjectsLoading,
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
