export type TaskStatus = 'To-do' | 'In Progress' | 'Done';
export type TaskPriority = 'Low' | 'Medium' | 'High';

export type UserRole = 'owner' | 'editor' | 'viewer';

export type WorkLog = {
  id: string;
  date: string;
  timeIn: string;
  timeOut: string;
  hours: number;
  quantityDone?: number;
};

export type Task = {
  id: string;
  name: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  startDate?: string;
  loggedHours: number;
  estimatedHours: number;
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

export type Project = {
  id: string;
  name:string;
  description: string;
  category: string;
  members: Record<string, UserRole>;
  workScopes: WorkScope[];
  clientId: string;
  clientName: string;
};

export type UserProfile = {
  id: string;
  firstName?: string;
  lastName?: string;
  email: string;
  role?: 'admin' | 'member';
  status?: 'active' | 'disabled';
};

export const jobTitles = [
  'Project Manager', 
  'Software Engineer', 
  'UI/UX Designer', 
  'QA Tester', 
  'Business Analyst',
  'DevOps Engineer',
  'Product Owner',
  'Scrum Master'
] as const;
export type JobTitle = typeof jobTitles[number];

export type Employee = {
  id: string;
  name: string;
  staffId?: string;
  emiratesId?: string;
  mobileNumber: string;
  email?: string;
  jobTitle: JobTitle;
  dateOfBirth?: string;
  photoUrl?: string;
};

export type Client = {
  id: string;
  name: string;
  email: string;
  companyName: string;
  mobileNumber: string;
};
