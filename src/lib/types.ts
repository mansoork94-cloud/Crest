export type TaskStatus = 'To-do' | 'In Progress' | 'Done';
export type TaskPriority = 'Low' | 'Medium' | 'High';

export type WorkLogEmployee = {
  id: string;
  name: string;
};

export type WorkLog = {
  id: string;
  date: string;
  timeIn: string;
  timeOut: string;
  hours: number;
  quantityDone?: number;
  employees: WorkLogEmployee[];
};

export type Task = {
  id: string;
  name: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  startDate?: string;
  loggedHours: number;
  hoursPerQty: number;
  quantity?: number;
  quantityDone?: number;
  notes?: string;
  updatedAt?: string;
  workLogs?: WorkLog[];
};

export type WorkScope = {
  id: string;
  name: string;
  description: string;
  tasks: Task[];
};

export type ProjectRole = 'owner' | 'editor' | 'viewer';

export type Project = {
  id: string;
  name:string;
  description: string;
  category: string;
  members: Record<string, ProjectRole>;
  workScopes: WorkScope[];
  clientId: string;
  clientName: string;
  updatedAt?: string;
};

export type JobTitle = string;

export type JobTitleDoc = {
  id: string;
  name: string;
};

export type UserSystemRole = 'admin' | 'manager' | 'staff' | 'user';

export type UserProfile = {
  id: string;
  firstName?: string;
  lastName?: string;
  email: string;
  photoUrl?: string;
  role: UserSystemRole;
  status: 'active' | 'disabled';
};

export type Employee = {
    id: string;
    name: string;
    staffId?: string;
    emiratesId?: string;
    mobileNumber: string;
    email?: string;
    jobTitle: string;
    dateOfBirth?: string;
    photoUrl?: string;
    joiningType?: 'Permanent' | 'Temporary';
    joiningDate?: string;
};

export type Client = {
  id: string;
  name: string;
  email: string;
  companyName: string;
  mobileNumber: string;
};
