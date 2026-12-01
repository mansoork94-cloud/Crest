'use client';
import {
  createContext,
  useContext,
  ReactNode,
  useState,
  useEffect,
  useMemo,
} from 'react';
import type { Project, UserProfile } from '@/lib/types';
import { useCollection } from '@/firebase';
import { useAuth } from '@/firebase/auth/auth-provider';
import { apiAddDoc, apiUpdateDoc, apiDeleteDoc } from '@/lib/api-mutations';

interface ProjectsContextType {
  projects: Project[];
  isLoading: boolean;
  addProject: (projectData: { 
    name: string; 
    description: string; 
    category: string; 
    startDate?: string; 
    deadlineDate?: string;
    poNumber?: string;
    clientId: string; 
    clientName: string; 
    allowMultipleSites?: boolean;
    siteIds?: string[]; 
    projectSites?: any[];
    members?: any[]; 
    memberUids?: string[];
  }) => Promise<void>;
  updateProject: (updatedProject: Project) => Promise<void>;
  deleteProject: (projectId: string) => Promise<void>;
}

const ProjectsContext = createContext<ProjectsContextType | undefined>(undefined);

export function ProjectsProvider({ children }: { children: ReactNode }) {
  const { user, profile, isLoading: isAuthLoading } = useAuth();
  const [localProjects, setLocalProjects] = useState<Project[]>([]);

  // Fetch all users & projects via local REST API hook
  const { data: allUsers, isLoading: isUsersLoading } = useCollection<UserProfile>('users');
  const { data: remoteProjects, isLoading: isProjectsLoading } = useCollection<Project>('projects');

  useEffect(() => {
    if (remoteProjects) {
      setLocalProjects(remoteProjects);
    }
  }, [remoteProjects]);

  const addProject = async (projectData: { 
    name: string; 
    description: string; 
    category: string; 
    startDate?: string; 
    deadlineDate?: string;
    poNumber?: string;
    clientId: string; 
    clientName: string; 
    allowMultipleSites?: boolean;
    siteIds?: string[]; 
    projectSites?: any[];
    members?: any[]; 
    memberUids?: string[];
  }) => {
    const activeUid = profile?.uid || (profile as any)?.id || user?.uid || user?.id || 'admin-onprem-id';
    const activeEmail = profile?.email || user?.email || 'admin@crest.local';
    const activeName = profile?.displayName || `${profile?.firstName || ''} ${profile?.lastName || ''}`.trim() || activeEmail;

    const creatorAsOwner = {
      uid: activeUid,
      email: activeEmail,
      displayName: activeName,
      role: 'owner' as const
    };

    const managers = (allUsers || [])
      .filter(u => u.role === 'manager')
      .map(u => ({
        uid: u.uid || u.id,
        email: u.email,
        displayName: u.displayName || u.email,
        role: 'editor' as const
      }));

    const members = projectData.members && projectData.members.length > 0 
      ? [creatorAsOwner, ...projectData.members]
      : [creatorAsOwner, ...managers];
    const uniqueMembers = Array.from(new Map(members.map(m => [m.uid || (m as any).id, m])).values());

    const newProjectData: Partial<Project> = {
      name: projectData.name,
      description: projectData.description,
      category: projectData.category,
      startDate: projectData.startDate,
      deadlineDate: projectData.deadlineDate,
      poNumber: projectData.poNumber,
      workScopes: [],
      projectSites: projectData.projectSites || [],
      clientId: projectData.clientId,
      clientName: projectData.clientName,
      allowMultipleSites: Boolean(projectData.allowMultipleSites),
      siteIds: projectData.siteIds || [],
      members: uniqueMembers as any,
      memberUids: uniqueMembers.map(m => m.uid),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdByUid: activeUid,
      createdByName: activeName,
    };

    try {
      const created = await apiAddDoc('projects', newProjectData);
      if (created) {
        setLocalProjects(prev => [created, ...prev.filter(p => p.id !== created.id)]);
      }
    } catch (e) {
      console.error('Failed to add project', e);
    }
  };

  const updateProject = async (updatedProject: Project) => {
    setLocalProjects(prevProjects =>
      prevProjects.map(p => p.id === updatedProject.id ? updatedProject : p)
    );

    try {
      const saved = await apiUpdateDoc(`projects/${updatedProject.id}`, updatedProject);
      if (saved) {
        setLocalProjects(prevProjects =>
          prevProjects.map(p => p.id === saved.id ? saved : p)
        );
      }
    } catch (e) {
      console.error('Failed to update project', e);
    }
  };

  const deleteProject = async (projectId: string) => {
    setLocalProjects(prevProjects => prevProjects.filter(p => p.id !== projectId));

    try {
      await apiDeleteDoc(`projects/${projectId}`);
    } catch (e) {
      console.error('Failed to delete project', e);
    }
  };

  const projects = useMemo(() => {
    if (!profile) return [];

    const role = (profile.role || '').toLowerCase();
    // Admins, managers, and office staff can see all projects
    if (role === 'admin' || role === 'manager' || role === 'office-staff') {
      return localProjects;
    }

    const userId = profile.uid || (profile as any).id || user?.uid || '';
    const userEmail = (profile.email || user?.email || '').toLowerCase();

    const safeParseArray = (val: any): any[] => {
      if (Array.isArray(val)) return val;
      if (typeof val === 'string') {
        try {
          const parsed = JSON.parse(val);
          return Array.isArray(parsed) ? parsed : [];
        } catch {
          return [];
        }
      }
      return [];
    };

    const isAssignedToProject = (p: Project): boolean => {
      if (!userId && !userEmail) return false;

      // 1. Project-level memberUids
      const memberUids = safeParseArray(p.memberUids);
      if (userId && memberUids.includes(userId)) return true;

      // 2. Project-level members array (match uid, id, or email)
      const members = safeParseArray(p.members);
      if (
        members.some(
          (m: any) =>
            (userId && (m?.uid === userId || m?.id === userId)) ||
            (userEmail && m?.email && String(m.email).toLowerCase() === userEmail)
        )
      ) {
        return true;
      }

      // 3. Multi-site projectSites members / memberUids
      const sites = safeParseArray(p.projectSites);
      for (const site of sites) {
        const sUids = safeParseArray(site?.memberUids);
        if (userId && sUids.includes(userId)) return true;
        const sMembers = safeParseArray(site?.members);
        if (
          sMembers.some(
            (m: any) =>
              (userId && (m?.uid === userId || m?.id === userId)) ||
              (userEmail && m?.email && String(m.email).toLowerCase() === userEmail)
          )
        ) {
          return true;
        }
      }

      return false;
    };

    if (role === 'client') {
      const assignedProjectIds = safeParseArray(profile.projectIds);
      const clientIds = safeParseArray(profile.clientIds);
      const effectiveClientIds =
        clientIds.length > 0 ? clientIds : profile.clientId ? [profile.clientId] : [];

      if (assignedProjectIds.length > 0) {
        return localProjects.filter(
          (p) => assignedProjectIds.includes(p.id) || isAssignedToProject(p)
        );
      }
      if (effectiveClientIds.length > 0) {
        return localProjects.filter(
          (p) => (p.clientId && effectiveClientIds.includes(p.clientId)) || isAssignedToProject(p)
        );
      }
      return localProjects.filter(isAssignedToProject);
    }

    // For project staff, sales, and any other users:
    // show only projects where the user is assigned/represented
    return localProjects.filter(isAssignedToProject);
  }, [localProjects, profile, user]);

  const contextValue = {
    projects,
    isLoading: isAuthLoading || isProjectsLoading || isUsersLoading,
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
