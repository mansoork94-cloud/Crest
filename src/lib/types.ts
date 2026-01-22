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

export type Project = {
  id: string;
  name:string;
  description: string;
  category: string;
  workScope?: string;
  members: Record<string, UserRole>;
  tasks: Task[];
};

export type UserProfile = {
  id: string;
  firstName?: string;
  lastName?: string;
  email: string;
  role?: 'admin' | 'member';
};
