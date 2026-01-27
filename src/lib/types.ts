export type TaskStatus = 'To-do' | 'In Progress' | 'Done';
export type TaskPriority = 'Low' | 'Medium' | 'High';
export type UserRole = 'admin' | 'manager' | 'staff' | 'user';
export type UserStatus = 'active' | 'disabled';
export type ProjectRole = 'owner' | 'editor' | 'viewer';
export type UserGender = 'Male' | 'Female' | 'Other' | 'Prefer not to say';
export type UserJobType = 'Full-time' | 'Part-time' | 'Contract';

export type Task = {
  id: string;
  name: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  startDate?: string | null;
  hoursPerQty: number;
  quantity?: number | null;
  quantityDone?: number | null;
  notes?: string | null;
  updatedAt?: string;
};

export type WorkScope = {
  id: string;
  name: string;
  description: string;
  tasks: Task[];
};

export type ProjectMember = {
  uid: string;
  email: string;
  displayName: string | null;
  role: ProjectRole;
};

export type Project = {
  id: string;
  name:string;
  description: string;
  category: string;
  workScopes: WorkScope[];
  clientId: string;
  clientName: string;
  members: ProjectMember[];
  memberUids: string[];
  updatedAt?: string;
};

export type Client = {
  id: string;
  name: string;
  email: string;
  companyName: string;
  mobileNumber?: string | null;
};

export type UserProfile = {
    uid: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    displayName: string | null;
    photoURL: string | null;
    phoneNumber?: string | null;
    staffId?: string | null;
    emiratesId?: string | null;
    jobTitle?: string | null;
    dateOfBirth?: string | null;
    gender?: UserGender | null;
    jobType?: UserJobType | null;
    joinDate?: string | null;
    role: UserRole;
    status: UserStatus;
};
