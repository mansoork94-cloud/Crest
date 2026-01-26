export type TaskStatus = 'To-do' | 'In Progress' | 'Done';
export type TaskPriority = 'Low' | 'Medium' | 'High';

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

export type Project = {
  id: string;
  name:string;
  description: string;
  category: string;
  workScopes: WorkScope[];
  clientId: string;
  clientName: string;
  updatedAt?: string;
};

export type Client = {
  id: string;
  name: string;
  email: string;
  companyName: string;
  mobileNumber: string;
};
