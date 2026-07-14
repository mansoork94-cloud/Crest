
'use client';
import {
  createContext,
  useContext,
  ReactNode,
  useState,
  useEffect,
} from 'react';
import type { Project, UserProfile, SiteDetail } from '@/lib/types';
import {
  useFirestore,
  useCollection,
  useMemoFirebase,
} from '@/firebase';
import { collection, doc, query, where, writeBatch } from 'firebase/firestore';
import { updateDocumentNonBlocking, addDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { useAuth } from '@/firebase/auth/auth-provider';


interface ProjectsContextType {
  projects: Project[];
  isLoading: boolean;
  addProject: (projectData: { name: string, description: string, category: string, startDate?: string, clientId: string, clientName: string, siteIds?: string[] }) => void;
  updateProject: (updatedProject: Project) => void;
  deleteProject: (projectId: string) => void;
}

const ProjectsContext = createContext<ProjectsContextType | undefined>(undefined);

export function ProjectsProvider({ children }: { children: ReactNode }) {
  const firestore = useFirestore();
  const { user, profile } = useAuth();
  
  const [localProjects, setLocalProjects] = useState<Project[]>([]);

  // Fetch all users to find managers
  const usersCollection = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>(usersCollection);

  const projectsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    
    if (profile?.role === 'admin' || profile?.role === 'manager') {
        return collection(firestore, 'projects');
    }

    return query(collection(firestore, 'projects'), where('memberUids', 'array-contains', user.uid));
  }, [firestore, user, profile]);

  const { data: remoteProjects, isLoading: isProjectsLoading } = useCollection<Project>(projectsQuery, {
      listen: true,
  });

  // When remote data arrives, sync it to local state.
  useEffect(() => {
      if (remoteProjects) {
          setLocalProjects(remoteProjects);
      }
  }, [remoteProjects]);

  const addProject = async (projectData: { name: string, description: string, category: string, startDate?: string, clientId: string, clientName: string, siteIds?: string[] }) => {
    if (!firestore || !user || !profile) return;
    
    const creatorAsOwner = {
        uid: user.uid,
        email: profile.email,
        displayName: profile.displayName || profile.email,
        role: 'owner' as const
    };

    const managers = (allUsers || [])
        .filter(u => u.role === 'manager')
        .map(u => ({
            uid: u.uid,
            email: u.email,
            displayName: u.displayName || u.email,
            role: 'editor' as const
        }));

    const members = [creatorAsOwner, ...managers];
    const uniqueMembers = Array.from(new Map(members.map(m => [m.uid, m])).values());

    const newProjectRef = doc(collection(firestore, 'projects'));
    const newProjectData: Project = {
      id: newProjectRef.id,
      name: projectData.name,
      description: projectData.description,
      category: projectData.category,
      startDate: projectData.startDate,
      workScopes: [],
      clientId: projectData.clientId,
      clientName: projectData.clientName,
      siteIds: projectData.siteIds || [],
      members: uniqueMembers,
      memberUids: uniqueMembers.map(m => m.uid),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdByUid: profile.uid,
      createdByName: profile.displayName || profile.email,
    };
    
    const batch = writeBatch(firestore);
    batch.set(newProjectRef, newProjectData);

    // Update selected sites to point to this project
    if (projectData.siteIds && projectData.siteIds.length > 0) {
        projectData.siteIds.forEach(siteId => {
            const siteRef = doc(firestore, 'siteDetails', siteId);
            batch.update(siteRef, { projectId: newProjectRef.id, projectName: projectData.name });
        });
    }

    await batch.commit();
  };
  
  const updateProject = async (updatedProject: Project) => {
    if (!firestore || !profile) return;
    
    const oldProject = localProjects.find(p => p.id === updatedProject.id);

    // Optimistically update local state
    setLocalProjects(prevProjects => 
        prevProjects.map(p => p.id === updatedProject.id ? updatedProject : p)
    );

    const projectRef = doc(firestore, 'projects', updatedProject.id);
    const { id, ...dataToUpdate } = updatedProject;
    
    const members = Array.isArray(dataToUpdate.members) ? dataToUpdate.members : [];
    const memberUids = members.map(m => m.uid);

    const batch = writeBatch(firestore);
    batch.update(projectRef, {
      ...dataToUpdate,
      members,
      memberUids,
      updatedAt: new Date().toISOString(),
      updatedByUid: profile.uid,
      updatedByName: profile.displayName || profile.email,
    });

    // Handle Site Associations
    const oldSiteIds = new Set(oldProject?.siteIds || []);
    const newSiteIds = new Set(updatedProject.siteIds || []);

    const sitesToAdd = (updatedProject.siteIds || []).filter(id => !oldSiteIds.has(id));
    const sitesToRemove = (oldProject?.siteIds || []).filter(id => !newSiteIds.has(id));

    sitesToAdd.forEach(siteId => {
        const siteRef = doc(firestore, 'siteDetails', siteId);
        batch.update(siteRef, { projectId: updatedProject.id, projectName: updatedProject.name });
    });

    sitesToRemove.forEach(siteId => {
        const siteRef = doc(firestore, 'siteDetails', siteId);
        batch.update(siteRef, { projectId: '', projectName: '' });
    });

    await batch.commit();
  };
  
  const deleteProject = async (projectId: string) => {
    if (!firestore) return;

    const oldProject = localProjects.find(p => p.id === projectId);

    // Optimistically update local state
    setLocalProjects(prevProjects => prevProjects.filter(p => p.id !== projectId));

    const batch = writeBatch(firestore);
    const projectRef = doc(firestore, 'projects', projectId);
    batch.delete(projectRef);

    // Clear projectId from associated sites
    if (oldProject?.siteIds) {
        oldProject.siteIds.forEach(siteId => {
            const siteRef = doc(firestore, 'siteDetails', siteId);
            batch.update(siteRef, { projectId: '', projectName: '' });
        });
    }

    await batch.commit();
  };

  const contextValue = {
    projects: localProjects,
    isLoading: isProjectsLoading || !user || isUsersLoading,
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
